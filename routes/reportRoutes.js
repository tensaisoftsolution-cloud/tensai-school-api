const express = require('express');
const router = express.Router();
const { sendReport } = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Allow Secretaries, Accountants, etc. to send reports
router.post('/', protect, authorize('secretary', 'accountant', 'teacher', 'director'), sendReport);

module.exports = router;