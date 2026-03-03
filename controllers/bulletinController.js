const User = require('../models/User');
const Mark = require('../models/Mark');
const SecretarySettings = require('../models/SecretarySettings');
const xlsx = require('xlsx'); 
const fs = require('fs');
const path = require('path');

// 🌟 HELPER: Core Calculation Logic (Reused by View & Excel)
const calculateClassBulletins = async (schoolId, classId, trimester) => {
    // 1. Fetch Students (🌟 Added 'matricule' to the select query)
    const students = await User.find({ 
      schoolId, 
      role: 'student', 
      studentClass: classId, 
      $or: [{ status: "Active" }, { status: { $exists: false } }, { status: null }]
    }).select('name nameAr birthDate matricule');

    if (students.length === 0) return [];

    // 2. Fetch Marks
    const allClassMarks = await Mark.find({ schoolId, classId });
    const relevantMarks = trimester === 'Annual' ? allClassMarks : allClassMarks.filter(m => m.trimester === trimester);
    
    // 3. Get Settings
    const settings = await SecretarySettings.findOne({ schoolId });
    
    // A. Curriculum Merge
    let classCurriculum = settings?.curriculum?.find(c => c.className === classId)?.subjects || [];
    if (classCurriculum.length === 0 && settings?.subjects?.length > 0) {
        classCurriculum = settings.subjects.map(s => ({ name: s, coeff: 1, hasTP: false }));
    }
    // Auto-add subjects from marks
    if (allClassMarks.length > 0) {
        const subjectsInMarks = [...new Set(allClassMarks.map(m => m.subjectId))];
        subjectsInMarks.forEach(subjName => {
            if (!classCurriculum.find(c => c.name === subjName)) {
                classCurriculum.push({ name: subjName, coeff: 1, hasTP: false });
            }
        });
    }

    // B. Decision Rules
    const decisionRules = trimester === 'Annual' ? (settings.annualDecisions || []) : (settings.trimesterDecisions || []);
    const getDecision = (avg) => {
        if (!decisionRules || decisionRules.length === 0) return { en: "-", ar: "-" };
        const rule = decisionRules.find(r => avg >= r.min && avg <= r.max);
        return rule ? { en: rule.decisionEn, ar: rule.decisionAr } : { en: "-", ar: "-" };
    };

    // 4. Calculation Loop
    let reportCards = students.map(student => {
      const studentMarks = relevantMarks.filter(m => m.studentId.toString() === student._id.toString());
      let subjectsData = [];
      let totalPoints = 0;
      let totalCoeffs = 0;

      classCurriculum.forEach(sub => {
         let avg = 0;
         let remark = "-"; 

         if (trimester === 'Annual') {
             const m1 = allClassMarks.find(m => m.studentId.toString() === student._id.toString() && m.subjectId === sub.name && m.trimester === '1');
             const m2 = allClassMarks.find(m => m.studentId.toString() === student._id.toString() && m.subjectId === sub.name && m.trimester === '2');
             const m3 = allClassMarks.find(m => m.studentId.toString() === student._id.toString() && m.subjectId === sub.name && m.trimester === '3');
             
             let sum = 0, count = 0;
             if(m1) { sum += m1.average; count++; }
             if(m2) { sum += m2.average; count++; }
             if(m3) { sum += m3.average; count++; }
             
             avg = count > 0 ? parseFloat((sum / 3).toFixed(2)) : 0;
         } else {
             const markRecord = studentMarks.find(m => m.subjectId === sub.name);
             avg = markRecord ? (markRecord.average || 0) : 0;
             if (markRecord && markRecord.remark) remark = markRecord.remark;
         }

         const weightedScore = avg * (sub.coeff || 1);
         totalPoints += weightedScore;
         totalCoeffs += (sub.coeff || 1);

         subjectsData.push({
             name: sub.name,
             coeff: sub.coeff || 1,
             average: avg,
             remark: remark 
         });
      });

      const generalAverage = totalCoeffs > 0 ? parseFloat((totalPoints / totalCoeffs).toFixed(2)) : 0;
      const finalDecision = getDecision(generalAverage);

      return {
        _id: student._id,
        name: student.name,
        nameAr: student.nameAr,
        matricule: student.matricule, // 🌟 ADDED FOR FOLDER SYNC
        subjects: subjectsData,
        generalAverage,
        decision: finalDecision.en,
        decisionAr: finalDecision.ar,
        totalPoints,
        totalCoeffs
      };
    });

    // 5. Ranking
    reportCards.sort((a, b) => b.generalAverage - a.generalAverage);
    return reportCards.map((card, index) => ({ ...card, rank: index + 1 }));
};

