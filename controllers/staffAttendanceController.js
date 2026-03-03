const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit'); // 🌟 ENTERPRISE PDF ENGINE
const User = require('../models/User');
const StaffAttendance = require('../models/StaffAttendance');
const { createLog } = require('./logController');

// 🧠 HELPER: Calculate Academic Year from Date
const getAcademicYear = (dateStr) => {
    const date = new Date(dateStr);
    const year = date.getFullYear();
    const month = date.getMonth() + 1; // 1 to 12
    if (month >= 8) return `${year}-${year + 1}`; // Aug to Dec is start of new year
    return `${year - 1}-${year}`; // Jan to Jul is end of previous year
};

// @desc    Get Attendance for a specific date
// @route   GET /api/staff-attendance?date=YYYY-MM-DD
const getDailyAttendance = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const targetDate = req.query.date || new Date().toISOString().split('T')[0];

        // 1. Get all staff (Teachers, Workers, Guards, etc.)
        const staffList = await User.find({ 
            schoolId: schoolId,
            role: { $in: ['teacher', 'secretary', 'accountant', 'stock_manager', 'guard', 'driver', 'worker'] },
            isActive: true
        }).select('name nameAr role'); // Included nameAr for Native Arabic Support

        // 2. Get existing attendance records for this date
        const records = await StaffAttendance.find({ schoolId, date: targetDate });

        // 3. Merge them
        const attendanceData = staffList.map(staff => {
            const existingRecord = records.find(r => r.staffId.toString() === staff._id.toString());
            return {
                staffId: staff._id,
                name: staff.name,
                nameAr: staff.nameAr,
                role: staff.role,
                status: existingRecord ? existingRecord.status : 'Present', // Default to Present
                note: existingRecord ? existingRecord.note : '',
                isLocked: existingRecord ? existingRecord.isLocked : false // 🌟 READ LOCK STATE FROM DB
            };
        });

        res.json(attendanceData);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// @desc    Save Daily Attendance & Generate PDF Archive
