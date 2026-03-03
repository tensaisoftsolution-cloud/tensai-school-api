const express = require("express");
const router = express.Router();
const { getDashboardStats, getSecretaryStats } = require("../controllers/statsController");
const { protect, authorize } = require("../middleware/authMiddleware");

// Super Admin Dashboard Stats
router.get("/dashboard", protect, authorize('superAdmin', 'admin'), getDashboardStats);

// Secretary/Director Stats
router.get("/secretary", protect, authorize('secretary', 'director', 'superAdmin'), getSecretaryStats);

module.exports = router;