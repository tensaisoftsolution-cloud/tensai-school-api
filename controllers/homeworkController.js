const Homework = require('../models/Homework');
const { createLog } = require('./logController');

// 1. Create Homework (Teacher)
const createHomework = async (req, res) => {
  const { targetClass, subject, title, titleAr, instructions, instructionsAr, dueDate } = req.body;
  const attachmentPaths = req.files ? req.files.map(file => file.path) : [];

  try {
    const schoolId = req.user.schoolId || req.user._id;

    const homework = await Homework.create({
      schoolId, teacherId: req.user._id, teacherName: req.user.name, targetClass, subject,
      title, titleAr: titleAr || title, instructions, instructionsAr: instructionsAr || instructions,
      attachments: attachmentPaths, dueDate, status: 'Pending'
    });

    await createLog(schoolId, req.user.name, 'Teacher', 'Create Homework', `Submitted for ${targetClass}`);
    res.status(201).json(homework);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// 2. Get Teacher's Own Homework
const getTeacherHomework = async (req, res) => {
  try {
    const homework = await Homework.find({ teacherId: req.user._id }).sort({ createdAt: -1 });
    res.json(homework);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// 3. Get ALL Homework (For Admin)
const getAllHomework = async (req, res) => {
  try {
    const schoolId = req.user.schoolId || req.user._id;
    const homework = await Homework.find({ schoolId }).sort({ createdAt: -1 });
    res.json(homework);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// 4. Update Status (Approve/Reject)
const updateHomeworkStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const homework = await Homework.findById(req.params.id);

    if (!homework) return res.status(404).json({ message: 'Not found' });

    homework.status = status;
    await homework.save();
    res.json(homework);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// 🌟 5. NEW: Get PENDING Homework (For Secretary Dashboard)
const getPendingHomework = async (req, res) => {
  try {
    const schoolId = req.user.schoolId || req.user._id;
    const homework = await Homework.find({ schoolId, status: 'Pending' }).sort({ createdAt: -1 });
    res.json(homework);
  } catch (error) { res.status(500).json({ message: 'Server Error' }); }
};

// EXPORT ALL 5 FUNCTIONS
module.exports = { 
  createHomework, getTeacherHomework, getAllHomework, updateHomeworkStatus, getPendingHomework 
};