const express = require('express');
const router = express.Router();
// Import the controller functions
const { getSecretarySettings, updateSecretarySettings } = require('../controllers/secretarySettingsController');
const { protect, authorize } = require('../middleware/authMiddleware');

// 🌟 CONNECT DIRECTLY TO THE CONTROLLER
// Do not write inline async(req, res) logic here because it was missing the Model import
router.route('/')
  .get(protect, authorize('secretary', 'director', 'superAdmin', 'teacher'), getSecretarySettings)
  .put(protect, authorize('secretary', 'director'), updateSecretarySettings);

module.exports = router;