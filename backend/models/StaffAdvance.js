// models/StaffAdvance.js
import mongoose from "mongoose";
import "../utils/tenant.js"; // registers the per-company plugin first

const staffAdvanceSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
    },
    employeeName: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    sourceAccount: {
      accountId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Account",
      },
      accountName: String,
    },
    date: {
      type: Date,
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "repaid"],
      default: "pending",
    },
    // "YYYY-MM" the admin chose to recover this advance from (set for extra
    // money paid on a salary). Empty = normal advance, recoverable from the
    // month it was given.
    recoverPeriod: String,
    // Payroll on which the extra money was paid.
    sourcePayrollId: { type: mongoose.Schema.Types.ObjectId, ref: "Payroll" },
    repaidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Payroll looks up each staff member's outstanding advances on every
// salary calculation — index the fields it filters and sorts on.
staffAdvanceSchema.index({ employeeId: 1, status: 1, date: 1 });

const StaffAdvance = mongoose.model("StaffAdvance", staffAdvanceSchema);
export default StaffAdvance;