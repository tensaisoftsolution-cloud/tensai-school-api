const express = require('express');
const router = express.Router();
const { getClubs, getPublicClubs, createClub, updateClub, deleteClub, applyToClub, getClubMembers, processApplication, removeMember } = require('../controllers/clubController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware');

// 🌟 GUEST ROUTE: No protection needed for public vitrine
router.get('/public/schools/:schoolId', getPublicClubs);

router.route('/')
  .get(protect, getClubs)
  .post(protect, authorize('secretary', 'director'), upload.single('logo'), createClub);

router.route('/:id')
  .put(protect, authorize('secretary', 'director'), upload.single('logo'), updateClub)
  .delete(protect, authorize('secretary', 'director'), deleteClub);

router.post('/:id/apply', protect, applyToClub);
router.get('/:id/members', protect, getClubMembers);
router.post('/:id/members/process', protect, processApplication);
router.post('/:id/members/remove', protect, removeMember);

module.exports = router;