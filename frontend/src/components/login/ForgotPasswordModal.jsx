// src/components/login/ForgotPasswordModal.jsx
//
// SUPER ADMIN "Forgot password?": enter the super admin e-mail → a 6-digit
// code is e-mailed to the recovery e-mail (zapsolutionz@gmail.com unless the
// super admin changed it) → enter the code and a new password.
import React, { useState } from "react";
import Modal from "../common/Modal";
import Button from "../common/Button";
import api from "../../utils/api";
import { showToast } from "../../utils/toast";

const field =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]";

const ForgotPasswordModal = ({ isOpen, onClose, initialEmail = "", onDone }) => {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(initialEmail.includes("@") ? initialEmail : "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    if (busy) return;
    setStep(1);
    setCode("");
    setPassword("");
    setConfirm("");
    setError("");
    onClose();
  };

  const sendCode = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter the super admin e-mail.");
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/api/auth/super-admin/forgot-password", { email: email.trim() });
      setSentTo(res.data?.sentTo || "");
      setStep(2);
      showToast("success", "Check your recovery e-mail for the 6-digit code.");
    } catch (err) {
      setError(err.response?.data?.message || "Could not send the code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    if (!/^\d{6}$/.test(code.trim())) return setError("Enter the 6-digit code from the e-mail.");
    if (password.length < 6) return setError("New password must be at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setError("");
    setBusy(true);
    try {
      const res = await api.post("/api/auth/super-admin/reset-password", {
        email: email.trim(),
        code: code.trim(),
        newPassword: password,
      });
      showToast("success", res.data?.message || "Password changed.");
      onDone?.(email.trim());
      setStep(1);
      setCode("");
      setPassword("");
      setConfirm("");
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Could not reset the password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title="Super admin: reset password"
      size="max-w-md"
      actions={
        step === 1 ? (
          <>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={sendCode} loading={busy} disabled={busy}>
              Send code
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={() => { setStep(1); setError(""); }} disabled={busy}>
              Back
            </Button>
            <Button onClick={reset} loading={busy} disabled={busy}>
              Reset password
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {step === 1 ? (
          <>
            <p className="text-sm text-gray-600">
              Enter the super admin e-mail. A 6-digit reset code will be sent to the super admin&apos;s recovery
              e-mail address.
            </p>
            <p className="text-xs text-gray-500">
              Admins and staff: please ask your admin to reset your password.
            </p>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Super admin e-mail</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="superadmin@company.com"
                className={field}
                autoFocus
              />
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600">
              If that is a super admin account, a code was sent{sentTo ? ` to ${sentTo}` : ""}. It is valid for 10
              minutes.
            </p>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">6-digit code</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className={`${field} tracking-[0.4em] text-center text-lg`}
                autoFocus
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">New password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className={field}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Confirm new password</label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                className={field}
              />
            </div>
          </>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </Modal>
  );
};

export default ForgotPasswordModal;
