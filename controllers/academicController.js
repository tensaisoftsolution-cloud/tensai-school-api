const Subject = require('../models/Subject');
const Mark = require('../models/Mark');
const ReportCard = require('../models/ReportCard');
const User = require('../models/User');

// --- 1. SUBJECTS ---
const createSubject = async (req, res) => {
  try {
    const { name, nameAr, classes, coefficient } = req.body;
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    
    const subject = await Subject.create({
      schoolId, name, nameAr, classes, coefficient
    });
    res.status(201).json(subject);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const getSubjects = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const filter = { schoolId };
    if (req.query.class) filter.classes = req.query.class;
    
    const subjects = await Subject.find(filter);
    res.json(subjects);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// --- 2. MARKS ---
const getClassMarks = async (req, res) => {
  try {
    const { classId, subjectId, trimester } = req.query; 
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    const students = await User.find({ schoolId, studentClass: classId, role: 'student' }).select('_id name');
    const studentIds = students.map(s => s._id);
    const marks = await Mark.find({
      schoolId, subjectId, trimester, studentId: { $in: studentIds }
    });

    res.json({ students, marks });
  } catch (error) { res.status(500).json({ message: error.message }); }
};

const updateMarks = async (req, res) => {
  try {
    const { studentId, subjectId, trimester, devoir1, devoir2, participation, exam, remark } = req.body;
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    let ccTotal = 0, ccCount = 0;
    if (devoir1) { ccTotal += Number(devoir1); ccCount++; }
    if (devoir2) { ccTotal += Number(devoir2); ccCount++; }
    if (participation) { ccTotal += Number(participation); ccCount++; }
    
    const ccAverage = ccCount > 0 ? ccTotal / ccCount : 0;
    const examRaw = exam ? Number(exam) : 0;
    const examNormalized = examRaw / 3; 
    
    let subjectAverage = exam ? ((ccAverage + (examNormalized * 2)) / 3) : ccAverage;
    const finalAverage = Number(subjectAverage.toFixed(2));

    let mark = await Mark.findOne({ studentId, subjectId, trimester });
    if (!mark) mark = new Mark({ schoolId, studentId, subjectId, trimester });
    
    mark.devoir1 = devoir1; mark.devoir2 = devoir2; mark.participation = participation;
    mark.exam = exam; mark.teacherRemark = remark; mark.average = finalAverage;
    
    await mark.save();
    res.json(mark);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// --- 3. REPORT CARDS ---
const generateReportCard = async (req, res) => {
  try {
    const { studentId, trimester, secretaryRemark } = req.body;
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    const marks = await Mark.find({ studentId, trimester }).populate('subjectId');
    if (!marks || marks.length === 0) return res.status(400).json({ message: "No marks found" });

    let totalPoints = 0, totalCoefficients = 0;
    marks.forEach(m => {
      const coeff = m.subjectId?.coefficient || 1;
      totalPoints += (m.average * coeff);
      totalCoefficients += coeff;
    });

    const generalAverage = totalCoefficients > 0 ? (totalPoints / totalCoefficients).toFixed(2) : 0;
    const avgNum = Number(generalAverage);

    let honor = "No Remark";
    if (avgNum >= 18) honor = "Excellence";
    else if (avgNum >= 15) honor = "Very Good";
    else if (avgNum >= 12) honor = "Good";
    else if (avgNum >= 10) honor = "Pass";
    else honor = "Warning";

    let report = await ReportCard.findOne({ studentId, trimester });
    if (!report) report = new ReportCard({ schoolId, studentId, trimester });

    report.totalPoints = totalPoints.toFixed(2);
    report.totalCoefficients = totalCoefficients;
    report.generalAverage = generalAverage;
    report.honorBoard = honor;
    report.secretaryRemark = secretaryRemark || honor;
    
    await report.save();
    res.json(report);
  } catch (error) { res.status(500).json({ message: error.message }); }
};

// 👇 THE SAFE EXPORT BLOCK
module.exports = {
  createSubject,
  getSubjects,
  getClassMarks,
  updateMarks,
  generateReportCard
};