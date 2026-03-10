const express = require('express');
const router = express.Router();
const { 
    getStudents, createStudent, updateStudent, deleteStudent, 
    importStudents, exportStudents, getStudentById,
    publicApply, getPublicSettings, notifyPayment, notifyMissingDocuments, getPublicSchools, checkParent 
} = require('../controllers/studentController');

const { protect, directorOnly, authorize } = require('../middleware/authMiddleware');

// Security: Rate Limiter
const rateLimit = require('express-rate-limit');
const applyLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, 
    max: 5, 
    message: { message: "Too many requests, please try again later." },
    standardHeaders: true, 
    legacyHeaders: false,
});

// 👇 This now uses the SMART middleware we just fixed
const upload = require('../middleware/uploadMiddleware');

// =================================================
// 🔓 PUBLIC ROUTES
// =================================================

router.post('/:id/notify', protect, authorize('director', 'accountant'), notifyPayment);
router.get('/public/settings', getPublicSettings);
router.post('/public/apply', applyLimiter, upload.any(), publicApply);
router.post('/notify', protect, notifyMissingDocuments);
router.get('/public/schools', getPublicSchools);
router.post('/check-parent', protect, checkParent);
// =================================================
// 🔒 PROTECTED ROUTES
// =================================================
router.use(protect); 

router.route('/')
    .get(getStudents)
    .post(upload.any(), createStudent);

// 🌟 IMPORT ROUTE: This uses 'upload.single('file')'
// Our new middleware detects the field name 'file' and allows .xlsx!
router.post('/import', upload.single('file'), importStudents);

router.get('/export', exportStudents);

router.post('/check-parent', protect, async (req, res) => {
    try {
        const parent = await User.findOne({ email: req.body.email, role: 'parent' });
        if (parent) {
            res.json({ found: true, name: parent.name, phone: parent.phone });
        } else {
            res.json({ found: false });
        }
    } catch (e) { res.status(500).json({ found: false }); }
});

router.route('/:id')
    .get(getStudentById)
    .put(upload.any(), updateStudent)
    .delete(directorOnly, deleteStudent);

module.exports = router;