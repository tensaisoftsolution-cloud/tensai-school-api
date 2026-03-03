const Mark = require('../models/Mark');
const User = require('../models/User');
const { createLog } = require('./logController');


// 🌟 NEW FUNCTION: Get Teacher's Class+Subject List
const getTeacherAssignments = async (req, res) => {
  try {
    const teacherId = req.user._id;
    
    // Fetch the specific field 'teachingAssignments' that works in your Dashboard
    const teacher = await User.findById(teacherId).select("teachingAssignments name").lean();

    if (!teacher) {
      return res.status(404).json({ message: "Teacher not found" });
    }

    // Use the field that works in TeacherController.js
    const rawAssignments = teacher.teachingAssignments || [];

    // Map Database format -> Frontend format
    const cleanAssignments = rawAssignments.map(a => ({
        className: a.class,  // Database calls it 'class'
        subject: a.subject   // Database calls it 'subject'
    })).filter(a => a.className && a.subject);

    console.log("DEBUG: Gradebook Assignments Loaded:", cleanAssignments);

    res.json(cleanAssignments);

  } catch (error) {
    console.error("Gradebook Data Error:", error);
    res.status(500).json({ message: "Server Error fetching assignments" });
  }
};

// @desc    Get Marks Grid (Students + Their Marks)
// @route   GET /api/marks/grid
const getMarksGrid = async (req, res) => {
  try {
    const { classId, subjectId, trimester } = req.query;
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    if (!classId || !subjectId || !trimester) {
      return res.status(400).json({ message: "Missing parameters" });
    }

    // 🌟 FIX: Allow "Active" OR "Missing Status" (for old data)
    const students = await User.find({ 
      schoolId, 
      role: 'student', 
      studentClass: classId,
      $or: [
        { status: "Active" }, 
        { status: { $exists: false } }, 
        { status: null }
      ]
    }).select('name nameAr _id');

    // 2. Get Existing Marks
    const marks = await Mark.find({
      schoolId,
      classId,
      subjectId,
      trimester
    });

    res.json({ students, marks });

  } catch (error) {
    console.error("Error in getMarksGrid:", error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Save/Update a Mark
// @route   POST /api/marks
const saveMark = async (req, res) => {
  try {
    const { 
      studentId, classId, subjectId, trimester, 
      evaluation, devoir1, devoir2, tp, exam, remark, average 
    } = req.body;

    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    const existingMark = await Mark.findOne({ studentId, subjectId, trimester });
    if (existingMark && existingMark.isLocked) {
        return res.status(403).json({ message: "Marks are locked and cannot be edited." });
    }

    const mark = await Mark.findOneAndUpdate(
      { studentId, subjectId, trimester },
      {
        schoolId, studentId, classId, subjectId, trimester,
        evaluation, devoir1, devoir2, tp, exam, remark, average,
        status: "DRAFT"
      },
      { new: true, upsert: true }
    );

    res.json(mark);

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Lock all marks for a specific Class + Subject + Trimester
// @route   PUT /api/marks/lock
const lockClassMarks = async (req, res) => {
  try {
    const { classId, subjectId, trimester } = req.body;
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    if (!classId || !subjectId || !trimester) {
      return res.status(400).json({ message: "Missing parameters" });
    }

    await Mark.updateMany(
      { schoolId, classId, subjectId, trimester },
      { $set: { status: 'APPROVED', isLocked: true } }
    );

    // 🌟 LOG THE ACTION
    const actorRole = req.user.role === 'director' ? 'Director' : 'Secretary';
    await createLog(
      schoolId, 
      req.user.name, 
      actorRole, 
      'Lock Marks', 
      `Locked marks for ${classId} - ${subjectId} (Trim ${trimester})`
    );

    res.json({ message: "Class marks validated and locked successfully." });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};



module.exports = { getMarksGrid, saveMark, lockClassMarks, getTeacherAssignments };