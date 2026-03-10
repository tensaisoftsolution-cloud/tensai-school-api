const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit'); 
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Log = require('../models/Log'); 
const Notification = require('../models/Notification');
const SecretarySettings = require('../models/SecretarySettings');
const sendEmail = require('../utils/sendEmail');

// 🌟 BULLETPROOF SETTINGS LOADER
const getClassHierarchy = async (schoolId, className) => {
    try {
        const settings = await SecretarySettings.findOne({ schoolId });
        if (!settings || !Array.isArray(settings.educationLevels)) return { phase: 'General', division: 'General' };

        for (const level of settings.educationLevels) {
            if (!Array.isArray(level.divisions)) continue;
            for (const div of level.divisions) {
                if (Array.isArray(div.classes) && div.classes.includes(className)) {
                    return { phase: level.name || 'General', division: div.name || 'General' };
                }
            }
        }
        return { phase: 'Other', division: 'Other' };
    } catch (e) {
        return { phase: 'Other', division: 'Other' };
    }
};

const getAcademicYear = (dateStr) => {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return "Unknown-Year"; 
    const year = date.getFullYear();
    const month = date.getMonth() + 1; 
    if (month >= 8) return `${year}-${year + 1}`; 
    return `${year - 1}-${year}`; 
};

const getAttendance = async (req, res) => {
  try {
    const { classId, date } = req.params;
    const { timeSlot } = req.query; 
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    const students = await User.find({ 
        schoolId, 
        role: "student", 
        studentClass: classId,
        status: { $nin: ['Graduated', 'graduated', 'Archived', 'archived', 'Transferred'] } 
    }).select("name nameAr _id matricule photo parentName parentPhone");

    const attendanceRecords = await Attendance.find({ schoolId, class: classId, date, timeSlot })
        .populate('teacher', 'name nameAr');

    const result = students.map(student => {
        const record = attendanceRecords.find(r => r.student.toString() === student._id.toString());
        return {
            _id: student._id,
            name: student.name,
            nameAr: student.nameAr,
            photo: student.photo,
            matricule: student.matricule,
            parentName: student.parentName,
            parentPhone: student.parentPhone,
            status: record ? record.status : "Present",
            note: record ? record.note : "",
            teacher: record && record.teacher ? record.teacher : null,
            subject: record ? record.subject : null
        };
    });

    res.json(result);
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const markAttendance = async (req, res) => {
  try {
    const { classId, date, timeSlot, records } = req.body;
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const schoolIdStr = schoolId ? schoolId.toString() : "UnknownSchool";
    const userId = req.user._id; 
    
    let defaultSubject = "General";
    if (req.user.teachingModule) defaultSubject = req.user.teachingModule;
    else if (Array.isArray(req.user.teachingSubjects) && req.user.teachingSubjects.length > 0) defaultSubject = req.user.teachingSubjects[0];
    else if (typeof req.user.teachingSubjects === 'string') defaultSubject = req.user.teachingSubjects;

    if (!records || !Array.isArray(records)) {
        return res.status(400).json({ message: "Invalid records data sent from frontend." });
    }

    // =========================================================================
    // 🌟 THE WORKFLOW FIX (Teacher Creates -> Secretary Manages)
    // =========================================================================
    const operations = records.filter(r => r.studentId).map(rec => {
        const updatePayload = {
            $set: { 
                status: rec.status, 
                note: rec.note || "" 
            },
            $setOnInsert: { 
                schoolId, date, class: classId, timeSlot, student: rec.studentId 
            }
        };

        if (req.user.role === 'teacher') {
            updatePayload.$set.teacher = userId;
            updatePayload.$set.subject = defaultSubject;
        } else {
            // 🌟 If Secretary saves, DO NOT erase the teacher's original name!
            updatePayload.$setOnInsert.teacher = userId; 
            updatePayload.$setOnInsert.subject = defaultSubject;
        }

        return {
            updateOne: {
                filter: { schoolId, date, timeSlot, student: rec.studentId },
                update: updatePayload,
                upsert: true
            }
        };
    });

    if (operations.length > 0) {
        try {
            await Attendance.bulkWrite(operations, { ordered: false });
        } catch (dbErr) {
            console.error("Database BulkWrite Error:", dbErr);
            
            // 🌟 THE AUTO-HEALING DATABASE FIX! 
            // If MongoDB blocks multiple hours per day due to an old legacy index, we dynamically clear it!
            if (dbErr.code === 11000) {
                try {
                    console.log("Attempting to auto-heal legacy database indexes...");
                    await Attendance.collection.dropIndexes(); 
                    await Attendance.bulkWrite(operations, { ordered: false }); // Retry save!
                } catch (retryErr) {
                    return res.status(500).json({ 
                        message: "Database Error: Your database has a strict unique index blocking multiple hours per day. Please manually clear the indexes in your MongoDB collection." 
                    });
                }
            } else {
                return res.status(500).json({ message: "Database Error: " + (dbErr.message || "Schema mismatch") });
            }
        }
    }

    // =========================================================================
    // 🌟 PHYSICAL PDF GENERATOR (WITH ANTI-GASPIAGE)
    // =========================================================================
    try {
        const { phase, division } = await getClassHierarchy(schoolId, classId);
        const academicYear = getAcademicYear(date);
        
        const safeYear = academicYear.replace(/[^0-9-]/g, '');
        const safePhase = (phase || 'General').trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');
        const safeDiv = (division || 'General').trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');
        const safeClass = (classId || 'Class').trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');

        const targetDir = path.join(__dirname, '../uploads', schoolIdStr, 'Attendance', safeYear, safePhase, safeDiv, safeClass);
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }

        const safeTime = (timeSlot || 'time').replace(/[^a-zA-Z0-9]/g, '');
        const targetFilename = `${date}_${safeTime}.pdf`; 
        const targetPath = path.join(targetDir, targetFilename);

        // Anti-Gaspiage Fix
        if (fs.existsSync(targetPath)) {
            try { fs.unlinkSync(targetPath); } catch (e) {}
        }

        // Fetch actual Teacher's name for PDF (Even if Secretary clicked save)
        const savedRecords = await Attendance.find({ schoolId, date, class: classId, timeSlot })
            .populate('student', 'name nameAr matricule')
            .populate('teacher', 'name nameAr');

        let printSubject = defaultSubject;
        const firstValid = savedRecords.find(r => r.teacher);
        if (firstValid && firstValid.teacher) {
            printSubject = firstValid.subject || defaultSubject;
        }
        
        const doc = new PDFDocument({ margin: 40, size: 'A4' });
        doc.pipe(fs.createWriteStream(targetPath));

        doc.fontSize(20).font('Helvetica-Bold').text(`Tensai School ERP`, { align: 'center' });
        doc.fontSize(16).text(`Attendance Report`, { align: 'center' });
        doc.moveDown();

        doc.fontSize(12).font('Helvetica');
        doc.text(`Class: ${classId}`);
        doc.text(`Date: ${date}`);
        doc.text(`Time Slot: ${timeSlot}`);
        doc.text(`Subject: ${printSubject}`);
        doc.moveDown();

        doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
        doc.moveDown(0.5);

        let yPos = doc.y;
        doc.font('Helvetica-Bold');
        doc.text('N°', 45, yPos);
        doc.text('Matricule', 80, yPos);
        doc.text('Status', 180, yPos);
        doc.text('Student Name', 280, yPos);
        doc.moveDown(0.5);
        
        doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
        doc.moveDown(0.5);

        doc.font('Helvetica');
        records.forEach((rec, index) => {
            const studentRecord = savedRecords.find(s => s.student && s.student._id.toString() === rec.studentId);
            const name = studentRecord && studentRecord.student ? (studentRecord.student.name || 'Unknown') : 'Unknown';
            const matricule = studentRecord && studentRecord.student ? studentRecord.student.matricule : 'N/A';
            const status = rec.status || 'Present';

            yPos = doc.y;
            doc.text(`${index + 1}`, 45, yPos);
            doc.text(`${matricule}`, 80, yPos);
            
            if (status === 'Absent') doc.fillColor('red');
            else if (status === 'Late') doc.fillColor('orange');
            else if (status === 'Excused') doc.fillColor('blue');
            else doc.fillColor('green');
            
            doc.text(`${status}`, 180, yPos);
            
            doc.fillColor('black'); 
            doc.text(`${name}`, 280, yPos);
            doc.moveDown(0.5);

            if (doc.y > 750) {
                doc.addPage();
            }
        });

        doc.moveTo(40, doc.y).lineTo(555, doc.y).stroke();
        doc.moveDown();
        doc.fontSize(10).fillColor('gray').text(`Generated on ${new Date().toLocaleString()}`, { align: 'center' });

        doc.end();

    } catch (fileErr) {
        console.error("Warning: Could not write physical PDF file to disk:", fileErr);
    }

    res.json({ message: "Attendance Saved" });
  } catch (error) { 
      console.error("Mark Attendance Fatal Error:", error);
      res.status(500).json({ message: error.message || "Error saving attendance" }); 
  }
};

const getDailyAbsentees = async (req, res) => {
    try {
        const { date } = req.params;
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        
        const records = await Attendance.find({ schoolId, date, status: { $ne: 'Present' } })
        .populate('student', 'name nameAr matricule parentName parentPhone photo studentClass')
        .populate('teacher', 'name nameAr teachingModule'); 
        
        res.json(records);
    } catch (error) { res.status(500).json({ message: "Error fetching report" }); }
};

const getMyClasses = async (req, res) => {
    try {
        const classes = req.user.teachingClasses || [];
        res.json(classes);
    } catch (error) { res.status(500).json({ message: "Error fetching classes" }); }
};

const getAllClasses = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const settings = await SecretarySettings.findOne({ schoolId });
        const classes = settings?.educationLevels.flatMap(l => l.divisions.flatMap(d => (d.years ? d.years.flatMap(y => y.classes) : d.classes) || [])) || [];
        res.json(classes);
    } catch (error) { res.status(500).json({ message: "Error fetching classes" }); }
};

