const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Notification = require('../models/Notification');
let Homework, Schedule;
try { Homework = require('../models/Homework'); } catch (e) {}
try { Schedule = require('../models/Schedule'); } catch (e) {}

// @desc    Get Student Dashboard Stats
const getStudentDashboard = async (req, res) => {
    try {
        const studentId = req.user._id;
        const student = await User.findById(studentId);
        if (!student) return res.status(404).json({ message: 'Not found' });

        // Force Algeria Timezone for accurate day calculation
        const algDateStr = new Date().toLocaleString("en-US", {timeZone: "Africa/Algiers"});
        const algDate = new Date(algDateStr);
        
        const totalDays = await Attendance.countDocuments({ student: studentId });
        const presentDays = await Attendance.countDocuments({ student: studentId, status: 'Present' });
        const attendancePercentage = totalDays === 0 ? 100 : Math.round((presentDays / totalDays) * 100);

        let pendingHomeworkCount = 0;
        if (Homework) {
            const startOfToday = new Date(algDate);
            startOfToday.setHours(0, 0, 0, 0);
            
            pendingHomeworkCount = await Homework.countDocuments({ 
                targetClass: student.studentClass, 
                status: 'Approved',
                dueDate: { $gte: startOfToday }
            });
        }

        // 🌟 THE FIX: Querying individual documents using 'dayOfWeek' based on your model!
        let todayClasses = [];
        if (Schedule && student.studentClass) {
            const dayIndex = algDate.getDay(); 
            
            const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const daysFr = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
            const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

            // Escape special characters in class name just to be safe
            const safeClassName = student.studentClass.trim();
            const regexClass = new RegExp(`^${safeClassName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

            // Grab every individual schedule document for this class that falls on today's dayOfWeek
            todayClasses = await Schedule.find({ 
                class: regexClass,
                $or: [
                    { dayOfWeek: new RegExp(`^${daysEn[dayIndex]}$`, 'i') },
                    { dayOfWeek: new RegExp(`^${daysFr[dayIndex]}$`, 'i') },
                    { dayOfWeek: new RegExp(`^${daysAr[dayIndex]}$`, 'i') }
                ]
            });
        }

        const notifications = await Notification.find({
            $or: [ { targetAudience: "all" }, { targetEmail: student.email } ]
        }).sort({ createdAt: -1 }).limit(3);

        res.json({
            name: student.name,
            className: student.studentClass,
            matricule: student.matricule || "N/A",
            photo: student.photo,
            attendancePercentage: attendancePercentage,
            pendingHomeworkCount: pendingHomeworkCount,
            schedule: todayClasses, // This now sends the array of all class documents for today!
            notifications: notifications
        });

    } catch (error) {
        console.error("Dash Error:", error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Get Student Homework List
const getMyHomework = async (req, res) => {
    try {
        const student = await User.findById(req.user._id);
        if (!student || !Homework) return res.json([]);

        const homeworkList = await Homework.find({ 
            targetClass: student.studentClass,
            status: 'Approved' 
        }).sort({ createdAt: -1 }); 

        const formattedHomework = homeworkList.map(hw => {
            const hwObject = hw.toObject();
            const mySub = hwObject.submissions?.find(sub => sub.studentId.toString() === student._id.toString());
            if (mySub) {
                hwObject.mySubmission = mySub; 
            }
            delete hwObject.submissions; 
            return hwObject;
        });

        res.json(formattedHomework);
    } catch (error) {
        console.error("Homework Error:", error);
        res.status(500).json({ message: "Failed to fetch homework" });
    }
};

// Submit Homework File
const submitHomework = async (req, res) => {
    try {
        const homeworkId = req.params.id;
        const studentId = req.user._id;

        if (!req.file) return res.status(400).json({ message: "No file uploaded" });

        const homework = await Homework.findById(homeworkId);
        if(!homework) return res.status(404).json({ message: "Homework not found" });

        const newSubmission = {
            studentId,
            fileName: req.file.originalname,
            filePath: req.file.path,
            submittedAt: new Date()
        };

        const existingIndex = homework.submissions.findIndex(sub => sub.studentId.toString() === studentId.toString());
        if (existingIndex >= 0) {
            homework.submissions[existingIndex] = newSubmission; 
        } else {
            homework.submissions.push(newSubmission); 
        }

        await homework.save();
        res.status(200).json({ message: "Submitted successfully", submission: newSubmission });
    } catch (error) {
        console.error("Submit Error:", error);
        res.status(500).json({ message: "Server error during upload" });
    }
};

// Remove Homework Submission
const removeSubmission = async (req, res) => {
    try {
        const homeworkId = req.params.id;
        const studentId = req.user._id;

        const homework = await Homework.findById(homeworkId);
        if(!homework) return res.status(404).json({ message: "Homework not found" });

        homework.submissions = homework.submissions.filter(sub => sub.studentId.toString() !== studentId.toString());
        
        await homework.save();
        res.status(200).json({ message: "Submission removed" });
    } catch (error) {
        console.error("Remove Error:", error);
        res.status(500).json({ message: "Server error during removal" });
    }
};

module.exports = { getStudentDashboard, getMyHomework, submitHomework, removeSubmission };