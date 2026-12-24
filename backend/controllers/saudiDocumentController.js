// controllers/saudiDocumentController.js
//
// Saudi Arabia staff documents: Iqama, Healthcare, Driving License, Passport,
// Visa — each with a number, start date, end date and a front and / or back
// photo.
//
//   Staff (own):  GET  /api/documents/saudi/me
//                 POST /api/documents/saudi/me          (only while not uploaded yet)
//   Admin:        GET    /api/documents/saudi/alerts    (ending within 15 days / expired)
//                 GET    /api/documents/saudi/staff/:staffId
//                 POST   /api/documents/saudi/staff/:staffId   (add or edit)
//                 DELETE /api/documents/saudi/staff/:staffId/:type
//   Files:        GET /api/documents/saudi-file/:docId/:side?e=&s=   (signed)
//
// Staff can ADD and VIEW their own documents. They cannot edit or delete one
// once it is uploaded — only an admin / super admin can.
//
// Upload body (JSON):
//   { type, number, startDate: "YYYY-MM-DD", endDate: "YYYY-MM-DD",
//     front: { data, mimeType, fileName }, back: { data, mimeType, fileName },
//     removeFront, removeBack }
import mongoose from "mongoose";
import Staff from "../models/Staff.js";
import SaudiDocument from "../models/SaudiDocument.js";
import {
  SAUDI_DOC_TYPES,
  SAUDI_DOC_DEFS,
  EXPIRY_WARNING_DAYS,
  isSaudiCompany,
} from "../config/saudiDocuments.js";
import { currentCompany } from "../utils/companyContext.js";
import { asyncHandler, ApiError } from "../utils/asyncHandler.js";
import { saudiFileUrlFor, verifySaudiFileSignature } from "../utils/fileSigning.js";

const MAX_BYTES = 8 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"];
const FILE_TYPES = [...IMAGE_TYPES, "application/pdf"];
const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_SAUDI_MESSAGE = "Saudi Arabia documents are only for companies in Saudi Arabia.";

const userName = (u) =>
  u?.name || `${u?.firstName || ""} ${u?.lastName || ""}`.trim() || u?.email || "";

const requireSaudi = () => {
  if (!isSaudiCompany(currentCompany())) throw new ApiError(404, NOT_SAUDI_MESSAGE);
};

const checkType = (raw) => {
  const type = String(raw || "").toLowerCase();
  if (!SAUDI_DOC_TYPES.includes(type)) {
    throw new ApiError(400, `Unknown document type. Use one of: ${SAUDI_DOC_TYPES.join(", ")}`);
  }
  return type;
};

const ownStaff = async (req) => {
  const email = req.user?.email?.toLowerCase().trim();
  const staff = email ? await Staff.findOne({ email }) : null;
  if (!staff) {
    throw new ApiError(404, "No staff profile is linked to your account yet. Contact your admin.");
  }
  return staff;
};

const staffById = async (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, "Invalid staff ID");
  const staff = await Staff.findById(id);
  if (!staff) throw new ApiError(404, "Staff member not found");
  return staff;
};

// ── Dates (calendar days, in the company's time zone) ────────────────────
const parseDay = (value, label) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || "").trim());
  if (!m) throw new ApiError(400, `${label} is required (use YYYY-MM-DD).`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || y < 1990 || y > 2100) {
    throw new ApiError(400, `${label} is not a valid date.`);
  }
  return date;
};

// Today's calendar day as UTC midnight, in the company's time zone.
const todayUtc = () => {
  const tz = currentCompany()?.timeZone || "Asia/Riyadh";
  let ymd;
  try {
    ymd = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    ymd = new Date().toISOString().slice(0, 10);
  }
  return parseDay(ymd, "Today");
};

const daysLeftFor = (endDate, today = todayUtc()) =>
  Math.round((new Date(endDate).getTime() - today.getTime()) / DAY_MS);

