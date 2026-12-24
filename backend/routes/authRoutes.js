import express from "express";
import {
  register,
  login,
  getMe,
  logout,
  changePassword,
  checkAdminExists,
  getPermissionTabs,
  listAdmins,
  updateAdminPermissions,
  getLoginLink,
  superAdminForgotPassword,
  superAdminResetPassword,
  getRecoveryEmail,
  updateRecoveryEmail,
} from "../controllers/authController.js";
import { protect, allowSuperAdminOnly } from "../middleware/auth.js";
import {
  loginRateLimiter,
  generalAuthRateLimiter,
  passwordResetLimiter,
} from "../middleware/rateLimiter.js";

const router = express.Router();

router.get("/admin-exists", generalAuthRateLimiter, checkAdminExists);
// Register can only ever create one (the bootstrap super admin) account in
// practice, but it's still unauthenticated and hits the DB + bcrypt, so it
// gets the same throttling as login rather than being left wide open.
router.post("/register", loginRateLimiter, register);
router.post("/login", loginRateLimiter, login);
// Super admin's company login link -> fills the admin's e-mail + password.
router.get("/login-link/:token", loginRateLimiter, getLoginLink);
router.get("/me", protect, getMe);
router.post("/logout", protect, logout);
router.put("/change-password", protect, changePassword);
// Super admin forgot-password: e-mail a 6-digit code, then set a new password.
router.post("/super-admin/forgot-password", passwordResetLimiter, superAdminForgotPassword);
router.post("/super-admin/reset-password", passwordResetLimiter, superAdminResetPassword);
router.get("/recovery-email", protect, getRecoveryEmail);
router.put("/recovery-email", protect, updateRecoveryEmail);

// Permissions management — only the super admin can view every account
// (staff + admin), promote staff to admin, and edit which tabs an admin
// account can see.
router.get("/permission-tabs", protect, getPermissionTabs);
router.get("/admins", protect, allowSuperAdminOnly, listAdmins);
router.put(
  "/admins/:id/permissions",
  protect,
  allowSuperAdminOnly,
  updateAdminPermissions,
);

export default router;