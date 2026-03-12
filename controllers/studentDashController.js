const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Notification = require('../models/Notification');
let Homework, Schedule, TransportManifest;
try { Homework = require('../models/Homework'); } catch (e) {}
try { Schedule = require('../models/Schedule'); } catch (e) {}
// 🌟 Added the Manifest model for the Scanner
try { TransportManifest = require('../models/TransportManifest'); } catch (e) {} 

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

        let todayClasses = [];
        if (Schedule && student.studentClass) {
            const dayIndex = algDate.getDay(); 
            
            const daysEn = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
            const daysFr = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
            const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

            const safeClassName = student.studentClass.trim();
            const regexClass = new RegExp(`^${safeClassName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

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
            schedule: todayClasses,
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

// =================================================================================
// 🌟 NEW: THE BUS QR SCANNING ENGINE
// =================================================================================
const studentScanBusQR = async (req, res) => {
    try {
        // 🚨 ADD THESE TWO LINES AT THE VERY TOP!
        console.log("🛑 API HIT! Someone just scanned the QR Code!");
        console.log("📦 Data received:", req.body);

        const { manifestId } = req.body;
        const studentId = req.user._id;
        
        // ... rest of the code ...

        // 1. Find the Bus Trip (Manifest)
        const manifest = await TransportManifest.findById(manifestId);
        if (!manifest) return res.status(404).json({ message: "Bus trip not active or not found." });

        // 2. Look for the student in the driver's passenger list
        // Note: Depending on your DB schema, it might be 'students' or 'passengers'
        const passengerArray = manifest.students || manifest.passengers;
        if (!passengerArray) return res.status(400).json({ message: "Invalid manifest data." });

        const passengerIndex = passengerArray.findIndex(p => p.studentId.toString() === studentId.toString());

        if (passengerIndex === -1) {
            return res.status(400).json({ message: "You are not assigned to this bus trip!" });
        }

        // 3. Mark the student as Boarded!
        passengerArray[passengerIndex].isBoarded = true;
        await manifest.save();

        // 4. Get the Student's data to notify the Parent
        const student = await User.findById(studentId);

        if (student && student.parentEmail) {
            // 🌟 SEND NOTIFICATION TO PARENT
            await Notification.create({
                title: "Bus Boarding Alert 🚌",
                message: `${student.name} has successfully boarded the bus (${manifest.routeName || 'School Bus'}).`,
                targetAudience: "specific",
                targetEmail: student.parentEmail,
                schoolId: student.schoolId,
                type: "alert" // This makes it pulse red in the Parent Dashboard!
            });
        }

        // 5. 🌟 TRIGGER THE DRIVER'S DASHBOARD INSTANTLY
        const io = req.app.get('io'); 
        
        if (io) {
            console.log(`📢 SERVER SHOUTING: student_boarded_${student.schoolId}`); // <--- BACKEND X-RAY
            io.emit(`student_boarded_${student.schoolId}`, {
                manifestId: String(manifestId), // Force String
                studentId: String(studentId) // Force String
            });
        } else {
            console.log("❌ MASSIVE ERROR: req.app.get('io') is undefined! The server cannot speak!");
        }

      res.status(200).json({ message: "Boarded successfully!", manifestId });

    } catch (error) {
        console.error("QR Scan Error:", error);
        
        // 🌟 X-RAY VISION: We send the EXACT code crash directly to the phone screen!
        res.status(500).json({ 
            message: `Backend Crash: ${error.message}` 
        });
    }
};

// Don't forget to export the new function!
module.exports = { 
    getStudentDashboard, 
    getMyHomework, 
    submitHomework, 
    removeSubmission, 
    studentScanBusQR 
};