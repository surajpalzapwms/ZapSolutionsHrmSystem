// src/components/attendance/hooks/useStaffSummary.js
import { useState, useEffect, useCallback, useRef } from "react";
import { attendanceService } from "../../../services/attendanceService";
import { showToast } from "../../../utils/toast";
import { DATA_CHANGED_EVENT } from "../../../utils/api";

// PERFORMANCE
// -----------
// The staff list used to start empty (spinner) on EVERY visit to the
// Attendance page and wait for the server. It is now kept in memory for the
// browser tab, so coming back to the page shows the last list instantly and
// refreshes it quietly in the background. Two screens asking at the same
// moment share one request. After a save, fetchStaffSummary() always goes
// to the server.
let cachedList = null;
let inFlight = null;
let generation = 0; // bumped on every save; an older response isn't cached

// Any save anywhere in the app (e.g. making a staff member Inactive on the
// Staff page) drops the copy, so the next visit never shows old data.
if (typeof window !== "undefined") {
  window.addEventListener(DATA_CHANGED_EVENT, () => {
    cachedList = null;
    inFlight = null;
    generation++;
  });
}

const loadFromServer = () => {
  if (!inFlight) {
    const gen = generation;
    const p = attendanceService
      .getStaffSummary()
      .then((res) => {
        const list = res.data?.data || [];
        if (gen === generation) cachedList = list;
        return list;
      })
      .finally(() => {
        if (inFlight === p) inFlight = null;
      });
    inFlight = p;
  }
  return inFlight;
};

export const useStaffSummary = () => {
  const [staffList, setStaffList] = useState(() => cachedList || []);
  const [loading, setLoading] = useState(!cachedList);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const fetchStaffSummary = useCallback(async () => {
    try {
      if (!cachedList) setLoading(true);
      const list = await loadFromServer();
      if (mounted.current) setStaffList(list);
    } catch (err) {
      if (mounted.current) {
        showToast("error", err.response?.data?.message || "Failed to load Staff list");
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStaffSummary();
  }, [fetchStaffSummary]);

  return { staffList, loading, fetchStaffSummary };
};
