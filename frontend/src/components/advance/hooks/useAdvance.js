// src/components/advance/hooks/useAdvance.js
import { useState, useEffect, useCallback, useMemo } from "react";
import { advanceService } from "../../../services/advanceService";
import { useModal } from "../../../hooks/useModal";
import { usePagination } from "../../../hooks/usePagination";
import { useSearch } from "../../../hooks/useSearch";
import { showToast } from "../../../utils/toast";
import { ITEMS_PER_PAGE } from "../../../utils/constants";
import { groupAdvances } from "../advanceGroups";

// Search looks at the staff name and the reasons of any of their advances.
const SEARCH_FIELDS = ["employeeName", "reasons"];

export const useAdvance = () => {
  const [advances, setAdvances] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState([]);

  const addModal = useModal();
  const editModal = useModal();
  const viewModal = useModal();

  const fetchAdvances = useCallback(async () => {
    try {
      setLoading(true);
      const res = await advanceService.getAll();
      setAdvances(res.data?.data || res.data || []);
    } catch (err) {
      showToast("error", err.response?.data?.message || "Failed to load advances");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAdvances();
  }, [fetchAdvances]);

  // BUGFIX: group into ONE row per staff member BEFORE search and
  // pagination. Pages used to be cut from the raw advance records and then
  // grouped page by page, so someone with advances on both sides of a page
  // break (Akash Kumar) showed up on page 1 and page 2 with split totals.
  const groups = useMemo(() => groupAdvances(advances), [advances]);

  const { searchTerm, setSearchTerm, filteredData } = useSearch(groups, SEARCH_FIELDS);

  const { currentPage, setCurrentPage, totalPages, currentData } = usePagination(
    filteredData,
    ITEMS_PER_PAGE.ADVANCE
  );

  // New search → back to page 1; list got shorter (delete) → stay in range.
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, setCurrentPage]);
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages, setCurrentPage]);

  // Selection holds individual advance ids as { id } (the shape the Table
  // and deleteSelected use). Ticking a staff row selects all their advances.
  const toggleSelect = useCallback((group) => {
    const ids = (group?.records || []).map((r) => r._id);
    if (!ids.length) return;
    setSelected((prev) => {
      const have = new Set(prev.map((s) => s.id));
      const allSelected = ids.every((id) => have.has(id));
      if (allSelected) return prev.filter((s) => !ids.includes(s.id));
      return [...prev, ...ids.filter((id) => !have.has(id)).map((id) => ({ id }))];
    });
  }, []);

  const toggleSelectAll = useCallback(
    (checked) => {
      setSelected(
        checked ? currentData.flatMap((g) => g.records.map((r) => ({ id: r._id }))) : []
      );
    },
    [currentData]
  );

  const deleteAdvance = useCallback(
    async (id, name) => {
      try {
        await advanceService.delete(id);
        showToast("success", `${name || "Advance"} deleted successfully`);
        setSelected((prev) => prev.filter((s) => s.id !== id));
        await fetchAdvances();
      } catch (err) {
        showToast("error", err.response?.data?.message || "Failed to delete advance");
      }
    },
    [fetchAdvances]
  );

  const deleteSelected = useCallback(async () => {
    try {
      await advanceService.deleteMany(selected.map((s) => s.id));
      showToast("success", "Selected advances deleted successfully");
      setSelected([]);
      await fetchAdvances();
    } catch (err) {
      showToast("error", err.response?.data?.message || "Failed to delete advances");
    }
  }, [selected, fetchAdvances]);

  const updateStatus = useCallback(
    async (id, status) => {
      try {
        await advanceService.updateStatus(id, status);
        showToast("success", `Advance marked as ${status}`);
        await fetchAdvances();
      } catch (err) {
        showToast("error", err.response?.data?.message || "Failed to update status");
      }
    },
    [fetchAdvances]
  );

  return {
    loading,
    currentData,
    // Number of staff rows matching the search (all pages).
    totalStaff: filteredData.length,
    totalPages,
    currentPage,
    setCurrentPage,
    selected,
    searchTerm,
    setSearchTerm,
    toggleSelect,
    toggleSelectAll,
    deleteAdvance,
    deleteSelected,
    updateStatus,
    fetchAdvances,
    editModal,
    viewModal,
    addModal,
  };
};
