const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");

// 🌟 NEW: Multer Configuration to handle the School Logo upload
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/"); // Saves directly to your static uploads folder
  },
  filename: function (req, file, cb) {
    cb(null, "logo-" + Date.now() + path.extname(file.originalname));
  },
});

// Using upload.any() to guarantee it catches the file regardless of the exact frontend field name
const upload = multer({ storage: storage });

const { 
  login, register, getSchools, sendBroadcast, toggleUserStatus, getLogs, deleteSchool, getSaaSSettings, updateSaaSSettings,
  requestPasswordReset, verifyResetOtp, resetPassword, getPublicSaaSSettings
} = require("../controllers/authController");

const { protect, authorize } = require("../middleware/authMiddleware");

// PUBLIC ROUTES
router.post("/login", login);

// 🌟 FIXED: Added Multer middleware to unpack the multipart/form-data
router.post("/register", upload.any(), register); 

router.get("/public-saas-settings", getPublicSaaSSettings);

// PUBLIC FORGOT PASSWORD ROUTES
router.post("/forgot-password", requestPasswordReset);
router.post("/verify-reset-otp", verifyResetOtp);
router.post("/reset-password", resetPassword);
router.post('/register', upload.single('schoolLogo'), register);
// PROTECTED ROUTES
router.delete("/:id", protect, authorize('superAdmin'), deleteSchool);
router.get("/schools", getSchools);
router.post("/broadcast", sendBroadcast);
router.get("/logs", getLogs);
router.get('/saas-settings', protect, authorize('superAdmin'), getSaaSSettings);
router.put('/saas-settings', protect, authorize('superAdmin'), updateSaaSSettings);
router.put("/status/:id", toggleUserStatus);

module.exports = router;