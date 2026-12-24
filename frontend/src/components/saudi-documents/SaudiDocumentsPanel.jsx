// src/components/saudi-documents/SaudiDocumentsPanel.jsx
//
// Saudi Arabia staff documents: Iqama, Healthcare, Driving License, Passport
// and Visa — each with a number, start date, end date and a photo of the
// front side and / or the back side.
//
//   mode="admin" (admin / super admin): add, edit, replace, view, delete.
//   mode="self"  (staff):               add and view only. Once a document is
//                                       uploaded it cannot be edited or deleted
//                                       — only the admin can.
import React, { useCallback, useEffect, useState } from "react";
import { Eye, Pencil, Plus, Trash2, FileText, Upload, X } from "lucide-react";
import Button from "../common/Button";
import Modal from "../common/Modal";
import Spinner from "../common/Spinner";
import { saudiDocumentService } from "../../services/saudiDocumentService";
import { fileUrl, readFileForUpload } from "../../services/documentService";
import { formatDateToDDMMMYYYY } from "../../utils/dateUtils";
import { showToast } from "../../utils/toast";

const MAX_BYTES = 8 * 1024 * 1024;
const SHRINK_ABOVE = 2 * 1024 * 1024;

// Phone photos are big: shrink them before upload (PDFs are sent as they are).
const prepareFile = async (file) => {
  if (file.type.startsWith("image/") && file.type !== "image/gif" && file.size > SHRINK_ABOVE) {
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = url;
      });
      const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      return { data: dataUrl.split(",")[1] || "", mimeType: "image/jpeg", fileName: file.name.replace(/\.\w+$/, "") + ".jpg" };
    } catch {
      /* fall through and send the original */
    }
  }
  return readFileForUpload(file);
};

// "2026-11-04" -> "04 Nov 2026" (no time zone shifting for plain dates).
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
};

const STATUS_STYLES = {
  valid: "bg-green-100 text-green-700",
  expiring: "bg-amber-100 text-amber-800",
  expired: "bg-red-100 text-red-700",
};

const statusText = (doc) => {
  if (doc.status === "expired") {
    const n = Math.abs(doc.daysLeft);
    return `Expired ${n} day${n === 1 ? "" : "s"} ago`;
  }
  if (doc.daysLeft === 0) return "Expires today";
  if (doc.status === "expiring") return `Expires in ${doc.daysLeft} day${doc.daysLeft === 1 ? "" : "s"}`;
  return "Valid";
};

// ── One side (front / back) picker ───────────────────────────────────────
const SidePicker = ({ label, file, existingUrl, existingIsImage, removed, canRemove, onPick, onRemove }) => {
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    if (file && file.type.startsWith("image/")) {
      const url = URL.createObjectURL(file);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreview(null);
    return undefined;
  }, [file]);

  const showExisting = !file && existingUrl && !removed;
  return (
    <div className="rounded-lg border border-dashed border-gray-300 p-3">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-medium text-gray-700">{label}</p>
        {(file || (showExisting && canRemove)) && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
          >
            <X size={12} /> Remove
          </button>
        )}
      </div>
      <div className="flex items-center gap-3">
        {preview ? (
          <img src={preview} alt={label} className="w-16 h-16 rounded-md object-cover border border-gray-200" />
        ) : showExisting && existingIsImage ? (
          <img src={fileUrl(existingUrl)} alt={label} className="w-16 h-16 rounded-md object-cover border border-gray-200" />
        ) : file || showExisting ? (
          <div className="w-16 h-16 rounded-md bg-green-100 text-green-700 flex items-center justify-center">
            <FileText size={22} />
          </div>
        ) : (
          <div className="w-16 h-16 rounded-md bg-gray-100 text-gray-400 flex items-center justify-center text-[11px] text-center px-1">
            No photo
          </div>
        )}
        <label className="inline-flex items-center gap-1.5 cursor-pointer text-sm px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-50 text-gray-700">
          <Upload size={14} /> {file || showExisting ? "Change" : "Choose photo / PDF"}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onPick(f);
            }}
          />
        </label>
      </div>
      {file && <p className="text-xs text-gray-500 mt-1.5 truncate">{file.name}</p>}
    </div>
  );
};

