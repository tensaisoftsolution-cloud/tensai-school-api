const { GoogleGenerativeAI } = require("@google/generative-ai");
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AIReport = require('../models/AIReport');
const Notification = require('../models/Notification'); // 👈 Using Notification System

// 🧠 HELPER: Smart Switcher
const generateWithFallback = async (prompt) => {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const models = ["gemini-2.0-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-exp-1206"];
    let lastError = null;

    for (const modelName of models) {
        try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            return await result.response.text(); 
        } catch (error) {
            console.warn(`⚠️ ${modelName} Failed: ${error.message.split('[')[0]}`);
            lastError = error;
        }
    }
    throw lastError;
};

// @desc    Generate Preview
const getStudentReport = async (req, res) => {
    try {
        const { studentId, lang, behavior, strengths, weaknesses, recommendation, gender } = req.body;
        const teacherId = req.user._id;

        // 🛡️ STRICT VALIDATION: Prevent querying "null" and blocking all students!
        if (!studentId) {
            return res.status(400).json({ message: "Student ID is missing." });
        }

        // 🌟 1. WEEKLY LIMIT CHECK (PER STUDENT ONLY)
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        
        // Ensure we are only looking up THIS specific student
        const recentReport = await AIReport.findOne({
            $or: [ { student: studentId }, { studentId: studentId } ], // Covers both common schema names!
            createdAt: { $gte: oneWeekAgo }
        });

        if (recentReport) {
            // 429 Too Many Requests - Your frontend will catch this and show the warning!
            return res.status(429).json({ message: "A report for this student was already generated this week." });
        }

        const student = await User.findById(studentId).select('name studentClass parentName gender');
        if (!student) return res.status(404).json({ message: "Student not found" });

        const attendanceRecords = await Attendance.find({ student: studentId });
        const absences = attendanceRecords.filter(a => a.status === 'Absent').length;
        
        const pseudoRandom = studentId.charCodeAt(studentId.length - 1); 
        const mockAverage = ((pseudoRandom % 10) + 8).toFixed(1);

        if (!process.env.GEMINI_API_KEY) return res.status(500).json({ message: "No AI Key." });

        // 🌟 2. GENDER CONTEXT ENGINE
        const studentGender = gender || student.gender || 'unknown';
        let genderContext = "Neutral/Unknown";
        
        if (['female', 'f', 'أنثى', 'fille'].includes(studentGender.toLowerCase())) {
            genderContext = "Female (Strictly use she/her/hers in English, and feminine conjugations/adjectives in Arabic or French)";
        } else if (['male', 'm', 'ذكر', 'garçon'].includes(studentGender.toLowerCase())) {
            genderContext = "Male (Strictly use he/him/his in English, and masculine conjugations/adjectives in Arabic or French)";
        }

        // 🌟 3. UPDATED PROMPT WITH GENDER RULES
        const prompt = `
        Role: Teacher. Task: Write a report for parent of ${student.name}.
        Student Gender: ${genderContext}.
        Data: Avg ${mockAverage}/20, Absences ${absences}.
        Inputs: Behavior: ${behavior}, Strength: ${strengths}, Weakness: ${weaknesses}, Rec: ${recommendation}.
        Lang: ${lang}. Length: 4 sentences. Tone: Professional.
        CRITICAL RULE: Ensure all pronouns and grammar strictly match the Student Gender provided above.
        `;

        const finalReport = await generateWithFallback(prompt);

        res.json({
            studentInfo: student,
            stats: { attendance: `${absences} Absences`, average: `${mockAverage}/20` },
            aiReport: finalReport
        });

    } catch (error) {
        console.error("❌ AI ERROR:", error.message);
        res.status(500).json({ message: "AI Failed." });
    }
};

// 🌟 SAVE & NOTIFY PARENT (STRICT PARENT ONLY)
const saveAndSendReport = async (req, res) => {
    try {
        const { studentId, reportContent, stats } = req.body;
        const teacherId = req.user._id;
        const teacherName = req.user.name;

        // 1. Get Student & Populate Parent
        const student = await User.findById(studentId).populate('parentId');
        if (!student) return res.status(404).json({ message: "Student not found" });

        // 🛡️ STRICT LOGIC: Find Parent Email ONLY
        let targetEmail = null;
        
        if (student.parentId && student.parentId.email) {
            // Priority 1: Linked Parent Account
            targetEmail = student.parentId.email;
        } else if (student.parentEmail) {
            // Priority 2: Static Parent Email Field
            targetEmail = student.parentEmail;
        }

        // ❌ BLOCKER: If no parent email, DO NOT send to student. FAIL.
        if (!targetEmail) {
            return res.status(400).json({ message: "Failed: No Parent Email found for this student." });
        }

        // 2. Save Report DB (This triggers the 7-day limit for next time!)
        await AIReport.create({
            student: studentId,
            teacher: teacherId,
            content: reportContent,
            stats: stats || {},
            isSent: true
        });

        // 3. Create Notification (Pack data as JSON in message)
        const payload = JSON.stringify({
            text: reportContent,
            studentName: student.name,
            stats: stats || {}
        });

        await Notification.create({
            title: "Student Progress Report", 
            message: payload,
            type: "report",
            targetAudience: "specific",
            targetEmail: targetEmail, // 👈 Guaranteed to be Parent Email
            sender: teacherName,
            isReadBy: []
        });

        res.status(201).json({ success: true });

    } catch (error) {
        console.error("Save/Notify Error:", error);
        res.status(500).json({ message: "Failed to save and notify." });
    }
};

// 🌟 SEND APPOINTMENT (STRICT PARENT ONLY)
const sendAppointmentRequest = async (req, res) => {
    try {
        const { studentId, date, time, reason } = req.body;
        const teacherName = req.user.name;

        const student = await User.findById(studentId).populate('parentId');
        if (!student) return res.status(404).json({ message: "Student not found" });

        // 🛡️ STRICT LOGIC: Find Parent Email ONLY
        let targetEmail = null;
        
        if (student.parentId && student.parentId.email) {
            targetEmail = student.parentId.email;
        } else if (student.parentEmail) {
            targetEmail = student.parentEmail;
        }

        // ❌ BLOCKER: If no parent email, DO NOT send to student.
        if (!targetEmail) {
            return res.status(400).json({ message: "Failed: No Parent Email found for this student." });
        }

        // Pack Appointment Data
        const payload = JSON.stringify({
            date,
            time,
            reason,
            studentName: student.name
        });

        await Notification.create({
            title: "Meeting Request",
            message: payload,
            type: "appointment",
            targetAudience: "specific",
            targetEmail: targetEmail, // 👈 Guaranteed to be Parent Email
            sender: teacherName,
            isReadBy: []
        });

        res.status(200).json({ success: true });

    } catch (error) {
        res.status(500).json({ message: "Failed to send appointment." });
    }
};

module.exports = { getStudentReport, saveAndSendReport, sendAppointmentRequest };