// @desc    Get Class Bulletins (JSON)
// @route   GET /api/bulletins
const getClassBulletins = async (req, res) => {
  const { classId, trimester } = req.query;
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    if (!classId || !trimester) return res.status(400).json({ message: "Missing parameters" });

    const reportCards = await calculateClassBulletins(schoolId, classId, trimester);
    
    if (reportCards.length === 0) return res.json({ debug: "No data found." });

    res.json(reportCards);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 🌟 Generate Single Student Excel (UPDATED FOLDER PATH)
// @route   POST /api/bulletins/generate-excel
const generateExcel = async (req, res) => {
    const { studentId, trimester } = req.body;
    try {
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

        // 1. Find Student to get Class
        const student = await User.findById(studentId);
        if (!student) return res.status(404).json({ message: "Student not found" });

        // 2. Run Calculations for Whole Class (to get Rank)
        const classResults = await calculateClassBulletins(schoolId, student.studentClass, trimester);
        
        // 3. Find Specific Student Data
        const studentData = classResults.find(r => r._id.toString() === studentId);
        if (!studentData) return res.status(404).json({ message: "Data not found" });

        // 4. Build Excel Data
        const headerInfo = [
            ["Ministry of National Education"],
            ["School Year: 2025/2026"],
            [],
            ["BULLETIN DE NOTES / كشف النقاط"],
            [],
            ["Student:", studentData.name, "Class:", student.studentClass],
            ["Trimester:", trimester, "Rank:", studentData.rank],
            []
        ];

        const tableHeader = [["Subject", "Average", "Coeff", "Points", "Remarks"]];
        const tableRows = studentData.subjects.map(s => [
            s.name, 
            s.average, 
            s.coeff, 
            (s.average * s.coeff).toFixed(2), 
            s.remark
        ]);

        const footer = [
            [],
            ["Total Points:", studentData.totalPoints.toFixed(2)],
            ["General Average:", studentData.generalAverage],
            ["Decision:", studentData.decision + " / " + studentData.decisionAr]
        ];

        const finalData = [...headerInfo, ...tableHeader, ...tableRows, ...footer];

        // 5. Create Sheet
        const wb = xlsx.utils.book_new();
        const ws = xlsx.utils.aoa_to_sheet(finalData);
        ws['!cols'] = [{ wch: 20 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 30 }];
        xlsx.utils.book_append_sheet(wb, ws, "Bulletin");

        // 🌟 6. SAVE TO FOLDER (UPDATED MATRICULE PATH) 🌟
        const safeName = student.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
        const realMatricule = student.matricule || 'ID';
        const folderName = `${safeName}_${realMatricule}_(student)`;
        const targetDir = path.join(__dirname, '../uploads', folderName);

        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }

        const academicYear = "2025-2026";
        const timeLabel = trimester === 'Annual' ? 'Annual' : `Trimester_${trimester}`;
        const fileName = `Bulletin_${safeName}_${timeLabel}_${academicYear}.xlsx`;

        const filePath = path.join(targetDir, fileName);

        xlsx.writeFile(wb, filePath);

        res.json({ message: "Excel Generated", filePath: `uploads/${folderName}/${fileName}` });

    } catch (error) {
        console.error("Excel Gen Error:", error);
        res.status(500).json({ message: "Generation Failed" });
    }
};

// 🌟 NEW: SAVE PDF TO FOLDER 
// @route   POST /api/bulletins/save-pdf
const savePdf = async (req, res) => {
    const { studentId, trimester, pdfData } = req.body;
    try {
        const student = await User.findById(studentId);
        if (!student) return res.status(404).json({ message: "Student not found" });

        const safeName = student.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
        const realMatricule = student.matricule || 'ID';
        const folderName = `${safeName}_${realMatricule}_(student)`;
        const targetDir = path.join(__dirname, '../uploads', folderName);
        
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }

        const academicYear = "2025-2026";
        const timeLabel = trimester === 'Annual' ? 'Annual' : `Trimester_${trimester}`;
        const fileName = `Bulletin_${safeName}_${timeLabel}_${academicYear}.pdf`;
        const filePath = path.join(targetDir, fileName);

        // Remove the Base64 Header (data:application/pdf;base64,...)
        const base64Data = pdfData.split(',')[1];
        fs.writeFileSync(filePath, base64Data, 'base64');

        res.json({ message: "PDF Saved successfully", filePath: `uploads/${folderName}/${fileName}` });
    } catch (error) {
        console.error("PDF Save Error:", error);
        res.status(500).json({ message: "Save Failed" });
    }
};

module.exports = { getClassBulletins, generateExcel, savePdf };