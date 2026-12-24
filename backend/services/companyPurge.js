// services/companyPurge.js
//
// Deletes a company AND everything that belongs to it, so nothing is left
// behind (orphaned) once a super admin removes a company:
//
//   staff · login accounts (admins, branch admins, staff) · branches ·
//   attendance · leaves · leave policy · payroll / salary slips · basic payroll ·
//   advances · expenses · expense categories · office expenses · resignations ·
//   counseling · staff documents & photos · birthday wishes · holidays ·
//   Saturday rules · late-deduction settings · presence devices · office
//   Wi-Fi / networks · accounts · admin invites · profile photos of its logins
//   · and finally the company record itself.
//
// HOW IT FINDS THE DATA
// Every tenant model carries a `company` field (added by the global plugin in
// utils/tenant.js). Instead of hard-coding a list of models (which silently
// goes stale the day someone adds a new one), this walks EVERY collection in
// the database and removes the rows whose `company` is this company. A model
// added in future is therefore cleaned up automatically.
//
// Special cases (not matched by a plain `company` filter):
//   - users       : never deletes a super-admin, even if one has `company` set.
//   - userphotos  : keyed by the User id (no `company` field) -> removed by the
//                   ids of the logins that are being deleted.
//   - companies   : the company record itself, deleted LAST so that if
//                   anything fails earlier the company is still there and the
//                   delete can simply be retried (every step is idempotent).
import mongoose from "mongoose";
import Company from "../models/Company.js";
import User from "../models/User.js";
import UserPhoto from "../models/UserPhoto.js";
import { runUnscoped } from "../utils/tenant.js";
import { invalidateResponseCache } from "./responseCache.js";
import { invalidateReportCaches } from "../utils/reportCache.js";
import { clearCompanyAssetCache } from "./companyProfile.js";

const PROTECTED_ROLES = ["super-admin", "superadmin"];

const toObjectId = (id) =>
  id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id));

// Match both the ObjectId and (legacy) string form of the company id.
const companyFilter = (oid) => ({ company: { $in: [oid, String(oid)] } });

// Collections handled separately below.
const SPECIAL = () =>
  new Set([Company.collection.name, User.collection.name, UserPhoto.collection.name]);

/** Names of every collection that may hold company data. */
const tenantCollectionNames = async () => {
  const special = SPECIAL();
  const all = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
  return all.map((c) => c.name).filter((n) => !n.startsWith("system.") && !special.has(n));
};

/** _ids of the logins that will be deleted (super admins are never included). */
const loginIdsOf = (oid) =>
  runUnscoped(() =>
    User.find({ ...companyFilter(oid), role: { $nin: PROTECTED_ROLES } }, { _id: 1 }).lean(),
  ).then((rows) => rows.map((r) => r._id));

/**
 * What would be deleted — used by the confirmation dialog so the super admin
 * can see exactly how much data goes with the company.
 * Returns { company, counts: { <collection>: n, ... }, total }.
 */
export const previewCompanyPurge = async (companyId) => {
  const oid = toObjectId(companyId);
  const company = await runUnscoped(() => Company.findById(oid).select("name slug isOwner").lean());
  if (!company) return null;

  const db = mongoose.connection.db;
  const names = await tenantCollectionNames();
  const counts = {};

  await Promise.all(
    names.map(async (name) => {
      const n = await db.collection(name).countDocuments(companyFilter(oid));
      if (n) counts[name] = n;
    }),
  );

  const userIds = await loginIdsOf(oid);
  if (userIds.length) {
    counts[User.collection.name] = userIds.length;
    const photos = await runUnscoped(() => UserPhoto.countDocuments({ user: { $in: userIds } }));
    if (photos) counts[UserPhoto.collection.name] = photos;
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { company, counts, total };
};

/**
 * Deletes the company and ALL its data. Returns { counts, total } with the
 * number of rows removed per collection (the company record is not counted).
 */
export const purgeCompany = async (companyId) => {
  const oid = toObjectId(companyId);
  const db = mongoose.connection.db;
  const names = await tenantCollectionNames();
  const counts = {};

  // 1. Remember the logins first: their profile photos are keyed by User id.
  const userIds = await loginIdsOf(oid);

  // 2. Everything that carries this company's id (staff, attendance, payroll...).
  //    Sequential, not Promise.all: gentler on the database for big companies.
  for (const name of names) {
    const r = await db.collection(name).deleteMany(companyFilter(oid));
    if (r.deletedCount) counts[name] = r.deletedCount;
  }

  // 3. Profile photos, then the login accounts (never a super admin).
  if (userIds.length) {
    const photoResult = await runUnscoped(() => UserPhoto.deleteMany({ user: { $in: userIds } }));
    if (photoResult.deletedCount) counts[UserPhoto.collection.name] = photoResult.deletedCount;

    const userResult = await runUnscoped(() =>
      User.deleteMany({ _id: { $in: userIds }, role: { $nin: PROTECTED_ROLES } }),
    );
    if (userResult.deletedCount) counts[User.collection.name] = userResult.deletedCount;
  }

  // 4. The company itself, last.
  await runUnscoped(() => Company.deleteOne({ _id: oid }));

  // 5. Forget anything cached for this company (all best-effort).
  try {
    clearCompanyAssetCache(oid);
    invalidateResponseCache(String(oid));
    invalidateReportCaches(""); // "" = every cached report
  } catch {
    /* caches are best-effort */
  }

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, total };
};
