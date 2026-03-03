const express = require('express');
const router = express.Router();
const { getTemplates, createTemplate, updateTemplate, toggleFavorite, deleteTemplate, compileTemplate } = require('../controllers/templateController');
const { protect, authorize } = require('../middleware/authMiddleware');
const upload = require('../middleware/uploadMiddleware'); 

router.use(protect);
router.use(authorize('secretary', 'director', 'co_director'));

router.route('/')
    .get(getTemplates)
    .post(upload.single('backgroundImage'), createTemplate);

router.route('/:id')
    .put(upload.single('backgroundImage'), updateTemplate)
    .delete(deleteTemplate);

router.put('/:id/favorite', toggleFavorite);

// 🌟 THE NEW REAL CALL ROUTE
router.get('/:id/compile', compileTemplate);

module.exports = router;