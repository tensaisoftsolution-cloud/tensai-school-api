const User = require("../models/User");
const Message = require("../models/Message");
const Notification = require("../models/Notification");
const Attendance = require("../models/Attendance");
const Mark = require("../models/Mark"); 
const SecretarySettings = require("../models/SecretarySettings"); 
const AIReport = require("../models/AIReport"); // 🌟 IMPORTED TO TRACK THE 30-DAY LIMIT
const { GoogleGenerativeAI } = require("@google/generative-ai");

// @desc    Get Parent Dashboard Stats
const getParentDashboard = async (req, res) => {
  try {
    const parentId = req.user._id;
    const parentEmail = req.user.email;
    const schoolId = req.user.schoolId;

    // 🌟 FIXED: Now only fetches Active children!
    const children = await User.find({ 
        role: 'student', 
        schoolId: schoolId,
        parentEmail: parentEmail,
        $or: [{ status: "Active" }, { status: null }] 
    }).select("-password"); 

    const childrenWithStats = await Promise.all(children.map(async (child) => {
        const totalRecords = await Attendance.countDocuments({ student: child._id });
        const absences = await Attendance.countDocuments({ student: child._id, status: 'Absent' });
        
        const attendancePercentage = totalRecords === 0 ? 100 : Math.round(((totalRecords - absences) / totalRecords) * 100);

        return { ...child.toObject(), attendancePercentage };
    }));

    const unreadCount = await Message.countDocuments({ recipient: parentId, isRead: false });

    let totalDue = 0;
    children.forEach(child => {
        const payment = child.paymentDetails || {};
        totalDue += (payment.totalAmount || 0) - (payment.amountPaid || 0);
    });
	
    const notifications = await Notification.find({
        $or: [{ targetAudience: "all" }, { targetAudience: "specific", targetEmail: parentEmail }]
    }).sort({ createdAt: -1 }).limit(5);

    res.json({
        parentName: req.user.name,
        children: childrenWithStats,
        unreadCount,
        totalDue: Math.max(0, totalDue),
		notifications
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error" });
  }
};

const calculateStudentAverage = (studentMarks, curriculum) => {
    let totalPoints = 0;
    let totalCoeffs = 0;

    curriculum.forEach(sub => {
        const mark = studentMarks.find(m => m.subjectId === sub.name);
        const avg = mark ? (mark.average || 0) : 0;
        const coeff = sub.coeff || 1;
        
        totalPoints += avg * coeff;
        totalCoeffs += coeff;
    });

    return totalCoeffs > 0 ? (totalPoints / totalCoeffs) : 0;
};

// @desc    Get Student Bulletin + RANKS
const getChildBulletin = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { trimester } = req.query; 
    
    const student = await User.findById(studentId);
    
    if (!student || student.parentEmail !== req.user.email || student.schoolId.toString() !== req.user.schoolId.toString()) {
        return res.status(403).json({ message: "Unauthorized" });
    }

    const schoolId = student.schoolId;
    const classId = student.studentClass;

    const settings = await SecretarySettings.findOne({ schoolId });
    
    let curriculum = settings?.curriculum?.find(c => c.className === classId)?.subjects || [];
    
    let myMarks = [];

    if (trimester === 'annual') {
        const allMarks = await Mark.find({ schoolId, studentId: student._id });
        const subjectMap = {};
        
        allMarks.forEach(m => {
            if (!subjectMap[m.subjectId]) subjectMap[m.subjectId] = { sum: 0, count: 0, examSum: 0, evalSum: 0 };
            subjectMap[m.subjectId].sum += (m.average || 0);
            subjectMap[m.subjectId].examSum += (m.exam || 0);
            subjectMap[m.subjectId].evalSum += (m.evaluation || 0);
            subjectMap[m.subjectId].count += 1;
        });

        myMarks = Object.keys(subjectMap).map(sub => ({
            subjectId: sub,
            average: Number((subjectMap[sub].sum / subjectMap[sub].count).toFixed(2)),
            exam: Number((subjectMap[sub].examSum / subjectMap[sub].count).toFixed(2)),
            evaluation: Number((subjectMap[sub].evalSum / subjectMap[sub].count).toFixed(2)),
            remark: "Annual / سنوي"
        }));
    } else {
        myMarks = await Mark.find({ schoolId, studentId: student._id, trimester });
    }

    if (curriculum.length === 0) {
        const subjectsInMarks = [...new Set(myMarks.map(m => m.subjectId))];
        curriculum = subjectsInMarks.map(s => ({ name: s, coeff: 1 }));
    }

    const mySubjectsData = curriculum.map(sub => {
        const record = myMarks.find(m => m.subjectId === sub.name);
        return {
            subject: sub.name,
            coeff: sub.coeff || 1,
            average: record ? (record.average || 0) : 0,
            exam: record?.exam || 0,
            evaluation: record?.evaluation || 0,
            devoir1: record?.devoir1 || null, 
            devoir2: record?.devoir2 || null, 
            tp: record?.tp || null,           
            remark: record?.remark || "-"
        };
    });

    const myGeneralAverage = calculateStudentAverage(myMarks, curriculum);

    let peerClassNames = [classId]; 
    let hierarchyTitle = "Phase";   

    if (settings && settings.educationLevels) {
        for (const phase of settings.educationLevels) {
            const divisionFound = phase.divisions.find(d => d.classes.includes(classId));
            
            if (divisionFound) {
                if (phase.divisions.length > 0) {
                    peerClassNames = divisionFound.classes; 
                    hierarchyTitle = `Division (${divisionFound.name})`;
                } else {
                    peerClassNames = phase.divisions.flatMap(d => d.classes);
                    hierarchyTitle = `Phase (${phase.name})`;
                }
                break; 
            }
        }
    }

    const peerStudents = await User.find({ 
        schoolId, 
        role: 'student', 
        studentClass: { $in: peerClassNames },
        $or: [{ status: "Active" }, { status: null }] 
    }).select('_id studentClass name');

    let allPeerMarks = [];

    if (trimester === 'annual') {
        const rawPeerMarks = await Mark.find({
            schoolId,
            studentId: { $in: peerStudents.map(p => p._id) }
        }).select('studentId subjectId average');
        
        const peerMap = {};
        rawPeerMarks.forEach(m => {
            const sid = m.studentId.toString();
            if (!peerMap[sid]) peerMap[sid] = {};
            if (!peerMap[sid][m.subjectId]) peerMap[sid][m.subjectId] = { sum: 0, count: 0 };
            peerMap[sid][m.subjectId].sum += (m.average || 0);
            peerMap[sid][m.subjectId].count += 1;
        });
        
        Object.keys(peerMap).forEach(sid => {
            Object.keys(peerMap[sid]).forEach(sub => {
                allPeerMarks.push({
                    studentId: sid,
                    subjectId: sub,
                    average: peerMap[sid][sub].sum / peerMap[sid][sub].count
                });
            });
        });
    } else {
        allPeerMarks = await Mark.find({
            schoolId,
            trimester,
            studentId: { $in: peerStudents.map(p => p._id) }
        }).select('studentId subjectId average');
    }

    const leaderboard = peerStudents.map(peer => {
        const pMarks = allPeerMarks.filter(m => m.studentId.toString() === peer._id.toString());
        const peerCurriculum = settings?.curriculum?.find(c => c.className === peer.studentClass)?.subjects || curriculum;
        
        return {
            id: peer._id.toString(),
            classId: peer.studentClass,
            average: calculateStudentAverage(pMarks, peerCurriculum)
        };
    });

    leaderboard.sort((a, b) => b.average - a.average);

    const myIndexInHierarchy = leaderboard.findIndex(p => p.id === student._id.toString());
    const rankInHierarchy = myIndexInHierarchy + 1; 

    const classLeaderboard = leaderboard.filter(p => p.classId === classId);
    const myIndexInClass = classLeaderboard.findIndex(p => p.id === student._id.toString());
    const rankInClass = myIndexInClass + 1;

    res.json({
        student: { name: student.name, class: student.studentClass },
        trimester,
        subjects: mySubjectsData,
        generalAverage: myGeneralAverage.toFixed(2),
        totalCoeffs: 0, 
        ranks: {
            rankInClass,
            totalInClass: classLeaderboard.length,
            rankInHierarchy,
            totalInHierarchy: leaderboard.length,
            hierarchyTitle: hierarchyTitle 
        }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error fetching bulletin" });
  }
};


// =======================================================
// 🧠 HELPER: Smart Switcher
// =======================================================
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

// =======================================================
// 🌟 THE AI REPORT GENERATOR ENGINE 
// =======================================================
const generateAIReport = async (req, res) => {
    try {
        const { studentId } = req.params;
        const { trimester, lang } = req.query;

        if (!process.env.GEMINI_API_KEY) {
            return res.status(500).json({ 
                report: lang === 'ar' 
                    ? "⚠️ النظام غير متصل بالذكاء الاصطناعي حالياً. يرجى من الإدارة إضافة مفتاح GEMINI_API_KEY." 
                    : "⚠️ AI Integration is not configured. The administration needs to add the GEMINI_API_KEY." 
            });
        }

        const student = await User.findById(studentId);
        
        if (!student || student.parentEmail !== req.user.email || student.schoolId.toString() !== req.user.schoolId.toString()) {
            return res.status(403).json({ message: "Unauthorized" });
        }

        // 🌟🌟 1. THE 30-DAY LIMIT CHECK (PARENT ONLY) 🌟🌟
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        // Check if THIS SPECIFIC PARENT already generated a report for THIS CHILD
        const recentReport = await AIReport.findOne({
            $or: [ { student: studentId }, { studentId: studentId } ],
            teacher: req.user._id, // 🌟 FIX: We look for the Parent's ID masquerading as the 'teacher'
            createdAt: { $gte: thirtyDaysAgo }
        });

        if (recentReport) {
            return res.status(429).json({ 
                message: lang === 'ar' 
                    ? "⚠️ لقد قمت بتوليد تقرير ذكي لهذا الطالب خلال آخر 30 يوماً. يرجى الانتظار حتى الشهر القادم." 
                    : lang === 'fr' 
                    ? "⚠️ Vous avez déjà généré un rapport IA pour cet élève au cours des 30 derniers jours. Veuillez patienter jusqu'au mois prochain."
                    : "⚠️ You have already generated an AI report for this child in the last 30 days. Please wait until next month." 
            });
        }

        // 2. GATHER DATA
        let myMarks = [];
        let termLabel = trimester === 'annual' ? 'Annual (Full Academic Year)' : `Trimester ${trimester}`;
        
        if (trimester === 'annual') {
            const allMarks = await Mark.find({ schoolId: student.schoolId, studentId: student._id });
            const subjectMap = {};
            allMarks.forEach(m => {
                if (!subjectMap[m.subjectId]) subjectMap[m.subjectId] = { sum: 0, count: 0 };
                subjectMap[m.subjectId].sum += (m.average || 0);
                subjectMap[m.subjectId].count += 1;
            });
            myMarks = Object.keys(subjectMap).map(sub => ({
                subjectId: sub,
                average: Number((subjectMap[sub].sum / subjectMap[sub].count).toFixed(2)),
            }));
        } else {
            myMarks = await Mark.find({ schoolId: student.schoolId, studentId: student._id, trimester });
        }

        const absencesCount = await Attendance.countDocuments({ student: student._id, status: 'Absent' });

        const settings = await SecretarySettings.findOne({ schoolId: student.schoolId });
        let curriculum = settings?.curriculum?.find(c => c.className === student.studentClass)?.subjects || [];
        if (curriculum.length === 0) {
            const subjectsInMarks = [...new Set(myMarks.map(m => m.subjectId))];
            curriculum = subjectsInMarks.map(s => ({ name: s, coeff: 1 }));
        }

        const myGeneralAverage = calculateStudentAverage(myMarks, curriculum);

        // 🌟 3. CONSTRUCT THE AI PROMPT
        const prompt = `
        You are a highly professional, empathetic educational counselor and psychologist at a prestigious school. 
        Write a detailed, beautifully formatted academic analysis report for a parent regarding their child's performance.

        Student Data:
        - Name: ${student.name}
        - Class Level: ${student.studentClass}
        - Period Evaluated: ${termLabel}
        - General Average: ${myGeneralAverage.toFixed(2)} out of 20
        - Total Days Absent: ${absencesCount}

        Subject Breakdown (Out of 20):
        ${myMarks.map(m => `- ${m.subjectId || m.subject}: ${m.average}`).join('\n')}

        Instructions:
        1. Language: MUST write the ENTIRE report fluently in ${lang === 'ar' ? 'Arabic' : lang === 'fr' ? 'French' : 'English'}.
        2. Tone: Warm, encouraging, professional, and deeply psychological. Address the parent directly (e.g., "Dear Parent of ${student.name}").
        3. Structure: 
           - Introduction (greeting & general overview).
           - Strengths (Highlight the highest marks and praise the student's effort).
           - Areas for Growth (Gently address the lower marks without sounding harsh, frame them as opportunities).
           - Discipline/Attendance (Mention the ${absencesCount} absences. If 0, praise their commitment. If high, gently advise on consistency).
           - Actionable Advice (Give the parent 2-3 psychological or practical tips on how to support the child at home based on these exact grades).
        4. Formatting: Use Markdown (bold text, bullet points, emojis) to make it visually stunning and easy to read. 
        5. STRICT RULE - NO PLACEHOLDERS: DO NOT use any brackets like [Your Name] or [School Name] or [Contact Info]. You MUST sign off exactly as "The Academic Direction Team".
        `;

        // 4. CALL GEMINI USING THE FALLBACK SWITCHER
        const responseText = await generateWithFallback(prompt);

        // 🌟 5. FIX: SAVE TO DB TO ENFORCE THE 30-DAY LIMIT NEXT TIME!
        try {
            await AIReport.create({
                student: student._id,
                teacher: req.user._id, // 🌟 FIX: Satisfy Schema by using Parent ID!
                content: responseText,
                stats: { average: myGeneralAverage.toFixed(2), period: termLabel },
                isSent: false 
            });
        } catch (dbErr) {
            console.error("Could not save AI Report to DB:", dbErr);
        }

        res.json({ report: responseText });

    } catch (error) {
        console.error("AI Report Error:", error);
        res.status(500).json({ report: "An error occurred while generating the AI report. Please try again later." });
    }
};
// @desc    Update child's pickup location
// @route   PUT /api/parents/child-location/:childId
const updateChildLocation = async (req, res) => {
    try {
        const { lat, lng, address } = req.body;
        
        const child = await User.findOneAndUpdate(
            { _id: req.params.childId, parentId: req.user._id }, // Security guard
            { 
                $set: { 
                    "pickupLocation.lat": lat, 
                    "pickupLocation.lng": lng,
                    "pickupLocation.address": address || "Pinned from Map",
                    "pickupLocation.isConfirmed": true // 🌟 Instantly verifies the location!
                } 
            },
            { new: true }
        );
        
        res.json({ message: "Location confirmed and saved!", pickupLocation: child.pickupLocation });
    } catch (error) {
        res.status(500).json({ message: "Server Error" });
    }
};

module.exports = { getParentDashboard, getChildBulletin, generateAIReport, updateChildLocation };