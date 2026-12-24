// src/components/advance/AdvanceList.jsx
import React, { useMemo, useState } from "react";
import { Pencil, Trash2, Eye, X } from "lucide-react";
import Table from "../common/Table";
import Pagination from "../common/Pagination";
import { formatCurrency } from "../../utils/numberUtils";
import { formatDateToDDMMMYYYY } from "../../utils/dateUtils";
import { getBalance } from "./advanceGroups";

const statusColors = {
  pending: "bg-yellow-100 text-yellow-700",
  approved: "bg-blue-100 text-blue-700",
  rejected: "bg-red-100 text-red-700",
  repaid: "bg-green-100 text-green-700",
};

const AdvanceList = ({
  groups = [], // one row per staff member (see advanceGroups.js)
  selected = [], // [{ id: advanceId }]
  toggleSelect,
  toggleSelectAll,
  onEdit,
  onDelete,
  currentPage,
  totalPages,
  onPageChange,
}) => {
  const [viewKey, setViewKey] = useState(null);

  const viewGroup = groups.find((g) => g._id === viewKey) || null;

  // A staff row shows as ticked when ALL of their advances are selected.
  // The Table compares rows by { id }, so pass the ticked rows that way.
  const selectedRows = useMemo(() => {
    const ids = new Set(selected.map((s) => s.id));
    return groups
      .filter((g) => g.records.length > 0 && g.records.every((r) => ids.has(r._id)))
      .map((g) => ({ id: g._id }));
  }, [groups, selected]);

  const columns = [
    {
      key: "employeeName",
      header: "Staff",
      align: "text-left",
      render: (row) => (
        <span className="font-medium text-gray-800">{row.employeeName}</span>
      ),
    },
    {
      key: "count",
      header: "Advances",
      render: (row) => (
        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-xs font-medium text-gray-700">
          {row.count}
        </span>
      ),
    },
    {
      key: "amount",
      header: "Total Amount",
      render: (row) => formatCurrency(row.amount),
    },
    {
      key: "repaidAmount",
      header: "Recovered",
      render: (row) => formatCurrency(row.repaidAmount),
    },
    {
      key: "balance",
      header: "Balance",
      render: (row) => (
        <span
          className={`font-semibold ${row.balance > 0 ? "text-amber-700" : "text-green-700"}`}
        >
          {formatCurrency(row.balance)}
        </span>
      ),
    },
    {
      key: "lastDate",
      header: "Last Advance",
      render: (row) => (row.lastDate ? formatDateToDDMMMYYYY(row.lastDate) : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex justify-center">
          <button
            onClick={() => setViewKey(row._id)}
            className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-sm"
            title="View all advances"
          >
            <Eye size={16} /> View
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <Table
        columns={columns}
        data={groups}
        selectable
        selected={selectedRows}
        onSelectAll={toggleSelectAll}
        onSelectRow={toggleSelect}
        emptyMessage="No advances found"
      />
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />

      {/* ---- View modal: all advances of one staff member ---- */}
      {viewGroup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setViewKey(null)}
        >
          <div
            className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div>
                <h3 className="text-lg font-semibold text-gray-800">
                  {viewGroup.employeeName}
                </h3>
                <p className="text-sm text-gray-500">
                  {viewGroup.count} advance{viewGroup.count > 1 ? "s" : ""} · Total{" "}
                  {formatCurrency(viewGroup.amount)} · Balance{" "}
                  <span className="font-medium text-amber-700">
                    {formatCurrency(viewGroup.balance)}
                  </span>
                </p>
              </div>
              <button
                onClick={() => setViewKey(null)}
                className="text-gray-400 hover:text-gray-600"
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="overflow-auto p-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-500 border-b">
                    <th className="py-2 text-left">Date</th>
                    <th className="py-2 text-right">Amount</th>
                    <th className="py-2 text-right">Recovered</th>
                    <th className="py-2 text-right">Balance</th>
                    <th className="py-2 text-left pl-4">Reason</th>
                    <th className="py-2 text-center">Status</th>
                    <th className="py-2 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {viewGroup.records.map((r) => {
                    const bal = getBalance(r);
                    return (
                      <tr key={r._id} className="border-b last:border-0">
                        <td className="py-2">{formatDateToDDMMMYYYY(r.date)}</td>
                        <td className="py-2 text-right">{formatCurrency(r.amount)}</td>
                        <td className="py-2 text-right">
                          {formatCurrency(r.repaidAmount || 0)}
                        </td>
                        <td
                          className={`py-2 text-right font-semibold ${bal > 0 ? "text-amber-700" : "text-green-700"}`}
                        >
                          {formatCurrency(bal)}
                        </td>
                        <td className="py-2 pl-4">{r.reason || "—"}</td>
                        <td className="py-2 text-center">
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium capitalize ${statusColors[r.status] || "bg-gray-100 text-gray-700"}`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="py-2">
                          <div className="flex justify-center gap-2">
                            <button
                              onClick={() => {
                                setViewKey(null);
                                onEdit(r);
                              }}
                              className="text-indigo-600"
                              title="Edit"
                            >
                              <Pencil size={16} />
                            </button>
                            <button
                              onClick={() => onDelete(r)}
                              className="text-red-600"
                              title="Delete"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AdvanceList;