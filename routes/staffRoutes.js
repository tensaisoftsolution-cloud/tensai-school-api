const express = require('express');
const router = express.Router();
const { getStaffList, createStaff, deleteStaff, updateStaff } = require('../controllers/staffController');
const { protect, authorize } = require('../middleware/authMiddleware');

// 👇 IMPORT THE CENTRAL MIDDLEWARE (Smart Folders + PDF Support)
const upload = require('../middleware/uploadMiddleware');

// 1. Get All Staff
router.get('/', protect, authorize('director', 'co_director', 'secretary', 'accountant'), getStaffList);

// 2. Create Staff (Using smart upload - handles photo, idDoc, certificateFile)
router.post('/', protect, authorize('director', 'secretary'), upload.any(), createStaff);

// 3. Delete Staff
router.delete('/:id', protect, authorize('director', 'secretary'), deleteStaff);

// 4. Update Staff (Using smart upload)
router.put('/:id', protect, authorize('director', 'secretary'), upload.any(), updateStaff);

module.exports = router;