const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
// Make sure this path points correctly to your emergencyController
const { sendEmergencyAlert } = require('../controllers/emergencyController'); 

// 🌟 THE FIX: Use '/' because server.js already adds '/api/emergency'
router.post('/', protect, sendEmergencyAlert);

module.exports = router;