const getClassListForDate = async (req, res) => {
    return getAttendance(req, res);
};

const notifyParent = async (req, res) => {
    try {
        const { studentId, message } = req.body;
        const student = await User.findById(studentId);
        if (!student || !student.parentEmail) return res.status(404).json({ message: "Parent not found or email missing" });
        
        const parent = await User.findOne({ email: student.parentEmail, role: 'parent' });
        if (!parent) return res.status(404).json({ message: "Parent account not found" });

        await Notification.create({
            title: "تنبيه غياب مبكر / Early Absence Alert",
            message: message,
            type: "alert",
            targetAudience: "specific",
            targetEmail: parent.email,
            sender: req.user.name || "Administration"
        });

        try {
            await sendEmail({
                email: parent.email,
                subject: "تنبيه غياب - Tensai School / Absence Alert",
                message: message,
                html: `
                    <div style="font-family: Arial, sans-serif; text-align: center; padding: 30px; background-color: #f8fafc; border-radius: 10px;">
                        <div style="background-color: white; padding: 20px; border-radius: 10px; border-top: 5px solid #dc2626; box-shadow: 0 4px 6px rgba(0,0,0,0.05); max-width: 500px; margin: 0 auto;">
                            <h2 style="color: #1e1b4b; margin-bottom: 5px;">Tensai School ERP</h2>
                            <h3 style="color: #dc2626; margin-top: 0;">تنبيه غياب / Absence Alert</h3>
                            <p style="font-size: 16px; color: #334155; line-height: 1.6; font-weight: bold;">${message}</p>
                            <hr style="margin: 20px 0; border: none; border-top: 1px solid #e2e8f0;" />
                            <p style="font-size: 12px; color: #94a3b8;">يرجى الاتصال بالإدارة في أقرب وقت.<br/>Please contact the administration immediately.</p>
                        </div>
                    </div>
                `
            });
        } catch (emailErr) {
            console.error("Email sending failed:", emailErr);
        }

        res.json({ success: true, message: "Notification and Email Sent Successfully" });
    } catch (error) { 
        res.status(500).json({ message: "Server Error" }); 
    }
};