const statusFor = (daysLeft) => (daysLeft < 0 ? "expired" : daysLeft <= EXPIRY_WARNING_DAYS ? "expiring" : "valid");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const prettyDay = (d) => {
  const x = new Date(d);
  return `${String(x.getUTCDate()).padStart(2, "0")} ${MONTHS[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
};
const isoDay = (d) => new Date(d).toISOString().slice(0, 10);

const alertMessage = (staffName, label, endDate, daysLeft) => {
  const when = prettyDay(endDate);
  if (daysLeft < 0) {
    const n = Math.abs(daysLeft);
    return `${staffName}'s ${label} has expired on ${when} (${n} day${n === 1 ? "" : "s"} ago).`;
  }
  if (daysLeft === 0) return `${staffName}'s ${label} expires today (${when}).`;
  return `${staffName}'s ${label} will expire on ${when} (in ${daysLeft} day${daysLeft === 1 ? "" : "s"}).`;
};

// ── Files ─────────────────────────────────────────────────────────────────
// Returns null when the side was not sent. Throws when it was sent but is bad.
const parseSide = (input, sideLabel) => {
  if (!input || typeof input !== "object" || !input.data) return null;
  let { data, mimeType, fileName } = input;
  if (typeof data !== "string") throw new ApiError(400, `${sideLabel} file is not valid`);
  const m = /^data:([^;]+);base64,(.*)$/s.exec(data);
  if (m) {
    mimeType = mimeType || m[1];
    data = m[2];
  }
  mimeType = String(mimeType || "").toLowerCase();
  if (mimeType === "image/jpg") mimeType = "image/jpeg";
  if (!FILE_TYPES.includes(mimeType)) {
    throw new ApiError(400, `${sideLabel}: upload a photo (JPG / PNG) or a PDF file.`);
  }
  const buffer = Buffer.from(data, "base64");
  if (!buffer.length) throw new ApiError(400, `${sideLabel} file is empty`);
  if (buffer.length > MAX_BYTES) throw new ApiError(400, `${sideLabel} file is too large (max 8 MB)`);
  return { buffer, mimeType, fileName: String(fileName || "").slice(0, 120) };
};

const describe = (doc) => {
  const def = SAUDI_DOC_DEFS[doc.type];
  const daysLeft = daysLeftFor(doc.endDate);
  return {
    _id: doc._id,
    type: doc.type,
    label: def.label,
    uploaded: true,
    number: doc.number || "",
    startDate: isoDay(doc.startDate),
    endDate: isoDay(doc.endDate),
    daysLeft,
    status: statusFor(daysLeft),
    hasFront: !!doc.frontMime,
    hasBack: !!doc.backMime,
    frontUrl: doc.frontMime ? saudiFileUrlFor(doc, "front") : null,
    backUrl: doc.backMime ? saudiFileUrlFor(doc, "back") : null,
    frontIsImage: String(doc.frontMime).startsWith("image/"),
    backIsImage: String(doc.backMime).startsWith("image/"),
    uploadedAt: doc.updatedAt || doc.createdAt,
    uploadedByName: doc.uploadedByName || "",
    uploadedByRole: doc.uploadedByRole || "",
  };
};

const listFor = async (staff) => {
  const docs = await SaudiDocument.find({ staff: staff._id }).select("-frontData -backData").lean();
  const byType = new Map(docs.map((d) => [d.type, d]));
  return {
    enabled: true,
    expiryWarningDays: EXPIRY_WARNING_DAYS,
    staffId: staff._id,
    staffName: staff.staffName,
    staffCode: staff.staffId || "",
    documents: SAUDI_DOC_TYPES.map((type) => {
      const d = byType.get(type);
      const def = SAUDI_DOC_DEFS[type];
      return d
        ? describe(d)
        : {
            type,
            label: def.label,
            numberLabel: def.numberLabel,
            hint: def.hint || "",
            placeholder: def.placeholder || "",
            uploaded: false,
          };
    }).map((d) => ({
      ...d,
      numberLabel: SAUDI_DOC_DEFS[d.type].numberLabel,
      hint: SAUDI_DOC_DEFS[d.type].hint || "",
      placeholder: SAUDI_DOC_DEFS[d.type].placeholder || "",
    })),
  };
};

