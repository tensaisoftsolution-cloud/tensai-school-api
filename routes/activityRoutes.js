const express = require('express');
const router = express.Router();
const { getActivities, createActivity, updateActivity, deleteActivity, getPublicActivities } = require('../controllers/activityController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

router.route('/').get(protect, getActivities);
router.route('/')
  .get(protect, getActivities)
  .post(protect, authorize('secretary', 'director'), upload.single('photo'), createActivity);

// 🌟 THE FIX: Added .put() here 👇
router.route('/:id')
  .put(protect, authorize('secretary', 'director'), upload.single('photo'), updateActivity)
  .delete(protect, authorize('secretary', 'director'), deleteActivity);

router.get('/public/clubs/:clubId', getPublicActivities);

module.exports = router;