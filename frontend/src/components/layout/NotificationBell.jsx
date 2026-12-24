// src/components/layout/NotificationBell.jsx
//
// Header bell. For admins of a Saudi Arabia company it lists every staff
// document (Iqama, healthcare, driving license, passport, visa) whose end date
// is within 15 days or already passed, e.g.
//   "Ahmed Ali's Passport will expire on 12 Nov 2026 (in 8 days)."
// The list is worked out by the server, so it is always current and an item
// disappears as soon as the admin updates the end date.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, AlertTriangle, Clock } from "lucide-react";
import { saudiDocumentService } from "../../services/saudiDocumentService";
import { isAdminUser, getCurrentUser } from "../../utils/authUser";
import { useIsSaudiCompany } from "../../utils/saudi";
import { showToast } from "../../utils/toast";

const REFRESH_MS = 5 * 60 * 1000;

const NotificationBell = () => {
  const navigate = useNavigate();
  const isSaudi = useIsSaudiCompany();
  const admin = isAdminUser(getCurrentUser());
  const active = admin && isSaudi;

  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await saudiDocumentService.getAlerts();
      setData(res.data?.data || null);
      return res.data?.data || null;
    } catch {
      // Background call — never bother the user (e.g. no company opened yet).
      return null;
    }
  }, []);

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    load().then((d) => {
      // Tell the admin once per browser session, not on every page change.
      if (!alive || !d?.count) return;
      try {
        if (sessionStorage.getItem("saudiDocAlertShown")) return;
        sessionStorage.setItem("saudiDocAlertShown", "1");
      } catch {
        /* storage blocked — just skip the once-only guard */
      }
      showToast(
        "warning",
        `${d.count} staff document${d.count === 1 ? "" : "s"} expired or ending within ${d.threshold} days. Click the bell.`,
      );
    });
    const timer = setInterval(load, REFRESH_MS);
    const onChanged = () => load();
    window.addEventListener("saudiDocumentsChanged", onChanged);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("saudiDocumentsChanged", onChanged);
    };
  }, [active, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => wrapRef.current && !wrapRef.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!active) {
    return (
      <button className="relative p-2 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer" aria-label="Notifications">
        <Bell size={18} />
      </button>
    );
  }

  const items = data?.items || [];
  const count = data?.count || 0;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        onClick={() => {
          setOpen((v) => !v);
          load();
        }}
        className="relative p-2 rounded-full text-gray-500 hover:bg-gray-100 cursor-pointer"
        aria-label={`Notifications${count ? `, ${count} document alert${count === 1 ? "" : "s"}` : ""}`}
        aria-expanded={open}
      >
        <Bell size={18} />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[1.1rem] h-[1.1rem] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center leading-none">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[92vw] bg-white rounded-xl shadow-xl border border-gray-200 z-50">
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-sm font-semibold text-gray-800">Document alerts</p>
            <p className="text-xs text-gray-500">Expired or ending within {data?.threshold ?? 15} days</p>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-500 text-center">No documents are expiring soon.</p>
            ) : (
              items.map((item) => (
                <button
                  key={item.docId}
                  onClick={() => {
                    setOpen(false);
                    navigate("/hrmlayout/staff");
                  }}
                  className="w-full text-left flex gap-3 px-4 py-3 hover:bg-gray-50 border-b border-gray-50 last:border-b-0"
                >
                  <span
                    className={`mt-0.5 flex-shrink-0 ${item.status === "expired" ? "text-red-600" : "text-amber-600"}`}
                  >
                    {item.status === "expired" ? <AlertTriangle size={16} /> : <Clock size={16} />}
                  </span>
                  <span className="text-sm text-gray-700 leading-snug">{item.message}</span>
                </button>
              ))
            )}
          </div>
          {items.length > 0 && (
            <p className="px-4 py-2 text-[11px] text-gray-400 border-t border-gray-100">
              Open the staff member and edit the document to update its end date.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