// Add (create) or edit (update) one document.
//   allowEdit=false  → staff: refuse when the document already exists.
const saveDocument = async (req, staff, { allowEdit }) => {
  const type = checkType(req.body?.type);
  const def = SAUDI_DOC_DEFS[type];
  const body = req.body || {};
  const existing = await SaudiDocument.findOne({ staff: staff._id, type }).select("+frontData +backData");

  if (existing && !allowEdit) {
    throw new ApiError(
      403,
      `${def.label} is already uploaded. Only an admin can change or delete it.`,
    );
  }

  // Number
  let number = existing ? existing.number : "";
  if (body.number !== undefined) {
    number = String(body.number || "").replace(/\s+/g, "").toUpperCase().slice(0, 40);
    if (number && def.pattern && !new RegExp(def.pattern).test(number)) {
      throw new ApiError(400, `${def.numberLabel} should be ${def.hint || "valid"}`);
    }
  }

  // Dates
  const startDate = body.startDate !== undefined || !existing ? parseDay(body.startDate, "Start date") : existing.startDate;
  const endDate = body.endDate !== undefined || !existing ? parseDay(body.endDate, "End date") : existing.endDate;
  if (endDate < startDate) throw new ApiError(400, "End date cannot be before the start date.");

  // Photos
  const front = parseSide(body.front, "Front side");
  const back = parseSide(body.back, "Back side");
  let hasFront = existing ? !!existing.frontMime : false;
  let hasBack = existing ? !!existing.backMime : false;
  const update = { staff: staff._id, type, number, startDate, endDate };
  const unset = {};

  if (front) {
    Object.assign(update, { frontData: front.buffer, frontMime: front.mimeType, frontName: front.fileName || `${type}-front`, frontSize: front.buffer.length });
    hasFront = true;
  } else if (existing && body.removeFront) {
    Object.assign(update, { frontMime: "", frontName: "", frontSize: 0 });
    unset.frontData = 1;
    hasFront = false;
  }
  if (back) {
    Object.assign(update, { backData: back.buffer, backMime: back.mimeType, backName: back.fileName || `${type}-back`, backSize: back.buffer.length });
    hasBack = true;
  } else if (existing && body.removeBack) {
    Object.assign(update, { backMime: "", backName: "", backSize: 0 });
    unset.backData = 1;
    hasBack = false;
  }
  if (!hasFront && !hasBack) {
    throw new ApiError(400, `Upload at least one photo of the ${def.label} (front side or back side).`);
  }

  update.uploadedBy = req.user?._id;
  update.uploadedByName = userName(req.user);
  update.uploadedByRole = req.user?.role || "";

  const op = { $set: update };
  if (Object.keys(unset).length) op.$unset = unset;
  await SaudiDocument.findOneAndUpdate({ staff: staff._id, type }, op, {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
  });
  return { type, created: !existing };
};

// ── Staff: own documents ──────────────────────────────────────────────────
export const getMySaudiDocuments = asyncHandler(async (req, res) => {
  requireSaudi();
  const staff = await ownStaff(req);
  res.json({ success: true, data: await listFor(staff) });
});

export const uploadMySaudiDocument = asyncHandler(async (req, res) => {
  requireSaudi();
  const staff = await ownStaff(req);
  const { type } = await saveDocument(req, staff, { allowEdit: false });
  res.status(201).json({
    success: true,
    message: `${SAUDI_DOC_DEFS[type].label} uploaded`,
    data: await listFor(staff),
  });
});

// ── Admin / super admin ──────────────────────────────────────────────────
export const getStaffSaudiDocuments = asyncHandler(async (req, res) => {
  requireSaudi();
  const staff = await staffById(req.params.staffId);
  res.json({ success: true, data: await listFor(staff) });
});

export const saveStaffSaudiDocument = asyncHandler(async (req, res) => {
  requireSaudi();
  const staff = await staffById(req.params.staffId);
  const { type, created } = await saveDocument(req, staff, { allowEdit: true });
  res.status(created ? 201 : 200).json({
    success: true,
    message: `${SAUDI_DOC_DEFS[type].label} ${created ? "added" : "updated"} for ${staff.staffName}`,
    data: await listFor(staff),
  });
});

