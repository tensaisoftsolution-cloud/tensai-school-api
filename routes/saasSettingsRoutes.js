const express = require('express');
const router = express.Router();
const multer = require('multer'); 
const fs = require('fs');
const path = require('path');
const { getSaaSSettings, updateSaaSSettings, updateSaaSBranding } = require('../controllers/saasSettingsController');
const { protect, authorize } = require('../middleware/authMiddleware');

const saasStorage = multer.diskStorage({
    destination(req, file, cb) {
        // 1. Create the folder using the absolute path so the server doesn't crash
        const absoluteDir = path.join(__dirname, '../uploads/saas');
        if (!fs.existsSync(absoluteDir)) fs.mkdirSync(absoluteDir, { recursive: true });
        
        // 🌟 2. THE FIX: Tell Multer to save the path as a RELATIVE string!
        // This stops the database from saving "C:/..." and saves "uploads/saas/" instead.
        cb(null, 'uploads/saas/'); 
    },
    filename(req, file, cb) {
        cb(null, `global_logo_${Date.now()}${path.extname(file.originalname)}`);
    }
});
const saasUpload = multer({ storage: saasStorage });

router.route('/')
  .get(getSaaSSettings)
  .put(protect, authorize('superAdmin'), updateSaaSSettings);

router.put('/branding', protect, authorize('superAdmin'), saasUpload.single('logo'), updateSaaSBranding);

module.exports = router;