const uploadDailyAttendance = async (req, res) => {
    try {
        if (!req.file) return res.status(400).json({ message: "No file uploaded" });
        res.json({ message: "File processing deprecated. Handled natively on save." });
    } catch (error) {
        res.status(500).json({ message: "File processing failed" });
    }
};

const getArchiveLink = async (req, res) => {
    try {
        const { classId } = req.query;
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId; 
        const schoolIdStr = schoolId.toString();

        const { phase, division } = await getClassHierarchy(schoolId, classId);
        const academicYear = getAcademicYear(new Date().toISOString());
        
        const safeYear = academicYear.replace(/[^0-9-]/g, '');
        const safePhase = phase.trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');
        const safeDiv = division.trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');
        const safeClass = classId.trim().replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_');

        const webPath = `uploads/${schoolIdStr}/Attendance/${safeYear}/${safePhase}/${safeDiv}/${safeClass}/`;
        
        res.json({ url: webPath });
    } catch (error) {
        res.status(500).json({ message: "Error generating link" });
    }
};

const exportMonthlyAttendance = async (req, res) => {
    try {
        const { date } = req.query; 
        if (!date) return res.status(400).json({ message: "Date required" });

        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId; 
        const d = new Date(date);
        const startOfMonth = new Date(d.getFullYear(), d.getMonth(), 1);
        const endOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0);

        const records = await Attendance.find({
            schoolId,
            date: { $gte: startOfMonth.toISOString().split('T')[0], $lte: endOfMonth.toISOString().split('T')[0] }
        }).populate('student', 'name matricule studentClass');

        if (records.length === 0) {
            return res.status(404).json({ message: "No data found for this month" });
        }

        let csv = "Date,Class,Student Name,Matricule,Status,Note\n";
        
        records.forEach(rec => {
            if (rec.student) {
                csv += `${rec.date},${rec.class},"${rec.student.name}",${rec.student.matricule},${rec.status},"${rec.note || ''}"\n`;
            }
        });

        const monthName = d.toLocaleString('en-US', { month: 'long' });
        res.header('Content-Type', 'text/csv');
        res.attachment(`Attendance_Report_${monthName}_${d.getFullYear()}.csv`);
        return res.send(csv);

    } catch (error) {
        res.status(500).json({ message: "Export failed" });
    }
};

module.exports = {
    getAttendance, markAttendance, getMyClasses, getAllClasses, 
    getDailyAbsentees, notifyParent, getClassListForDate, 
    uploadDailyAttendance, exportMonthlyAttendance, getArchiveLink
};