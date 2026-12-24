// src/components/layout/ChangePasswordModal.jsx
//
// Change your own password (every role). The super admin also sees where the
// "forgot password" code is sent (recovery e-mail) and can change it.
import React, { useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import api from "../../utils/api";
import { showToast } from "../../utils/toast";
import { isSuperAdminUser } from "../../utils/authUser";

const field =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]";

const PasswordInput = ({ label, value, onChange, autoComplete }) => {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="text-sm font-medium text-gray-700 mb-1 block">{label}</label>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          className={`${field} pr-10`}
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 text-gray-400 hover:text-gray-600"
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  );
};

const ChangePasswordModal = ({ isOpen, onClose }) => {
  const superAdmin = isSuperAdminUser();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [recovery, setRecovery] = useState("");
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [savingRecovery, setSavingRecovery] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setCurrent("");
    setNext("");
    setConfirm("");
    setError("");
    setRecoveryPassword("");
    if (superAdmin) {
      api
        .get("/api/auth/recovery-email")
        .then((res) => setRecovery(res.data?.data?.recoveryEmail || ""))
        .catch(() => {});
    }
  }, [isOpen, superAdmin]);

  const submit = async () => {
    if (!current) return setError("Enter your current password.");
    if (next.length < 6) return setError("New password must be at least 6 characters.");
    if (next !== confirm) return setError("New password and confirm password do not match.");
    if (next === current) return setError("The new password must be different from the current one.");
    setError("");
    setSaving(true);
    try {
      await api.put("/api/auth/change-password", { currentPassword: current, newPassword: next });
      showToast("success", "Password changed successfully");
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Could not change the password.");
    } finally {
      setSaving(false);
    }
  };

  const saveRecovery = async () => {
    if (!/^\S+@\S+\.\S+$/.test(recovery)) return showToast("error", "Enter a valid e-mail address.");
    if (!recoveryPassword) return showToast("error", "Enter your current password to confirm.");
    setSavingRecovery(true);
    try {
      const res = await api.put("/api/auth/recovery-email", {
        currentPassword: recoveryPassword,
        recoveryEmail: recovery,
      });
      setRecovery(res.data?.data?.recoveryEmail || recovery);
      setRecoveryPassword("");
      showToast("success", "Recovery e-mail saved");
    } catch (err) {
      showToast("error", err.response?.data?.message || "Could not save the recovery e-mail.");
    } finally {
      setSavingRecovery(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={saving ? () => {} : onClose}
      title="Change password"
      size="max-w-md"
      actions={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={submit} loading={saving} disabled={saving}>
            Change password
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <PasswordInput label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
        <PasswordInput label="New password" value={next} onChange={setNext} autoComplete="new-password" />
        <PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        {error && <p className="text-sm text-red-600">{error}</p>}

        {superAdmin && (
          <div className="border-t border-gray-200 pt-4 space-y-3">
            <div>
              <p className="text-sm font-semibold text-gray-800">Password recovery e-mail</p>
              <p className="text-xs text-gray-500">
                If you forget your password, a 6-digit reset code is sent to this e-mail (Login page → “Forgot
                password?”).
              </p>
            </div>
            <input
              type="email"
              value={recovery}
              onChange={(e) => setRecovery(e.target.value)}
              placeholder="zapsolutionz@gmail.com"
              className={field}
            />
            <PasswordInput
              label="Current password (to confirm)"
              value={recoveryPassword}
              onChange={setRecoveryPassword}
              autoComplete="current-password"
            />
            <Button size="sm" variant="outline" onClick={saveRecovery} loading={savingRecovery} disabled={savingRecovery}>
              Save recovery e-mail
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default ChangePasswordModal;
