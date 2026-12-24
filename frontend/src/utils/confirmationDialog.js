// src/utils/confirmationDialog.js
import Swal from "sweetalert2";

export const confirmDialog = ({
  title = "Are you sure?",
  text = "",
  icon = "warning",
  confirmButtonText = "Yes",
  cancelButtonText = "Cancel",
  showCancelButton = true,
} = {}) => {
  return Swal.fire({
    title,
    html: text,
    icon,
    showCancelButton,
    confirmButtonText,
    cancelButtonText,
    confirmButtonColor: "#4f46e5",
    cancelButtonColor: "#6b7280",
    reverseButtons: true,
  });
};

export const alertDialog = ({
  title = "",
  text = "",
  icon = "info",
  confirmButtonText = "OK",
} = {}) => {
  return Swal.fire({
    title,
    html: text,
    icon,
    confirmButtonText,
    confirmButtonColor: "#4f46e5",
  });
};

const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const PURGE_LABELS = [
  ["attendance", "Attendance records"],
  ["leaves", "Leaves"],
  ["payrolls", "Payroll / salary slips"],
  ["basicPayroll", "Salary history"],
  ["advances", "Advances"],
  ["expenses", "Expenses"],
  ["resignations", "Resignations"],
  ["counseling", "Counseling sessions"],
  ["documents", "Documents & photo"],
  ["birthdayWishes", "Birthday wishes"],
  ["devices", "Registered devices"],
  ["loginAccounts", "Login account"],
];

/**
 * Strong confirmation before permanently deleting staff + all their data.
 * Shows what will be removed and makes the admin type `confirmWord`
 * (the staff ID / name, or "DELETE") before the button works.
 */
export const confirmStaffDelete = ({ names = [], counts = {}, confirmWord = "DELETE" } = {}) => {
  const rows = PURGE_LABELS.filter(([k]) => counts[k] > 0)
    .map(([k, label]) => `<li style="display:flex;justify-content:space-between;gap:16px"><span>${label}</span><b>${counts[k]}</b></li>`)
    .join("");
  const who = names.length === 1 ? `<b>${escapeHtml(names[0])}</b>` : `<b>${names.length}</b> staff members`;
  return Swal.fire({
    title: "Delete permanently?",
    icon: "warning",
    html: `
      <div style="text-align:left;font-size:14px;line-height:1.5">
        <p>This deletes ${who} and <b>all related data</b>. It cannot be undone.</p>
        <ul style="margin:10px 0;padding:10px 12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;list-style:none">
          <li style="display:flex;justify-content:space-between;gap:16px"><span>Staff record & letters</span><b>${names.length}</b></li>
          ${rows}
        </ul>
        <p style="margin-top:8px">Type <b>${escapeHtml(confirmWord)}</b> to confirm:</p>
      </div>`,
    input: "text",
    inputAttributes: { autocapitalize: "off", autocomplete: "off" },
    showCancelButton: true,
    confirmButtonText: "Yes, delete everything",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#DC2626",
    cancelButtonColor: "#6b7280",
    reverseButtons: true,
    focusCancel: true,
    preConfirm: (value) => {
      if (String(value || "").trim().toLowerCase() !== String(confirmWord).trim().toLowerCase()) {
        Swal.showValidationMessage(`Please type ${confirmWord} exactly`);
        return false;
      }
      return true;
    },
  });
};

const COMPANY_PURGE_LABELS = {
  staffs: "Staff records",
  users: "Login accounts",
  branches: "Branches",
  attendances: "Attendance records",
  leaves: "Leaves",
  payrolls: "Payroll / salary slips",
  staffbasicpayrolls: "Salary history",
  staffadvances: "Advances",
  expenses: "Expenses",
  expensecategories: "Expense categories",
  officeexpenses: "Office expenses",
  resignations: "Resignations",
  counselings: "Counseling sessions",
  staffdocuments: "Documents & photos",
  birthdaywishes: "Birthday wishes",
  holidays: "Holidays",
  saturdayholidayrules: "Saturday rules",
  leavepolicies: "Leave policies",
  latedeductionsettings: "Late deduction settings",
  presencedevices: "Registered devices",
  officenetworks: "Office networks",
  officewifis: "Office Wi-Fi",
  admininvites: "Admin invite links",
  userphotos: "Profile photos",
};

const prettyCollection = (k) =>
  COMPANY_PURGE_LABELS[k] || k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());

/**
 * Strong confirmation before permanently deleting a whole company and ALL its
 * data. `counts` is { collectionName: n } from GET /api/company/:id/delete-preview.
 * The admin must type the company name before the button works.
 */
export const confirmCompanyDelete = ({ name = "", counts = {} } = {}) => {
  const entries = Object.entries(counts).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const rows = entries
    .map(([k, n]) => `<li style="display:flex;justify-content:space-between;gap:16px"><span>${escapeHtml(prettyCollection(k))}</span><b>${n}</b></li>`)
    .join("");
  const list = rows
    ? `<ul style="margin:10px 0;padding:10px 12px;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;list-style:none;max-height:220px;overflow:auto">${rows}</ul>`
    : `<p style="margin:10px 0">This company has no data other than its own record.</p>`;
  return Swal.fire({
    title: "Delete company permanently?",
    icon: "warning",
    html: `
      <div style="text-align:left;font-size:14px;line-height:1.5">
        <p>This deletes <b>${escapeHtml(name)}</b> and <b>all of its data</b>: staff, logins, attendance, payroll, leaves, documents and everything else. <b>It cannot be undone.</b></p>
        ${list}
        <p style="margin-top:8px">Type <b>${escapeHtml(name)}</b> to confirm:</p>
      </div>`,
    input: "text",
    inputAttributes: { autocapitalize: "off", autocomplete: "off" },
    showCancelButton: true,
    confirmButtonText: "Yes, delete everything",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#DC2626",
    cancelButtonColor: "#6b7280",
    reverseButtons: true,
    focusCancel: true,
    preConfirm: (value) => {
      if (String(value || "").trim().toLowerCase() !== String(name).trim().toLowerCase()) {
        Swal.showValidationMessage("Please type the company name exactly");
        return false;
      }
      return true;
    },
  });
};