// @route   POST /api/staff-attendance
const saveDailyAttendance = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const schoolIdStr = schoolId.toString(); 
        
        // 🌟 ADDED `generatePdf` FLAG (Defaults to true for global saves)
        const { date, attendanceList, generatePdf = true } = req.body; 

        // 1. Loop through and upsert (update if exists, insert if new)
        for (let record of attendanceList) {
            await StaffAttendance.findOneAndUpdate(
                { schoolId, staffId: record.staffId, date },
                {
                    staffName: record.name,
                    role: record.role,
                    status: record.status,
                    note: record.note,
                    isLocked: true, // 🌟 ALWAYS LOCK SAVED RECORDS
                    recordedBy: req.user._id
                },
                { upsert: true, new: true }
            );
        }

        // 🌟 EARLY EXIT: If this was just an individual row save, stop here! No PDF needed yet.
        if (generatePdf === false) {
            return res.json({ message: 'Individual row saved and locked successfully' });
        }

        await createLog(schoolId, req.user.name, 'Secretary', 'Staff Attendance', `Recorded attendance for ${date}`);

        // =========================================================================
        // 🌟 PHYSICAL PDF GENERATOR (WITH ANTI-GASPIAGE LOGIC)
        // =========================================================================
        try {
            const academicYear = getAcademicYear(date);
            const safeYear = academicYear.replace(/[^0-9-]/g, '');

            const targetDir = path.join(__dirname, '../uploads', schoolIdStr, 'Staff_Attendance', safeYear);
            if (!fs.existsSync(targetDir)) {
                fs.mkdirSync(targetDir, { recursive: true });
            }

            // 🌟 THE GASPIAGE FIX: Hunt down and destroy ANY old PDF for this exact date!
            // Because staff attendance is daily, we delete any PDF that starts with today's date
            if (fs.existsSync(targetDir)) {
                const existingFiles = fs.readdirSync(targetDir);
                existingFiles.forEach(file => {
                    if (file.startsWith(`Staff_Attendance_${date}_`) && file.endsWith('.pdf')) {
                        try {
                            fs.unlinkSync(path.join(targetDir, file));
                        } catch (unlinkErr) {
                            console.error("Warning: Could not delete old staff attendance PDF:", unlinkErr);
                        }
                    }
                });
            }

            // Format filename: Staff_Attendance_Date_Hour.pdf 
            const now = new Date();
            const safeTime = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
            const targetFilename = `Staff_Attendance_${date}_${safeTime}.pdf`; 
            const targetPath = path.join(targetDir, targetFilename);

            // 🌟 CREATE THE PDF DOCUMENT
            const doc = new PDFDocument({ margin: 40, size: 'A4' });
            doc.pipe(fs.createWriteStream(targetPath));

            // Header
            doc.fontSize(20).font('Helvetica-Bold').text(`Tensai School ERP`, { align: 'center' });
            doc.fontSize(16).text(`Staff Daily Attendance Report`, { align: 'center' });
            doc.moveDown();

            // Meta Info
            doc.fontSize(12).font('Helvetica');
            doc.text(`Date: ${date}`);
            doc.text(`Recorded By: ${req.user.name}`);
            doc.text(`Total Staff: ${attendanceList.length}`);
            doc.moveDown();

            // 🌟 MANUAL Y-AXIS TRACKER FOR PERFECT SPACING
            let yPos = doc.y;

            const drawTableHeader = (y) => {
                doc.moveTo(40, y).lineTo(555, y).stroke();
                y += 10;
                
                doc.font('Helvetica-Bold').fillColor('black');
                doc.text('N°', 45, y);
                doc.text('Employee Name', 80, y);
                doc.text('Role', 250, y);
                doc.text('Status', 350, y);
                doc.text('Note', 450, y);
                
                y += 15;
                doc.moveTo(40, y).lineTo(555, y).stroke();
                return y + 15; // Return the new Y position for the first row
            };

            yPos = drawTableHeader(yPos);

            // Table Rows
            doc.font('Helvetica');
            attendanceList.forEach((rec, index) => {
                const name = rec.name || 'Unknown';
                const role = (rec.role || '').toUpperCase();
                const status = rec.status || 'Present';
                const note = (rec.note || '').substring(0, 20); // Prevent overflow

                doc.fillColor('black').text(`${index + 1}`, 45, yPos);
                doc.text(`${name}`, 80, yPos);
                doc.fillColor('gray').text(`${role}`, 250, yPos);
                
                // Color code the status
                if (status.includes('Absent')) doc.fillColor('red');
                else if (status.includes('Late')) doc.fillColor('orange');
                else doc.fillColor('green');
                
                doc.text(`${status}`, 350, yPos);
                doc.fillColor('gray').text(`${note}`, 450, yPos);

                // 🌟 EXPLICITLY STEP DOWN 25 PIXELS PER ROW
                yPos += 25; 

                // Add new page if we run out of space
                if (yPos > 750) {
                    doc.addPage();
                    yPos = 50; // Reset Y position for new page
                    yPos = drawTableHeader(yPos); // Redraw the header on the new page!
                }
            });

            // Draw Final Footer Line
            doc.fillColor('black');
            doc.moveTo(40, yPos).lineTo(555, yPos).stroke();
            yPos += 15;
            
            // Footer Timestamp
            doc.fontSize(10).fillColor('gray').text(`Archived on ${now.toLocaleString()}`, 40, yPos, { align: 'center' });

            // Finalize PDF
            doc.end();

        } catch (fileErr) {
            console.error("Warning: Could not write Staff Attendance PDF to disk:", fileErr);
        }

        res.json({ message: 'Attendance saved successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

// 🌟 GET ARCHIVE LINK 
const getArchiveLink = async (req, res) => {
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const schoolIdStr = schoolId.toString(); 

        const targetDate = req.query.date || new Date().toISOString().split('T')[0];
        const academicYear = getAcademicYear(targetDate);
        const safeYear = academicYear.replace(/[^0-9-]/g, '');
        
        const webPath = `uploads/${schoolIdStr}/Staff_Attendance/${safeYear}/`;
        
        res.json({ url: webPath });
    } catch (error) {
        res.status(500).json({ message: "Error generating link" });
    }
};

module.exports = { getDailyAttendance, saveDailyAttendance, getArchiveLink };