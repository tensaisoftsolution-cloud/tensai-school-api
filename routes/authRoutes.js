const express = require("express");
const router = express.Router();
const { 
  login, register, getSchools, sendBroadcast, toggleUserStatus, getLogs, deleteSchool, getSaaSSettings, updateSaaSSettings,
  requestPasswordReset, verifyResetOtp, resetPassword, getPublicSaaSSettings
} = require("../controllers/authController");

const { protect, authorize } = require("../middleware/authMiddleware");

// PUBLIC ROUTES
router.post("/login", login);
router.post("/register", register);
router.get("/public-saas-settings", getPublicSaaSSettings); // 🌟 NEW: Safe public fetch

// PUBLIC FORGOT PASSWORD ROUTES
router.post("/forgot-password", requestPasswordReset);
router.post("/verify-reset-otp", verifyResetOtp);
router.post("/reset-password", resetPassword);

// PROTECTED ROUTES
router.delete("/:id", protect, authorize('superAdmin'), deleteSchool);
router.get("/schools", getSchools);
router.post("/broadcast", sendBroadcast);
router.get("/logs", getLogs);
router.get('/saas-settings', protect, authorize('superAdmin'), getSaaSSettings);
router.put('/saas-settings', protect, authorize('superAdmin'), updateSaaSSettings);
router.put("/status/:id", toggleUserStatus);

module.exports = router;