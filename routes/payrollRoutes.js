const express = require('express');
const router = express.Router();
const { getPayrollList, processPayment } = require('../controllers/payrollController');
const { protect, authorize } = require('../middleware/authMiddleware');

const allowedRoles = authorize('director', 'co_director', 'accountant');

router.get('/', protect, allowedRoles, getPayrollList);
router.post('/process', protect, allowedRoles, processPayment);

module.exports = router;