// ── Add / edit form ──────────────────────────────────────────────────────
const DocumentFormModal = ({ doc, isOpen, onClose, onSubmit, saving }) => {
  const editing = !!doc?.uploaded;
  const [number, setNumber] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [removeFront, setRemoveFront] = useState(false);
  const [removeBack, setRemoveBack] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen || !doc) return;
    setNumber(doc.number || "");
    setStartDate(doc.startDate || "");
    setEndDate(doc.endDate || "");
    setFront(null);
    setBack(null);
    setRemoveFront(false);
    setRemoveBack(false);
    setError("");
  }, [isOpen, doc]);

  if (!doc) return null;

  const pick = (setter, clearRemoved) => (file) => {
    if (file.size > MAX_BYTES * 2) {
      setError("That file is too large. Please choose one under 8 MB.");
      return;
    }
    if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
      setError("Choose a photo (JPG / PNG) or a PDF file.");
      return;
    }
    setError("");
    setter(file);
    clearRemoved(false);
  };

  const submit = async () => {
    if (!startDate) return setError("Start date is required.");
    if (!endDate) return setError("End date is required.");
    if (endDate < startDate) return setError("End date cannot be before the start date.");
    const hasFront = !!front || (editing && doc.hasFront && !removeFront);
    const hasBack = !!back || (editing && doc.hasBack && !removeBack);
    if (!hasFront && !hasBack) return setError("Add a photo of the front side or the back side (or both).");
    setError("");

    const payload = { type: doc.type, number, startDate, endDate };
    try {
      if (front) payload.front = await prepareFile(front);
      if (back) payload.back = await prepareFile(back);
    } catch {
      return setError("Could not read the file. Please try another one.");
    }
    if (removeFront && !front) payload.removeFront = true;
    if (removeBack && !back) payload.removeBack = true;
    onSubmit(payload);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title={`${editing ? "Edit" : "Add"} ${doc.label}`}
      size="max-w-lg"
      actions={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} disabled={saving}>
            {editing ? "Save changes" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-700 mb-1 block">{doc.numberLabel || "Number"}</label>
          <input
            type="text"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder={doc.placeholder || ""}
            maxLength={40}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]"
          />
          {doc.hint && <p className="text-xs text-gray-400 mt-1">{doc.hint}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">
              Start date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">
              End date (expiry) <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]"
            />
          </div>
        </div>

        <p className="text-xs text-gray-500">
          Upload the <b>front side</b>, the <b>back side</b>, or <b>both</b>. JPG, PNG or PDF.
        </p>
        <SidePicker
          label="Front side"
          file={front}
          existingUrl={editing ? doc.frontUrl : null}
          existingIsImage={doc.frontIsImage}
          removed={removeFront}
          canRemove={editing && doc.hasBack}
          onPick={pick(setFront, setRemoveFront)}
          onRemove={() => (front ? setFront(null) : setRemoveFront(true))}
        />
        <SidePicker
          label="Back side"
          file={back}
          existingUrl={editing ? doc.backUrl : null}
          existingIsImage={doc.backIsImage}
          removed={removeBack}
          canRemove={editing && doc.hasFront}
          onPick={pick(setBack, setRemoveBack)}
          onRemove={() => (back ? setBack(null) : setRemoveBack(true))}
        />

        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

// ── The panel ────────────────────────────────────────────────────────────
const SaudiDocumentsPanel = ({ staffId, mode = "admin", title = "Saudi Arabia Documents" }) => {
  const admin = mode === "admin";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); // the document being added / edited
  const [saving, setSaving] = useState(false);
  const [busyType, setBusyType] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = admin ? await saudiDocumentService.getForStaff(staffId) : await saudiDocumentService.getMine();
      setData(res.data?.data || null);
    } catch (err) {
      showToast("error", err.response?.data?.message || "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }, [admin, staffId]);

  useEffect(() => {
    load();
  }, [load]);

  const tellBellToRefresh = () => window.dispatchEvent(new Event("saudiDocumentsChanged"));

  const save = async (payload) => {
    setSaving(true);
    try {
      const res = admin
        ? await saudiDocumentService.saveForStaff(staffId, payload)
        : await saudiDocumentService.addMine(payload);
      setData(res.data?.data || null);
      setForm(null);
      showToast("success", res.data?.message || "Saved");
      tellBellToRefresh();
    } catch (err) {
      showToast("error", err.response?.data?.message || "Could not save the document");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (doc) => {
    if (!window.confirm(`Delete ${doc.label}${data?.staffName ? ` of ${data.staffName}` : ""}? This cannot be undone.`)) return;
    setBusyType(doc.type);
    try {
      const res = await saudiDocumentService.deleteForStaff(staffId, doc.type);
      setData(res.data?.data || null);
      showToast("success", res.data?.message || "Deleted");
      tellBellToRefresh();
    } catch (err) {
      showToast("error", err.response?.data?.message || "Could not delete");
    } finally {
      setBusyType(null);
    }
  };

  const docs = data?.documents || [];

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">{title}</p>
      {!admin && (
        <p className="text-xs text-gray-500 mb-3">
          You can add your documents and view them here. After a document is uploaded, only your admin can change or
          delete it.
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      ) : !data ? null : (
        <div className="space-y-2">
          {docs.map((doc) => (
            <div key={doc.type} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-gray-800">{doc.label}</p>
                    {doc.uploaded ? (
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${STATUS_STYLES[doc.status]}`}>
                        {statusText(doc)}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-gray-200 text-gray-600">
                        Not uploaded
                      </span>
                    )}
                  </div>
                  {doc.uploaded && (
                    <div className="mt-1 text-xs text-gray-500 space-y-0.5">
                      {doc.number && (
                        <p>
                          {doc.numberLabel}: <span className="font-medium text-gray-700">{doc.number}</span>
                        </p>
                      )}
                      <p>
                        Start: <span className="font-medium text-gray-700">{fmtDay(doc.startDate)}</span>
                        {"  ·  "}End:{" "}
                        <span className="font-medium text-gray-700">{fmtDay(doc.endDate)}</span>
                      </p>
                      {doc.uploadedByName && (
                        <p>
                          Added by {doc.uploadedByName} on {formatDateToDDMMMYYYY(doc.uploadedAt)}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 flex-shrink-0">
                  {busyType === doc.type ? (
                    <Spinner />
                  ) : doc.uploaded ? (
                    <>
                      {doc.hasFront && (
                        <a href={fileUrl(doc.frontUrl)} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="outline">
                            <Eye size={14} /> Front
                          </Button>
                        </a>
                      )}
                      {doc.hasBack && (
                        <a href={fileUrl(doc.backUrl)} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="outline">
                            <Eye size={14} /> Back
                          </Button>
                        </a>
                      )}
                      {admin && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setForm(doc)}>
                            <Pencil size={14} /> Edit
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => remove(doc)}>
                            <Trash2 size={14} />
                          </Button>
                        </>
                      )}
                    </>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setForm(doc)}>
                      <Plus size={14} /> Add
                    </Button>
                  )}
                </div>
              </div>

              {doc.uploaded && doc.status !== "valid" && (
                <p className={`mt-2 text-xs ${doc.status === "expired" ? "text-red-600" : "text-amber-700"}`}>
                  {doc.status === "expired"
                    ? "This document has expired. Please renew it."
                    : "This document is about to expire. Please renew it soon."}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <DocumentFormModal
        doc={form}
        isOpen={!!form}
        onClose={() => setForm(null)}
        onSubmit={save}
        saving={saving}
      />
    </div>
  );
};

export default SaudiDocumentsPanel;
