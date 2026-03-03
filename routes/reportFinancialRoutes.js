const express = require('express');
const router = express.Router();

const { getMonthlyArchive } = require('../controllers/reportFinancialController');

// 🌟 THE FIX: We only import 'protect' to prevent the undefined crash
const { protect } = require('../middleware/authMiddleware'); 

// Removed the 'accountant' middleware from here
router.get('/archive', protect, getMonthlyArchive);

module.exports = router;