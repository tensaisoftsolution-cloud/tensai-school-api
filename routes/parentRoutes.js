const express = require('express');
const router = express.Router();
const { getParentDashboard, getChildBulletin, generateAIReport, updateChildLocation } = require('../controllers/parentController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Only Parents can access these routes
router.get('/dashboard', protect, authorize('parent'), getParentDashboard);
router.put('/child-location/:childId', protect, authorize('parent'), updateChildLocation);

// Get the Bulletin Data (Trimester or Annual)
router.get('/bulletin/:studentId', protect, authorize('parent'), getChildBulletin);

// 🌟 NEW: Generate AI Report Route
router.get('/bulletin/:studentId/ai-report', protect, authorize('parent'), generateAIReport);

module.exports = router;