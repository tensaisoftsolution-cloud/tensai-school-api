const User = require('../models/User');
const TeacherReportSettings = require('../models/TeacherReportSettings'); 

// @desc    Get Teacher Dashboard Stats
// @route   GET /api/teacher/dashboard
const getTeacherDashboard = async (req, res) => {
  try {
    const teacherId = req.user._id;
    const teacher = await User.findById(teacherId);

    if (!teacher) {
        return res.status(404).json({ message: 'Teacher profile not found' });
    }

    // 1. Get My Assignments
    const assignments = teacher.teachingAssignments || [];
    
    // 2. Extract Unique Classes (e.g. "4A", "5B")
    const myClasses = [...new Set(assignments.map(a => a.class))];

    // 🌟 3. REAL COUNT: Count students belonging to these classes
    const studentCount = await User.countDocuments({
        role: 'student',
        studentClass: { $in: myClasses }
    });

    res.json({
      name: teacher.name,
      totalClasses: myClasses.length,
      totalSubjects: assignments.length,
      totalStudents: studentCount, // 👈 Now sends the real number
      assignments: assignments,
      myClasses: myClasses
    });

  } catch (error) {
    console.error("Dashboard Error:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Get Teacher's Report Configuration (Tags)
// @route   GET /api/teacher/report-settings
const getReportSettings = async (req, res) => {
    try {
        let settings = await TeacherReportSettings.findOne({ teacher: req.user._id });
        
        // If no settings exist yet, create default ones
        if (!settings) {
            settings = await TeacherReportSettings.create({ teacher: req.user._id });
        }
        
        res.json(settings);
    } catch (error) {
        console.error("Error fetching settings:", error); 
        res.status(500).json({ message: "Error fetching settings" });
    }
};

// @desc    Update Report Configuration (Add/Remove Tags)
// @route   POST /api/teacher/report-settings
const updateReportSettings = async (req, res) => {
    try {
        const { behaviors, strengths, weaknesses, recommendations } = req.body;
        
        const settings = await TeacherReportSettings.findOneAndUpdate(
            { teacher: req.user._id },
            { 
                $set: { 
                    behaviors, 
                    strengths, 
                    weaknesses, 
                    recommendations 
                } 
            },
            { new: true, upsert: true }
        );
        
        res.json(settings);
    } catch (error) {
        console.error("Error updating settings:", error); 
        res.status(500).json({ message: "Error updating settings" });
    }
};

module.exports = { getTeacherDashboard, getReportSettings, updateReportSettings };