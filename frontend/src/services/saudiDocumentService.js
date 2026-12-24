// src/services/saudiDocumentService.js — Saudi Arabia staff documents
// (Iqama, healthcare, driving license, passport, visa). Backend:
// /api/documents/saudi/*
import api from "../utils/api";

const UPLOAD_TIMEOUT = 120000;

export const saudiDocumentService = {
  // Staff (own documents). Staff can add and view; they cannot edit / delete.
  getMine: () => api.get("/api/documents/saudi/me"),
  addMine: (payload) => api.post("/api/documents/saudi/me", payload, { timeout: UPLOAD_TIMEOUT }),
  // Admin / super admin
  getForStaff: (staffId) => api.get(`/api/documents/saudi/staff/${staffId}`),
  saveForStaff: (staffId, payload) =>
    api.post(`/api/documents/saudi/staff/${staffId}`, payload, { timeout: UPLOAD_TIMEOUT }),
  deleteForStaff: (staffId, type) => api.delete(`/api/documents/saudi/staff/${staffId}/${type}`),
  // Notifications: documents ending within 15 days or already expired.
  getAlerts: () => api.get("/api/documents/saudi/alerts"),
};
