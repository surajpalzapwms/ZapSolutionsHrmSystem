// src/components/advance/advanceGroups.js
//
// The Advances page shows ONE row per staff member, with totals across all
// of their advances. Grouping must happen on the FULL list, before search
// and pagination — grouping each page separately is what made the same
// person (e.g. Akash Kumar) appear on page 1 AND page 2 with split totals.

// Balance still owed on a single advance record.
export const getBalance = (row) =>
  row.status === "rejected"
    ? 0
    : Math.max(0, (Number(row.amount) || 0) - (Number(row.repaidAmount) || 0));

// Key used to group advances of the same person.
const getEmployeeKey = (row) =>
  row.employeeId?._id ||
  row.employeeId ||
  row.employee?._id ||
  row.employee ||
  (row.employeeName || "").trim().toLowerCase() ||
  "unknown";

export const groupAdvances = (advances = []) => {
  const map = new Map();
  advances.forEach((adv) => {
    const key = String(getEmployeeKey(adv));
    let g = map.get(key);
    if (!g) {
      g = {
        _id: key,
        employeeName: adv.employeeName,
        records: [],
        count: 0,
        amount: 0,
        repaidAmount: 0,
        balance: 0,
        lastDate: null,
        reasons: "",
      };
      map.set(key, g);
    }
    g.records.push(adv);
    g.count += 1;
    if (adv.status !== "rejected") {
      g.amount += Number(adv.amount) || 0;
      g.repaidAmount += Number(adv.repaidAmount) || 0;
    }
    g.balance += getBalance(adv);
    if (!g.lastDate || new Date(adv.date) > new Date(g.lastDate)) {
      g.lastDate = adv.date;
    }
    if (adv.reason) g.reasons += ` ${adv.reason}`;
  });

  const groups = Array.from(map.values());
  groups.forEach((g) => g.records.sort((a, b) => new Date(b.date) - new Date(a.date)));
  // Most recent advance first (same order the server sends records in).
  groups.sort((a, b) => new Date(b.lastDate || 0) - new Date(a.lastDate || 0));
  return groups;
};