export const deleteStaffSaudiDocument = asyncHandler(async (req, res) => {
  requireSaudi();
  const staff = await staffById(req.params.staffId);
  const type = checkType(req.params.type);
  const removed = await SaudiDocument.findOneAndDelete({ staff: staff._id, type });
  if (!removed) throw new ApiError(404, `${SAUDI_DOC_DEFS[type].label} is not uploaded`);
  res.json({
    success: true,
    message: `${SAUDI_DOC_DEFS[type].label} removed`,
    data: await listFor(staff),
  });
});

// Notifications for the admin: every document of a current staff member whose
// end date is within 15 days or already passed. Worked out live, so it is
// always correct and disappears as soon as the admin updates the end date.
export const getSaudiDocumentAlerts = asyncHandler(async (req, res) => {
  if (!isSaudiCompany(currentCompany())) {
    return res.json({ success: true, data: { enabled: false, threshold: EXPIRY_WARNING_DAYS, count: 0, expired: 0, expiring: 0, items: [] } });
  }
  const today = todayUtc();
  const limit = new Date(today.getTime() + EXPIRY_WARNING_DAYS * DAY_MS);

  // Staff is already limited to the caller's company / branch.
  const staffList = await Staff.find({ enabled: { $ne: false } })
    .select("staffName staffId status enabled relievingDate")
    .lean();
  const current = staffList.filter((s) => {
    if (s.enabled === true) return true;
    if (s.status === "Relieved" && s.relievingDate && new Date(s.relievingDate) <= new Date()) return false;
    return true;
  });
  const byId = new Map(current.map((s) => [String(s._id), s]));

  const docs = await SaudiDocument.find({ staff: { $in: [...byId.keys()] }, endDate: { $lte: limit } })
    .select("-frontData -backData")
    .lean();

  const items = docs
    .map((d) => {
      const s = byId.get(String(d.staff));
      const daysLeft = daysLeftFor(d.endDate, today);
      const label = SAUDI_DOC_DEFS[d.type]?.label || d.type;
      return {
        docId: d._id,
        staffId: d.staff,
        staffName: s?.staffName || "Staff",
        staffCode: s?.staffId || "",
        type: d.type,
        label,
        endDate: isoDay(d.endDate),
        daysLeft,
        status: statusFor(daysLeft),
        message: alertMessage(s?.staffName || "Staff", label, d.endDate, daysLeft),
      };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);

  res.json({
    success: true,
    data: {
      enabled: true,
      threshold: EXPIRY_WARNING_DAYS,
      count: items.length,
      expired: items.filter((i) => i.status === "expired").length,
      expiring: items.filter((i) => i.status === "expiring").length,
      items,
    },
  });
});

// ── Signed file link ─────────────────────────────────────────────────────
export const getSaudiDocumentFile = asyncHandler(async (req, res) => {
  const { docId, side } = req.params;
  const { e, s, download } = req.query;
  if (!mongoose.Types.ObjectId.isValid(docId) || !verifySaudiFileSignature(docId, side, e, s)) {
    throw new ApiError(403, "This link has expired. Open the document again from the app.");
  }
  const doc = await SaudiDocument.findById(docId).select(`+${side}Data ${side}Mime ${side}Name type`).lean();
  const raw = doc?.[`${side}Data`];
  if (!doc || !raw) throw new ApiError(404, "Document not found");
  // lean() hands back a BSON Binary — turn it into a real Buffer first.
  const body = Buffer.isBuffer(raw)
    ? raw
    : Buffer.from(raw.buffer?.buffer || raw.buffer, raw.buffer?.byteOffset || 0, raw.position ?? raw.buffer?.length);
  const name = String(doc[`${side}Name`] || `${doc.type}-${side}`).replace(/[^\w.-]+/g, "_");
  res.setHeader("Content-Type", doc[`${side}Mime`] || "application/octet-stream");
  res.setHeader("Content-Length", body.length);
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Disposition", `${download === "1" ? "attachment" : "inline"}; filename="${name}"`);
  res.end(body);
});
