const express = require('express');
const router = express.Router();
const { protect, roleCheck } = require('../middleware/authMiddleware');
const { getDriverManifest, updateTripStatus, boardStudent } = require('../controllers/transportController');

// 🚌 DRIVER ROUTES
router.get('/manifest', protect, roleCheck(['driver']), getDriverManifest);
router.put('/status', protect, roleCheck(['driver']), updateTripStatus);
router.put('/board/:studentId', protect, roleCheck(['driver']), boardStudent);

module.exports = router;