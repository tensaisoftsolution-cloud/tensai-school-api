const express = require('express');
const router = express.Router();
const { getClassBulletins, generateExcel } = require('../controllers/bulletinController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.get('/', protect, authorize('secretary', 'director'), getClassBulletins);
router.post('/generate-excel', protect, generateExcel); // 👈 Add this line!

module.exports = router;