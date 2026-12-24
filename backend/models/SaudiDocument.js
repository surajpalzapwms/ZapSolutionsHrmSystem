// models/SaudiDocument.js
//
// Iqama, healthcare (health insurance), driving license, passport and visa of
// a staff member of a Saudi Arabia company, with start / end date and a photo
// of the front side and / or the back side.
//
// One record per staff member per type. The files are stored in MongoDB (like
// StaffDocument) and are never selected by default — they are streamed by
// GET /api/documents/saudi-file/:id/:side (signed link).
import mongoose from "mongoose";
import "../utils/tenant.js"; // registers the per-company plugin first
import { SAUDI_DOC_TYPES } from "../config/saudiDocuments.js";

const saudiDocumentSchema = new mongoose.Schema(
  {
    staff: { type: mongoose.Schema.Types.ObjectId, ref: "Staff", required: true },
    type: { type: String, enum: SAUDI_DOC_TYPES, required: true },
    number: { type: String, trim: true, default: "" },
    // Stored as UTC midnight of the calendar day the admin picked.
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },

    frontData: { type: Buffer, select: false },
    frontMime: { type: String, default: "" },
    frontName: { type: String, default: "" },
    frontSize: { type: Number, default: 0 },

    backData: { type: Buffer, select: false },
    backMime: { type: String, default: "" },
    backName: { type: String, default: "" },
    backSize: { type: Number, default: 0 },

    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    uploadedByName: { type: String, default: "" },
    uploadedByRole: { type: String, default: "" },
  },
  { timestamps: true },
);

saudiDocumentSchema.index({ staff: 1, type: 1 }, { unique: true });
saudiDocumentSchema.index({ endDate: 1 });

export default mongoose.model("SaudiDocument", saudiDocumentSchema);
