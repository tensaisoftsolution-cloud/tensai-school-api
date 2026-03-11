const User = require('../models/User');
const Notification = require('../models/Notification'); 
const { createLog } = require('./logController');
const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose'); 
const { archiveStudentFolder } = require('../utils/archiveSystem');
const sendEmail = require('../utils/sendEmail');
const PDFDocument = require('pdfkit');
const SaaSSettings = require('../models/SaaSSettings');
const SchoolSettings = require('../models/Settings');

// 🌟 RENDER-SAFE SETTINGS LOADER
let SettingsModel;
try {
    // 1. Try to load the Secretary Settings (where the Classes/Years live)
    SettingsModel = require('../models/SecretarySettings');
} catch (error) {
    console.log("⚠️ Notice: Falling back to main Settings model...");
    // 2. If it fails (due to case-sensitivity or missing file), fallback safely to Director Settings
    SettingsModel = require('../models/Settings');
}

const cleanDate = (input) => {
    if (!input) return "";
    if (typeof input === 'number') {
        const date = new Date(Math.round((input - 25569) * 86400 * 1000));
        return date.toISOString().split('T')[0];
    }
    const dateStr = String(input).trim();
    const dateObj = new Date(dateStr);
    if (!isNaN(dateObj.getTime())) {
        return dateObj.toISOString().split('T')[0];
    }
    return dateStr;
};

const getValue = (row, ...candidates) => {
    const keys = Object.keys(row);
    for (const candidate of candidates) {
        let match = keys.find(k => k.trim().toLowerCase() === candidate.trim().toLowerCase());
        if (!match) {
            match = keys.find(k => k.trim().toLowerCase().includes(candidate.trim().toLowerCase()));
        }
        if (match) return row[match];
    }
    return "";
};

// 🌟 THE UPGRADED STUDENT EMAIL (DUAL BRANDED)
const generateStudentWelcomeEmail = (name, email, password, finalSchoolName, schoolLogoUrl, saasName, saasLogoUrl) => {
    return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 650px; margin: 0 auto; background-color: #f8fafc; padding: 40px 20px; border-radius: 12px;">
        <div style="background-color: #ffffff; padding: 40px; border-radius: 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border-top: 6px solid #4f46e5;">
            
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 25px; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px;">
                <tr>
                    <td align="left" valign="middle" width="50%" style="padding-right: 15px;">
                        ${saasLogoUrl ? `<img src="${saasLogoUrl}" alt="SaaS Logo" style="max-height: 35px; margin-bottom: 5px; display: block;" />` : ''}
                        <h1 style="color: #64748b; margin: 0; font-size: 13px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px;">${saasName || 'Tensai ERP'}</h1>
                    </td>
                    <td align="right" valign="middle" width="50%" style="padding-left: 15px; border-left: 2px solid #f1f5f9;">
                        ${schoolLogoUrl ? `<img src="${schoolLogoUrl}" alt="School Logo" style="max-height: 45px; margin-bottom: 5px; display: block; margin-left: auto;" />` : ''}
                        <h2 style="color: #1e1b4b; margin: 0; font-size: 16px; font-weight: bold; text-align: right;">${finalSchoolName}</h2>
                    </td>
                </tr>
            </table>

            <h2 style="color: #1e1b4b; margin-top: 0; font-size: 22px; text-align: center;">Welcome to ${finalSchoolName}</h2>
            <p style="color: #475569; font-size: 15px; line-height: 1.6;">Dear <strong>${name}</strong>,</p>
            <p style="color: #475569; font-size: 15px; line-height: 1.6;">Your student account has been successfully registered. Below are your official login credentials:</p>
            
            <div style="background-color: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0; border: 1px solid #e2e8f0; text-align: center;">
                <p style="margin: 0 0 10px 0; color: #334155; font-size: 16px;"><strong>Email (ID):</strong> <span style="color: #2563eb;">${email}</span></p>
                <p style="margin: 0; color: #334155; font-size: 16px;"><strong>Password:</strong> <span style="font-family: monospace; background: #e2e8f0; padding: 6px 12px; border-radius: 6px; font-weight: bold; letter-spacing: 1px;">${password}</span></p>
            </div>
            
            <div style="text-align: center; margin-top: 30px;">
                <a href="https://type-tensai-school-api-staging.onrender.com" style="display: inline-block; background-color: #4f46e5; color: #ffffff; text-decoration: none; font-weight: bold; padding: 14px 30px; border-radius: 8px; font-size: 15px; box-shadow: 0 4px 6px rgba(79, 70, 229, 0.2);">Access Portal Now</a>
            </div>
        </div>
    </div>
    `;
};

// 🌟 THE UPGRADED PARENT EMAIL (DUAL BRANDED + BILLING)
const generateParentWelcomeEmail = (name, email, password, finalSchoolName, billDetails, studentName, schoolLogoUrl, saasName, saasLogoUrl) => {
    const extraFeesHtml = (billDetails.extraFees || []).map(fee => `
        <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">${fee.name}</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; color: #475569;">${fee.fee} DA</td>
        </tr>
    `).join('');

    const balance = billDetails.totalAmount - billDetails.amountPaid;
    const balanceColor = balance > 0 ? '#dc2626' : '#16a34a';

    return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 650px; margin: 0 auto; background-color: #f8fafc; padding: 40px 20px; border-radius: 12px;">
        <div style="background-color: #ffffff; padding: 40px; border-radius: 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border-top: 6px solid #f59e0b;">
            
            <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom: 25px; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px;">
                <tr>
                    <td align="left" valign="middle" width="50%" style="padding-right: 15px;">
                        ${saasLogoUrl ? `<img src="${saasLogoUrl}" alt="SaaS Logo" style="max-height: 35px; margin-bottom: 5px; display: block;" />` : ''}
                        <h1 style="color: #64748b; margin: 0; font-size: 13px; font-weight: 900; text-transform: uppercase; letter-spacing: 1px;">${saasName || 'Tensai ERP'}</h1>
                    </td>
                    <td align="right" valign="middle" width="50%" style="padding-left: 15px; border-left: 2px solid #f1f5f9;">
                        ${schoolLogoUrl ? `<img src="${schoolLogoUrl}" alt="School Logo" style="max-height: 45px; margin-bottom: 5px; display: block; margin-left: auto;" />` : ''}
                        <h2 style="color: #1e1b4b; margin: 0; font-size: 16px; font-weight: bold; text-align: right;">${finalSchoolName}</h2>
                    </td>
                </tr>
            </table>

            <h2 style="color: #1e1b4b; margin-top: 0; font-size: 22px; text-align: center;">Welcome to ${finalSchoolName}</h2>
            <p style="color: #475569; font-size: 15px; line-height: 1.6;">Dear <strong>${name}</strong>,</p>
            <p style="color: #475569; font-size: 15px; line-height: 1.6;">Your Parent account has been registered for <strong>${studentName}</strong>. Below are your login credentials:</p>
            
            <div style="background-color: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0; border: 1px solid #e2e8f0; text-align: center;">
                <p style="margin: 0 0 10px 0; color: #334155; font-size: 16px;"><strong>Email (ID):</strong> <span style="color: #2563eb;">${email}</span></p>
                <p style="margin: 0; color: #334155; font-size: 16px;"><strong>Password:</strong> <span style="font-family: monospace; background: #e2e8f0; padding: 6px 12px; border-radius: 6px; font-weight: bold; letter-spacing: 1px;">${password}</span></p>
            </div>

            <div style="margin-top: 30px; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                <div style="background-color: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e2e8f0;">
                    <h3 style="margin: 0; color: #334155; font-size: 15px;">Initial Registration Bill</h3>
                </div>
                <div style="padding: 20px;">
                    <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                        <tr>
                            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">Base Fee</td>
                            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; color: #475569;">${billDetails.baseFee} DA</td>
                        </tr>
                        ${extraFeesHtml}
                        <tr>
                            <td style="padding: 15px 0 8px 0; font-weight: bold; color: #1e293b; font-size: 15px;">Total Amount</td>
                            <td style="padding: 15px 0 8px 0; font-weight: bold; color: #1e293b; text-align: right; font-size: 15px;">${billDetails.totalAmount} DA</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #16a34a;">Amount Paid</td>
                            <td style="padding: 8px 0; font-weight: bold; color: #16a34a; text-align: right;">${billDetails.amountPaid} DA</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; font-weight: 900; color: ${balanceColor}; font-size: 15px;">Balance Due</td>
                            <td style="padding: 8px 0; font-weight: 900; color: ${balanceColor}; text-align: right; font-size: 15px;">${balance} DA</td>
                        </tr>
                    </table>
                </div>
            </div>
            
            <div style="text-align: center; margin-top: 30px;">
                <a href="https://type-tensai-school-api-staging.onrender.com" style="display: inline-block; background-color: #f59e0b; color: #ffffff; text-decoration: none; font-weight: bold; padding: 14px 30px; border-radius: 8px; font-size: 15px; box-shadow: 0 4px 6px rgba(245, 158, 11, 0.2);">Access Parent Portal</a>
            </div>
        </div>
    </div>
    `;
};

// 🌟 THE UPGRADED PAYMENT REMINDER EMAIL (SCHOOL BRANDED ONLY + BILL)
const generatePaymentReminderEmail = (parentName, studentName, schoolName, schoolLogoUrl, billDetails) => {
    const extraFeesHtml = (billDetails.extraFees || []).map(fee => `
        <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">${fee.name}</td>
            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; color: #475569;">${fee.fee} DA</td>
        </tr>
    `).join('');

    const balance = billDetails.totalAmount - billDetails.amountPaid;

    return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 650px; margin: 0 auto; background-color: #f8fafc; padding: 40px 20px; border-radius: 12px;">
        <div style="background-color: #ffffff; padding: 40px; border-radius: 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border-top: 6px solid #ea580c;">

            <div style="text-align: center; margin-bottom: 25px; border-bottom: 2px solid #f1f5f9; padding-bottom: 20px;">
                ${schoolLogoUrl ? `<img src="${schoolLogoUrl}" alt="School Logo" style="max-height: 60px; margin-bottom: 10px; display: inline-block;" />` : ''}
                <h2 style="color: #1e1b4b; margin: 0; font-size: 20px; font-weight: bold;">${schoolName}</h2>
            </div>

            <h3 style="color: #ea580c; margin-top: 0; font-size: 22px; text-align: center;">تذكير بدفع الرسوم / Payment Reminder</h3>
            <p style="color: #475569; font-size: 15px; line-height: 1.6;">Dear <strong>${parentName}</strong>,</p>
            <p style="color: #475569; font-size: 15px; line-height: 1.6;">Please be informed that the fees for <strong>${studentName}</strong> are pending. Below is the detailed breakdown of the bill:</p>

            <div style="margin-top: 30px; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                <div style="background-color: #f8fafc; padding: 15px 20px; border-bottom: 1px solid #e2e8f0;">
                    <h3 style="margin: 0; color: #334155; font-size: 15px;">Invoice Details / تفاصيل الفاتورة</h3>
                </div>
                <div style="padding: 20px;">
                    <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                        <tr>
                            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; color: #64748b;">Base Fee</td>
                            <td style="padding: 8px 0; border-bottom: 1px solid #f1f5f9; text-align: right; color: #475569;">${billDetails.baseFee || 0} DA</td>
                        </tr>
                        ${extraFeesHtml}
                        <tr>
                            <td style="padding: 15px 0 8px 0; font-weight: bold; color: #1e293b; font-size: 15px;">Total Amount</td>
                            <td style="padding: 15px 0 8px 0; font-weight: bold; color: #1e293b; text-align: right; font-size: 15px;">${billDetails.totalAmount || 0} DA</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: #16a34a;">Amount Paid</td>
                            <td style="padding: 8px 0; font-weight: bold; color: #16a34a; text-align: right;">${billDetails.amountPaid || 0} DA</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px 0; font-weight: 900; color: #dc2626; font-size: 16px;">Balance Due / المبلغ المتبقي</td>
                            <td style="padding: 8px 0; font-weight: 900; color: #dc2626; text-align: right; font-size: 16px;">${balance} DA</td>
                        </tr>
                    </table>
                </div>
            </div>

            <p style="font-size: 14px; color: #475569; text-align: center; margin-top: 25px;">
                يرجى التقرب من الإدارة لتسوية الوضعية في أقرب وقت.<br/>
                Please visit the administration to settle the balance.
            </p>

            <div style="text-align: center; margin-top: 30px; border-top: 1px solid #e5e7eb; padding-top: 20px;">
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">نشكركم على تفهمكم.<br/>Thank you for your cooperation.</p>
            </div>
        </div>
    </div>
    `;
};

const fixStudentFolderAndPaths = (studentName, identifier, role, files, existingDirName = null) => {
    let correctDirName;
    if (existingDirName) {
        correctDirName = existingDirName;
    } else {
        const safeName = studentName.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
        correctDirName = `${safeName}_${identifier}_(${role})`;
    }
    
    const correctDirPath = path.join(__dirname, '../uploads', correctDirName);
    const paths = {};

    if (!fs.existsSync(correctDirPath)) {
        fs.mkdirSync(correctDirPath, { recursive: true });
    }

    let fileArray = [];
    if (Array.isArray(files)) {
        fileArray = files;
    } else if (files && typeof files === 'object') {
        Object.values(files).forEach(arr => {
            if (Array.isArray(arr)) fileArray = fileArray.concat(arr);
        });
    }

    if (fileArray.length > 0) {
        const safeNameForFile = studentName.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');

        fileArray.forEach(file => {
            const oldPath = file.path; 
            const fieldName = file.fieldname || 'file';
            
            const originalExt = path.extname(file.originalname || oldPath) || '.jpg';
            const specificFileName = `${safeNameForFile}_${identifier}_${fieldName}${originalExt}`;
            const newPath = path.join(correctDirPath, specificFileName);

            if (fs.existsSync(oldPath)) {
                if (oldPath !== newPath) {
                    if (fs.existsSync(newPath)) fs.unlinkSync(newPath); 
                    fs.renameSync(oldPath, newPath);
                }
                paths[fieldName] = `uploads/${correctDirName}/${specificFileName}`;
            }
        });

        try {
            const firstFile = fileArray[0];
            const originalDir = path.resolve(path.dirname(firstFile.path)); 
            const baseUploadsDir = path.resolve(path.join(__dirname, '../uploads'));
            const resolvedCorrectDir = path.resolve(correctDirPath);

            if (originalDir !== resolvedCorrectDir && originalDir !== baseUploadsDir && originalDir.startsWith(baseUploadsDir)) {
                if (fs.rmSync) {
                    fs.rmSync(originalDir, { recursive: true, force: true });
                } else if (fs.rmdirSync) {
                    fs.rmdirSync(originalDir, { recursive: true });
                }
            }
        } catch (e) { 
            console.error("⚠️ Ghost Folder Cleanup Blocked by OS:", e); 
        }
    }

    return paths;
};

const getStudents = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const students = await User.find({ schoolId, role: 'student' }).select('-password');
    res.json(students);
  } catch (error) { 
      res.status(500).json({ message: 'Server Error' }); 
  }
};

const getStudentById = async (req, res) => {
    try {
        const student = await User.findById(req.params.id).select('-password');
        if (student) {
            res.json(student);
        } else {
            res.status(404).json({ message: 'Student not found' });
        }
    } catch (error) { 
        res.status(500).json({ message: 'Server Error' }); 
    }
};

const exportStudents = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const students = await User.find({ schoolId, role: 'student' });

    const data = students.map(s => ({
      "N° Matricule": s.matricule || "", 
      "Nom (Fr)": s.name, 
      "Nom (Ar)": s.nameAr,
      "Date Naissance": s.birthDate ? new Date(s.birthDate).toLocaleDateString('en-CA') : "",
      "Lieu Naissance": s.birthPlace, 
      "Wilaya": s.wilayaOfBirth || "", 
      "Commune": s.communeOfBirth || "",
      "Sexe": s.gender === 'male' ? 'M' : 'F', 
      "Adresse": s.address,
      "Père": s.parentName, 
      "Mère": s.motherName, 
      "Niveau": s.academicLevel, 
      "Classe": s.studentClass
    }));

    const wb = xlsx.utils.book_new();
    const ws = xlsx.utils.json_to_sheet(data);
    xlsx.utils.book_append_sheet(wb, ws, "Students");
    const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
    
    res.setHeader('Content-Disposition', 'attachment; filename="Ministry_Export.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (error) { 
      res.status(500).json({ message: "Export Failed" }); 
  }
};

const importStudents = async (req, res) => {
  try {
    if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
    }
    
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const workbook = xlsx.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const rawData = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);

    const pendingStudents = [];
    let duplicateCount = 0;

    for (const row of rawData) {
      const matricule = String(getValue(row, 'Matricule', 'N°', 'ID', 'Ref') || "").trim();
      const name = getValue(row, 'Nom', 'Name', 'Prenom'); 
      const rawDate = getValue(row, 'Date', 'Naissance', 'Birth', 'DOB');
      const birthDate = cleanDate(rawDate);

      if (!matricule && !name) continue;

      let exists = null;
      if (matricule) {
          exists = await User.findOne({ schoolId, matricule: matricule });
      }
      if (!exists && !matricule && name && birthDate) {
          exists = await User.findOne({ schoolId, name: { $regex: new RegExp(`^${name}$`, 'i') }, birthDate: birthDate });
      }

      if (exists) {
          duplicateCount++;
      } else {
        pendingStudents.push({
          matricule: matricule, 
          name: name || "", 
          nameAr: getValue(row, 'Nom (Ar)', 'Name Ar', 'Arabe') || "",
          birthDate: birthDate, 
          birthPlace: getValue(row, 'Lieu', 'Place') || "",
          wilayaOfBirth: getValue(row, 'Wilaya') || "", 
          communeOfBirth: getValue(row, 'Commune') || "",
          gender: String(getValue(row, 'Sexe', 'Gender', 'Sex') || "").toLowerCase().startsWith('m') ? 'male' : 'female',
          parentName: getValue(row, 'Père', 'Pere', 'Father') || "", 
          motherName: getValue(row, 'Mère', 'Mere', 'Mother') || "",
          address: getValue(row, 'Adresse', 'Address') || ""
        });
      }
    }

    fs.unlinkSync(req.file.path);
    
    if (pendingStudents.length === 0) {
        return res.json({ message: `Processed file. 0 new students found (${duplicateCount} already exist).`, data: [] });
    }
    res.json({ message: `Found ${pendingStudents.length} new students. Starting Loop...`, data: pendingStudents });
  } catch (error) {
    if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ message: "Import Failed" });
  }
};

const createStudent = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const actorRole = req.user.role === 'director' ? 'Director' : 'Secretary';
    const schoolName = req.user.schoolName || "Tensai School"; 

    const matricule = req.body.matricule ? req.body.matricule.trim() : null;
    if (!matricule) {
        return res.status(400).json({ message: "الرجاء إدخال رقم التسجيل (Matricule) / Registration Number is required." });
    }

    const studentPassword = req.body.password || '123456';
    const parentPassword = req.body.parentPassword || '123456';
    const finalEmail = req.body.email || `${matricule.toLowerCase()}@school.com`;

    const hasFiles = Array.isArray(req.files) ? req.files.length > 0 : (req.files && Object.keys(req.files).length > 0);
    const fixedPaths = typeof fixStudentFolderAndPaths === 'function' && hasFiles
        ? fixStudentFolderAndPaths(req.body.name, matricule, 'student', req.files) 
        : typeof fixStudentFolderAndPaths === 'function' 
            ? fixStudentFolderAndPaths(req.body.name, matricule, 'student', {}) 
            : {}; 

    const getPath = (name) => fixedPaths[name] || null;

    let paymentConfig = { structure: 'Monthly', dueDate: 5, isOneTimePayment: false };
    if (SettingsModel) {
        const settings = await SettingsModel.findOne({ schoolId });
        if (settings && settings.paymentConfig) paymentConfig = settings.paymentConfig;
    }

    const today = new Date();
    let nextDate = null;
    if (!paymentConfig.isOneTimePayment) {
        nextDate = new Date(today.getFullYear(), today.getMonth(), paymentConfig.dueDate);
        if (today.getDate() > paymentConfig.dueDate) nextDate.setMonth(nextDate.getMonth() + 1);
    }

    const initialPaid = Number(req.body.amountPaid) || 0;
    const history = [];
    if (initialPaid > 0) {
        history.push({ 
            amount: initialPaid, 
            date: new Date(), 
            note: "Registration / Initial Payment", 
            collectedBy: req.user.name 
        });
    }

    let extraFeesData = [];
    if (req.body.extraFees) {
        const rawFees = Array.isArray(req.body.extraFees) ? req.body.extraFees[req.body.extraFees.length - 1] : req.body.extraFees;
        try { 
            extraFeesData = JSON.parse(rawFees); 
        } catch (e) { 
            extraFeesData = []; 
        }
    }

    let parsedClubs = [];
    if (req.body.clubs) {
        try {
            let unescaped = JSON.parse(req.body.clubs);
            while(typeof unescaped === 'string') unescaped = JSON.parse(unescaped);
            parsedClubs = Array.isArray(unescaped) ? unescaped : [];
        } catch(e) { parsedClubs = []; }
    }

    const paymentObj = {
        baseFee: Number(req.body.baseFee) || 0, 
        extraFees: extraFeesData, 
        totalAmount: Number(req.body.totalAmount) || 0,
        isPaid: req.body.isPaid === 'true' || req.body.isPaid === true, 
        amountPaid: initialPaid,
        structure: paymentConfig.isOneTimePayment ? 'OneTime' : paymentConfig.structure, 
        nextDueDate: nextDate, 
        paymentHistory: history
    };

    const handicapObj = {
        type: req.body.handicapType || '', 
        companionName: req.body.handicapCompanion || '',
        companionPhone: req.body.handicapPhone || '', 
        companionIdDoc: getPath('handicapIdDoc')
    };

    const cleanBody = { ...req.body };
    delete cleanBody.permissions;
    delete cleanBody.clubs;
    ['boardingType', 'transportMode', 'bloodGroup', 'visionStatus', 'academicLevel', 'academicStream', 'studentClass'].forEach(field => {
        if (!cleanBody[field] || cleanBody[field] === "" || cleanBody[field] === "null") {
            delete cleanBody[field];
        }
    });

    let parentId = null;
    let isNewParent = false;
    let parentToEmail = null;

    if (req.body.parentEmail) {
        let parent = await User.findOne({ email: req.body.parentEmail.trim(), role: 'parent', schoolId });
        if (!parent) {
            isNewParent = true;
            parent = await User.create({ 
                name: req.body.parentName, 
                nameAr: req.body.parentNameAr, 
                email: req.body.parentEmail.trim(), 
                phone: req.body.parentPhone, 
                password: parentPassword, 
                role: 'parent', 
                schoolId, 
                status: 'Active' 
            });
            parentToEmail = parent;
        }
        parentId = parent._id;
    }

    const student = await User.create({
      ...cleanBody, 
      email: finalEmail.trim(), 
      matricule: matricule, 
      schoolId, 
      role: 'student', 
      parentId, 
      password: studentPassword, 
      photo: getPath('photo'), 
      birthCertificate: getPath('birthCertificate'), 
      schoolCertificate: getPath('schoolCertificate'),
      medicalDoc: getPath('medicalDoc'), 
      visionDoc: getPath('visionDoc'), 
      fatherIdDoc: getPath('fatherIdDoc'), 
      motherIdDoc: getPath('motherIdDoc'),
      isHandicapped: req.body.isHandicapped === 'true', 
      canteenSubscription: req.body.canteenSubscription === 'true',
      clubs: parsedClubs, 
      handicapDetails: JSON.stringify(handicapObj), 
      paymentDetails: paymentObj
    });

    if(typeof createLog === 'function') {
        await createLog(schoolId, req.user.name, actorRole, 'Register Student', `Enrolled: ${student.name}`);
    }

  // 🌟 EMAIL FIRING LOGIC WITH DUAL-BRANDED EMAILS & PDF INVOICE
    setTimeout(async () => {
        try {
            const saas = await SaaSSettings.findOne({}) || {};
            const settings = await SchoolSettings.findOne({ schoolId }) || {};
            const directorAccount = await User.findById(schoolId); 
            
            const getFullUrl = (p) => p ? `https://type-tensai-school-api-staging.onrender.com/api/${p.replace(/\\/g, "/")}` : '';
            const saasLogoUrl = getFullUrl(saas.platformLogo);
            const saasName = saas.platformName || "Tensai ERP";
            const schoolLogoUrl = getFullUrl(settings.logo);
            
            const finalSchoolName = settings.schoolName || (directorAccount ? directorAccount.schoolName : "") || "Tensai School";

            // 🌟 FIX 1: Moved Student Email to the TOP so it NEVER gets blocked by PDF errors!
            if (req.body.email && req.body.email.includes('@')) {
                const studentHtml = generateStudentWelcomeEmail(
                    student.name, 
                    req.body.email.trim(), 
                    studentPassword, 
                    finalSchoolName, 
                    schoolLogoUrl,
                    saasName,
                    saasLogoUrl
                );
                try { 
                    await sendEmail({ 
                        email: req.body.email.trim(), 
                        subject: `Welcome to ${finalSchoolName} - Student Portal`, 
                        html: studentHtml 
                    }); 
                } catch (e) { 
                    console.error("Student Email Failed:", e.message); 
                }
            }

            // 2. Send Parent Email with PDF Invoice
            if (req.body.parentEmail && req.body.parentEmail.includes('@')) {
                const targetParentEmail = req.body.parentEmail.trim();
                const targetParentName = req.body.parentName || (parentToEmail ? parentToEmail.name : 'Parent');

                const doc = new PDFDocument({ size: 'A4', margin: 50 });
                const buffers = [];
                doc.on('data', buffers.push.bind(buffers));
                doc.on('end', async () => {
                    const pdfData = Buffer.concat(buffers);
                    
                    const parentHtml = generateParentWelcomeEmail(
                        targetParentName, targetParentEmail, parentPassword, finalSchoolName, 
                        paymentObj, student.name, schoolLogoUrl, saasName, saasLogoUrl   
                    );

                    try { 
                        await sendEmail({ 
                            email: targetParentEmail, 
                            subject: `Facture d'Inscription / Registration Invoice - ${finalSchoolName}`, 
                            html: parentHtml,
                            attachments: [{
                                filename: `Facture_${student.name.replace(/\s+/g, '_')}.pdf`,
                                content: pdfData, contentType: 'application/pdf'
                            }]
                        }); 
                    } catch (e) { 
                        console.error("Parent Email Failed:", e.message); 
                    }
                });

                // 🌟 FIX 2: Crash-Proof Image Drawer! Checks if it's an actual File, not a Directory.
                const safeDrawImage = (imgPath, x, y, options) => {
                    if (imgPath && fs.existsSync(imgPath)) {
                        try { 
                            if (fs.lstatSync(imgPath).isFile()) {
                                doc.image(imgPath, x, y, options); 
                            }
                        } catch(e){
                            console.error("PDF Image Error:", e.message);
                        }
                    }
                };

                const localSchoolLogo = settings.logo ? path.join(__dirname, '../', settings.logo) : null;

                // 💧 WATERMARK - Wrapped in try/catch and isFile check!
                if (localSchoolLogo && fs.existsSync(localSchoolLogo)) {
                    try {
                        if (fs.lstatSync(localSchoolLogo).isFile()) {
                            doc.save();
                            doc.opacity(0.12);
                            doc.image(localSchoolLogo, 147, 480, { width: 300 });
                            doc.restore();
                        }
                    } catch (e) { console.error("Watermark Crash Prevented"); }
                }

                // 🏢 HEADER LEFT: SCHOOL INFO
                let leftY = 50;
                if (localSchoolLogo) {
                    safeDrawImage(localSchoolLogo, 50, leftY, { fit: [100, 45] });
                    leftY += 55;
                }
                doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f172a').text(finalSchoolName, 50, leftY); 
                doc.font('Helvetica').fontSize(9).fillColor('#475569')
                   .text(`RC: ${settings.registerCommerceNumber || '-'}`, 50, doc.y + 4)
                   .text(`NIF: ${settings.nifNumber || '-'}`, 50, doc.y + 2)
                   .text(`NIS: ${settings.nisNumber || '-'}`, 50, doc.y + 2)
                   .text(`Art: ${settings.articleNumber || '-'}`, 50, doc.y + 2);

                // 👨‍👩‍👦 HEADER RIGHT: PARENT / STUDENT INFO
                doc.font('Helvetica-Bold').fontSize(10).fillColor(settings.primaryColor || '#ea580c').text('Facturé à:', 250, 50, { align: 'right', width: 295 });
                doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f172a').text(targetParentName, 250, doc.y + 4, { align: 'right', width: 295 });
                doc.font('Helvetica').fontSize(10).fillColor('#475569')
                   .text(`Tuteur de: ${student.name}`, 250, doc.y + 3, { align: 'right', width: 295 })
                   .text(`Email: ${targetParentEmail}`, 250, doc.y + 2, { align: 'right', width: 295 })
                   .text(`Classe: ${student.studentClass || student.academicLevel || '-'}`, 250, doc.y + 2, { align: 'right', width: 295 });

                // ➖ SEPARATOR LINE
                doc.moveDown(2);
                let lineY = Math.max(doc.y, 175); 
                doc.moveTo(50, lineY).lineTo(545, lineY).lineWidth(2).strokeColor(settings.primaryColor || '#ea580c').stroke();
                doc.moveTo(50, lineY + 3).lineTo(545, lineY + 3).lineWidth(0.5).strokeColor('#e2e8f0').stroke();

                // 🧾 INVOICE TITLE
                doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f172a').text('FACTURE D\'INSCRIPTION', 50, lineY + 25, { align: 'center', letterSpacing: 2 });
                doc.font('Helvetica').fontSize(10).fillColor('#64748b')
                   .text(`Date: ${new Date().toLocaleDateString('fr-FR')}`, 50, doc.y + 8, { align: 'center' })
                   .text(`N°: INV-${Math.floor(100000 + Math.random() * 900000)}`, 50, doc.y + 3, { align: 'center' });

                // 📊 TABLE HEADER
                doc.moveDown(3);
                let tableTop = doc.y;
                doc.rect(50, tableTop, 495, 35).fillAndStroke('#0f172a', '#0f172a');
                doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(11);
                doc.text('Description', 65, tableTop + 12);
                doc.text('Montant (DA)', 400, tableTop + 12, { width: 130, align: 'right' });

                let rowTop = tableTop + 35;
                const drawRow = (desc, amount, isBold = false, bgColor = '#ffffff', textColor = '#334155') => {
                    doc.rect(50, rowTop, 495, 35).fillAndStroke(bgColor, '#e2e8f0');
                    doc.fillColor(textColor).font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(11);
                    doc.text(desc, 65, rowTop + 12);
                    doc.font('Helvetica-Bold').text(`${Number(amount).toLocaleString()} DA`, 400, rowTop + 11, { width: 130, align: 'right' });
                    rowTop += 35;
                };

                drawRow('Frais de Scolarité (Base Fee)', paymentObj.baseFee);
                
                if (paymentObj.extraFees && paymentObj.extraFees.length > 0) {
                    paymentObj.extraFees.forEach(fee => {
                        drawRow(`Frais Supplémentaire: ${fee.name}`, fee.fee);
                    });
                }

                const balance = paymentObj.totalAmount - paymentObj.amountPaid;
                
                drawRow('TOTAL À PAYER', paymentObj.totalAmount, true, '#f8fafc', '#0f172a');
                drawRow('Montant Versé', paymentObj.amountPaid, true, '#f0fdf4', '#16a34a'); 
                drawRow('Reste à Payer (Balance)', balance, true, balance > 0 ? '#fef2f2' : '#ffffff', balance > 0 ? '#dc2626' : '#0f172a'); 

                // ✍️ STAMP & SIGNATURE
                doc.moveDown(4);
                const signY = rowTop + 40; 
                doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Cachet et Signature:', 350, signY, { width: 195, align: 'center' });
                
                // 🌟 FIX 3: Perfectly positioned coordinates so Stamp (360) and Signature (420) sit beautifully next to each other!
                const stampPath = settings.electronicStamp ? path.join(__dirname, '../', settings.electronicStamp) : null;
                const sigPath = settings.electronicSignature ? path.join(__dirname, '../', settings.electronicSignature) : null;
                
                if (stampPath) safeDrawImage(stampPath, 360, signY + 10, { width: 85 });
                if (sigPath) safeDrawImage(sigPath, 420, signY + 25, { width: 100 });

                // 📞 BOTTOM FOOTER
                const footerY = 730; 
                doc.moveTo(50, footerY - 15).lineTo(545, footerY - 15).lineWidth(1).strokeColor('#e2e8f0').stroke();
                
                doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Contact & Support', 50, footerY);
                doc.font('Helvetica').fillColor('#475569')
                   .text(`Email: ${settings.supportEmail || directorAccount?.email || '-'}`, 50, footerY + 15);

                doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Coordonnées Bancaires', 250, footerY, { width: 295, align: 'right' });
                doc.font('Helvetica').fillColor('#475569')
                   .text(`Banque (RIB): ${settings.bankAccount || '-'}`, 250, footerY + 15, { width: 295, align: 'right' })
                   .text(`Compte CCP: ${settings.baridiMob?.ccp || '-'}`, 250, footerY + 28, { width: 295, align: 'right' })
                   .text(`BaridiMob (RIP): ${settings.baridiMob?.rip || '-'}`, 250, footerY + 41, { width: 295, align: 'right' });

                doc.end();
            }
        } catch (err) {
            console.error("Email/PDF Process Failed:", err);
        }
    }, 1000);

    res.status(201).json(student);
  } catch (error) {
    let message = "Registration Failed";
    if (error.code === 11000) {
        message = `The ${Object.keys(error.keyValue)[0]} "${error.keyValue[Object.keys(error.keyValue)[0]]}" is already in use.`;
    } else if (error.name === 'ValidationError') {
        message = Object.values(error.errors).map(val => val.message).join('. ');
    } else {
        message = error.message;
    }
    res.status(400).json({ message });
  }
};

const updateStudent = async (req, res) => {
    try {
        const student = await User.findById(req.params.id);
        
        if (!student) {
            return res.status(404).json({ message: 'Student not found' });
        }

        const updates = { ...req.body };
        
        delete updates.permissions; 

        if (updates.password && updates.password.trim() !== "") {
            student.password = updates.password.trim();
            await student.save({ validateModifiedOnly: true });
        }
        delete updates.password;

        if (updates.email) {
            updates.email = updates.email.trim().toLowerCase();
        }

        const gameKeys = [
            '_id', '__v', 'createdAt', 'updatedAt', 'globalXP', 'gameLevel', 
            'rank', 'badges', 'quests', 'dailyQuests', 'weeklyQuests', 
            'monthlyQuests', 'inventory', 'gameSystem', 'points', 'coins', 'gems', 'level', 'xp', 'gamification'
        ];
        gameKeys.forEach(field => delete updates[field]);

        const objectFields = ['subscription', 'paymentDetails', 'emergencyContact', 'handicapDetails'];
        
        objectFields.forEach(field => {
            if (updates[field] !== undefined) {
                if (updates[field] === "" || updates[field] === "null" || updates[field] === "[object Object]") {
                    delete updates[field];
                } else if (typeof updates[field] === 'string') {
                    try { 
                        updates[field] = JSON.parse(updates[field]); 
                    } catch (e) { 
                        delete updates[field]; 
                    }
                }
            }
        });

        if (updates.clubs) {
            try {
                let unescaped = JSON.parse(updates.clubs);
                while(typeof unescaped === 'string') unescaped = JSON.parse(unescaped);
                updates.clubs = Array.isArray(unescaped) ? unescaped : [];
            } catch(e) { updates.clubs = []; }
        }

        const cleanBool = (val) => {
            if (val === undefined) return undefined;
            if (Array.isArray(val)) return val[0] === 'true' || val[0] === true;
            return val === 'true' || val === true;
        };
        
        if (updates.isHandicapped !== undefined) updates.isHandicapped = cleanBool(updates.isHandicapped);
        if (updates.canteenSubscription !== undefined) updates.canteenSubscription = cleanBool(updates.canteenSubscription);
        if (updates.isPaid !== undefined) updates.isPaid = cleanBool(updates.isPaid);

        if (updates.extraFees) {
            const raw = Array.isArray(updates.extraFees) ? updates.extraFees[0] : updates.extraFees;
            try {
                if (typeof raw === 'string') {
                    updates.extraFees = (raw.includes('][') || raw.includes('],[')) ? [] : JSON.parse(raw);
                } else {
                    updates.extraFees = raw;
                }
            } catch (e) { 
                updates.extraFees = []; 
            }
        }

        const newEmail = updates.parentEmail ? updates.parentEmail.trim().toLowerCase() : null;
        const oldEmail = student.parentEmail ? student.parentEmail.trim().toLowerCase() : null;

        let targetParent = null;

        if (student.parentId) {
            targetParent = await User.findOne({ _id: student.parentId, role: 'parent' });
        }
        if (!targetParent && oldEmail) {
            targetParent = await User.findOne({ email: { $regex: new RegExp(`^${oldEmail}$`, 'i') }, role: 'parent' });
        }
        if (!targetParent && newEmail) {
            targetParent = await User.findOne({ email: { $regex: new RegExp(`^${newEmail}$`, 'i') }, role: 'parent' });
        }

        if (targetParent) {
            updates.parentId = targetParent._id;
            let parentNeedsSave = false;

            if (newEmail && newEmail !== (targetParent.email || "").toLowerCase()) {
                const collision = await User.findOne({ email: { $regex: new RegExp(`^${newEmail}$`, 'i') }, _id: { $ne: targetParent._id } });
                if (collision) {
                    return res.status(400).json({ message: `⛔ Email '${newEmail}' is already registered to another account.` });
                }
                targetParent.email = newEmail;
                parentNeedsSave = true;
            }

            if (updates.parentName && updates.parentName !== targetParent.name) {
                targetParent.name = updates.parentName;
                parentNeedsSave = true;
            }
            
            // 🌟 FIXED: We are now pulling the Arabic parent name into the Parent's profile!
            if (updates.parentNameAr && updates.parentNameAr !== targetParent.nameAr) {
                targetParent.nameAr = updates.parentNameAr;
                parentNeedsSave = true;
            }
            
            if (updates.parentPhone && updates.parentPhone !== targetParent.phone) {
                targetParent.phone = updates.parentPhone;
                parentNeedsSave = true;
            }

            if (updates.parentPassword && updates.parentPassword.trim() !== "") {
                targetParent.password = updates.parentPassword.trim();
                parentNeedsSave = true;
            }

            if (parentNeedsSave) {
                await targetParent.save({ validateModifiedOnly: true }); 
            }

            delete updates.parentPassword; 

            await User.updateMany(
                { parentId: targetParent._id, role: 'student' },
                { $set: { parentEmail: targetParent.email, parentId: targetParent._id } }
            );

        } else if (newEmail) {
            // 🌟 FIXED: When creating a brand new Parent via Update form, we inject nameAr!
            const newParent = await User.create({
                name: updates.parentName || student.parentName || 'Parent',
                nameAr: updates.parentNameAr || student.parentNameAr || '',
                email: newEmail,
                phone: updates.parentPhone || student.parentPhone || '',
                password: updates.parentPassword || 'password123',
                role: 'parent',
                schoolId: student.schoolId,
                status: 'Active'
            });
            
            updates.parentId = newParent._id;
            delete updates.parentPassword;

            if (oldEmail) {
                await User.updateMany(
                    { parentEmail: { $regex: new RegExp(`^${oldEmail}$`, 'i') }, role: 'student' },
                    { $set: { parentEmail: newEmail, parentId: newParent._id } }
                );
            }
        }

        let actualOldDirName = null;
        const existingFiles = [
            student.photo, student.birthCertificate, student.schoolCertificate, 
            student.medicalDoc, student.visionDoc, student.fatherIdDoc, student.motherIdDoc
        ];
        
        for (const fileUrl of existingFiles) {
            if (fileUrl && typeof fileUrl === 'string') {
                const parts = fileUrl.replace(/\\/g, '/').split('/');
                if (parts.length >= 2) {
                    actualOldDirName = parts[1]; 
                    break;
                }
            }
        }

        const oldSafeName = student.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
        const oldMatricule = student.matricule || 'ID';
        
        const archiveStatuses = [
            'Graduated', 'Transferred', 'Dropped Out', 'Rejected', 'Expelled', 'Withdrawn',
            'Diplômé', 'Transféré', 'Abandonné', 'Rejeté', 'Expulsé', 'Retiré',
            'متخرج', 'محول', 'منقطع', 'مرفوض', 'مطرود', 'منسحب'
        ];

        const oldStatus = student.status || 'Active';
        const oldIsArchived = archiveStatuses.includes(oldStatus);
        const oldSafeStatus = oldIsArchived ? oldStatus.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '') + '_' : '';

        const expectedOldDirName = `${oldSafeStatus}${oldSafeName}_${oldMatricule}_(${student.role || 'student'})`;
        const finalOldDirName = actualOldDirName || expectedOldDirName;
        
        const oldDirPath = path.join(__dirname, '../uploads', finalOldDirName);

        const targetName = updates.name || student.name;
        const targetMatricule = updates.matricule || student.matricule || 'ID';
        const newSafeName = targetName.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
        
        const targetStatus = updates.status || student.status || 'Active';
        const isArchived = archiveStatuses.includes(targetStatus);
        const newSafeStatus = isArchived ? targetStatus.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '') + '_' : '';

        const newDirName = `${newSafeStatus}${newSafeName}_${targetMatricule}_(${student.role || 'student'})`;
        const newDirPath = path.join(__dirname, '../uploads', newDirName);

        if (oldDirPath !== newDirPath && fs.existsSync(oldDirPath)) {
            if (!fs.existsSync(newDirPath)) {
                try {
                    fs.renameSync(oldDirPath, newDirPath);
                    const rewritePath = (p) => p ? p.replace(`uploads/${finalOldDirName}`, `uploads/${newDirName}`) : null;
                    if (student.photo) updates.photo = rewritePath(student.photo);
                    if (student.birthCertificate) updates.birthCertificate = rewritePath(student.birthCertificate);
                    if (student.schoolCertificate) updates.schoolCertificate = rewritePath(student.schoolCertificate);
                    if (student.medicalDoc) updates.medicalDoc = rewritePath(student.medicalDoc);
                    if (student.visionDoc) updates.visionDoc = rewritePath(student.visionDoc);
                    if (student.fatherIdDoc) updates.fatherIdDoc = rewritePath(student.fatherIdDoc);
                    if (student.motherIdDoc) updates.motherIdDoc = rewritePath(student.motherIdDoc);
                } catch (e) {
                    console.error("Folder rename failed:", e);
                }
            }
        }

        let fileArray = [];
        if (Array.isArray(req.files)) {
            fileArray = req.files;
        } else if (req.files && typeof req.files === 'object') {
            Object.values(req.files).forEach(arr => {
                if (Array.isArray(arr)) fileArray = fileArray.concat(arr);
            });
        }

        if (fileArray.length > 0) {
            fileArray.forEach(file => {
                const fieldName = file.fieldname; 
                if (student[fieldName] && typeof student[fieldName] === 'string') {
                    const oldFileFullPath = path.join(__dirname, '../', student[fieldName]);
                    if (fs.existsSync(oldFileFullPath)) {
                        try { fs.unlinkSync(oldFileFullPath); } catch (e) {}
                    }
                }
            });

            const fixedPaths = fixStudentFolderAndPaths(targetName, targetMatricule, student.role || 'student', req.files, newDirName);
            Object.assign(updates, fixedPaths);
        }

        const updatedStudent = await User.findByIdAndUpdate(
            student._id,
            { $set: updates },
            { new: true, strict: false } 
        );
        
        res.json(updatedStudent);

    } catch (error) {
        console.error("Update Error:", error);
        let message = "Update Failed";
        if (error.code === 11000) {
            message = `The ${Object.keys(error.keyValue)[0]} "${error.keyValue[Object.keys(error.keyValue)[0]]}" is already in use by another student.`;
        } else if (error.name === 'ValidationError') {
            message = Object.values(error.errors).map(val => val.message).join('. ');
        } else {
            message = error.message;
        }

        res.status(400).json({ message });
    }
};

const deleteStudent = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const student = await User.findOne({ _id: req.params.id, schoolId });
    
    if (student) {
      const anyFileRef = student.photo || student.birthCertificate || student.schoolCertificate || student.medicalDoc;
      if (anyFileRef && typeof anyFileRef === 'string') {
          const parts = anyFileRef.replace(/\\/g, '/').split('/');
          if (parts.length >= 2) {
              const dirToDelete = path.join(__dirname, '../uploads', parts[1]);
              if (fs.existsSync(dirToDelete)) {
                  try {
                      if (fs.rmSync) {
                          fs.rmSync(dirToDelete, { recursive: true, force: true });
                      } else {
                          fs.rmdirSync(dirToDelete, { recursive: true });
                      }
                  } catch (e) {
                      console.error("Could not delete student folder:", e);
                  }
              }
          }
      }

      await student.deleteOne();
      res.json({ message: 'Student removed and all associated files deleted.' });
    } else {
      res.status(404).json({ message: 'Student not found' });
    }
  } catch (error) { 
      res.status(500).json({ message: 'Server Error' }); 
  }
};

const getPublicSettings = async (req, res) => {
    try {
        if (!SettingsModel) {
            return res.json({ educationLevels: [] });
        }
        const query = req.query.schoolId ? { schoolId: req.query.schoolId } : {};
        const settings = await SettingsModel.findOne(query);
        
        if (!settings) {
            return res.json({ educationLevels: [] });
        }
        res.json(settings); 
    } catch (error) { 
        res.status(500).json({ message: error.message }); 
    }
};

const getPublicSchools = async (req, res) => {
    try {
        const schools = await User.find({ role: 'director' })
            .select('_id schoolName name schoolLogo schoolWilaya schoolAddress schoolPhone schoolColor photo isActive');
        
        res.json(schools);
    } catch (error) {
        res.status(500).json({ message: "Failed to fetch schools" });
    }
};

const publicApply = async (req, res) => {
  try {
    if (req.body.fax) {
        return res.status(400).json({ message: "System Security: Spam detected." });
    }

    const files = req.files || [];
    const getPath = (fieldname) => {
        const file = files.find(f => f.fieldname === fieldname);
        return file ? file.path.replace(/\\/g, "/") : null; 
    };

    const schoolId = req.body.schoolId || null;

    if (!schoolId) {
        return res.status(400).json({ message: "System Error: No School Selected" });
    }

    const exists = await User.findOne({ 
        schoolId, 
        $or: [{ email: req.body.parentEmail.trim() }, { phone: req.body.parentPhone }] 
    });

    if (exists) {
        return res.status(400).json({ message: "Application already exists for this email/phone." });
    }

    const tempMatricule = "APP" + Math.floor(100000 + Math.random() * 900000);
    const safeName = (req.body.name || "").trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    const expectedDirName = `Pending_${safeName}_${tempMatricule}_(student)`;

    let fileArray = [];
    if (Array.isArray(req.files)) {
        fileArray = req.files;
    } else if (req.files && typeof req.files === 'object') {
        Object.values(req.files).forEach(arr => {
            if (Array.isArray(arr)) fileArray = fileArray.concat(arr);
        });
    }

    const fixedPaths = typeof fixStudentFolderAndPaths === 'function' && fileArray.length > 0
        ? fixStudentFolderAndPaths(req.body.name, tempMatricule, 'student', req.files, expectedDirName)
        : typeof fixStudentFolderAndPaths === 'function'
            ? fixStudentFolderAndPaths(req.body.name, tempMatricule, 'student', {}, expectedDirName)
            : {}; 

    const getPathSecured = (name) => fixedPaths[name] || null;

    const applicant = await User.create({
        firstNameEn: req.body.firstNameEn,
        lastNameEn: req.body.lastNameEn,
        firstNameAr: req.body.firstNameAr,
        lastNameAr: req.body.lastNameAr,
        name: req.body.name || `${req.body.firstNameEn || ''} ${req.body.lastNameEn || ''}`.trim() || 'New Student', 
        nameAr: req.body.nameAr || `${req.body.firstNameAr || ''} ${req.body.lastNameAr || ''}`.trim(), 
        gender: req.body.gender, 
        birthDate: req.body.birthDate,
        wilayaOfBirth: req.body.wilayaOfBirth, 
        communeOfBirth: req.body.communeOfBirth, 
        desiredYear: req.body.desiredYear,
        transferReason: req.body.transferReason, 
        academicLevel: req.body.academicLevel, 
        academicStream: req.body.academicStream,
        studentClass: req.body.studentClass, 
        parentName: req.body.parentName, 
        motherName: req.body.motherName,
        familyStatus: req.body.familyStatus, 
        legalGuardian: req.body.legalGuardian, 
        parentPhone: req.body.parentPhone,
        email: req.body.parentEmail.trim(), 
        role: 'student', 
        status: 'Pending', 
        matricule: tempMatricule,
        schoolId: schoolId, 
        password: 'guest_application',
        photo: getPathSecured('photo'), 
        birthCertificate: getPathSecured('birthCertificate'), 
        schoolCertificate: getPathSecured('schoolCertificate')
    });

    try {
        await Notification.create({
            title: "🔔 طلب تسجيل جديد / New Admission Request",
            message: `تم استلام طلب تسجيل جديد للتلميذ: ${applicant.nameAr || applicant.name}. يرجى مراجعة قائمة طلبات التسجيل.`,
            type: "info",
            targetAudience: "secretarys",
            sender: "System ERP",
            isReadBy: []
        });
    } catch (notifErr) {
        console.error("Admission Notification Error:", notifErr);
    }

    res.status(201).json({ message: "Application Received", id: applicant._id });
  } catch (error) { 
      res.status(500).json({ message: "Application Failed: " + error.message }); 
  }
};

const notifyPayment = async (req, res) => {
  try {
    const student = await User.findById(req.params.id);
    if (!student) {
        return res.status(404).json({ message: "Student not found" });
    }
    
    if (!student.parentEmail) {
        return res.status(400).json({ message: "No Parent Email found for this student." });
    }

    const paymentDetails = student.paymentDetails || {};
    const totalAmount = paymentDetails.totalAmount || 0;
    const amountPaid = paymentDetails.amountPaid || 0;
    const dueAmount = totalAmount - amountPaid;

    if (dueAmount <= 0) {
        return res.status(400).json({ message: "No pending balance for this student." });
    }

    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    // 🌟 FETCH SCHOOL SETTINGS FOR LOGO & NAME
    let settings = null;
    if (SettingsModel) {
        settings = await SettingsModel.findOne({ schoolId });
    }
    const directorAccount = await User.findById(schoolId);

    const getFullUrl = (p) => p ? `https://type-tensai-school-api-staging.onrender.com/api/${p.replace(/\\/g, "/")}` : '';
    const schoolLogoUrl = getFullUrl(settings?.logo);
    const schoolName = settings?.schoolName || (directorAccount ? directorAccount.schoolName : "") || req.user.schoolName || "Tensai School ERP";

    const parentName = student.parentName || 'Parent';
    const studentName = student.nameAr || student.name;

    // 🌟 GENERATE THE PRO EMAIL USING THE NEW ENGINE
    const htmlContent = generatePaymentReminderEmail(parentName, studentName, schoolName, schoolLogoUrl, paymentDetails);

    try {
        await sendEmail({
            email: student.parentEmail,
            subject: `تذكير بدفع الرسوم / Payment Reminder - ${schoolName}`,
            html: htmlContent
        });

        if (typeof createLog === 'function') {
            await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Payment Reminder', `Sent Email to ${student.name}'s parent.`);
        }

        res.json({ message: "Email reminder sent successfully!" });
    } catch (emailErr) {
        console.error("Email sending failed:", emailErr);
        res.status(500).json({ message: "Failed to send the email. Please check your server email configuration." });
    }

  } catch (error) { 
      console.error(error);
      res.status(500).json({ message: "Server Error" }); 
  }
};

const notifyMissingDocuments = async (req, res) => {
    try {
        const { studentId, message } = req.body;
        
        const student = await User.findById(studentId);
        
        if (!student || !student.parentEmail) {
            return res.status(404).json({ message: "Parent email is missing from the application." });
        }

        try {
            await sendEmail({
                email: student.parentEmail, 
                subject: req.body.subject || "تنبيه - Tensai School / System Alert",
                message: message,
                html: `
                    <div style="font-family: Arial, sans-serif; text-align: center; padding: 30px; background-color: #f8fafc; border-radius: 10px;">
                        <div style="background-color: white; padding: 20px; border-radius: 10px; border-top: 5px solid #ea580c; box-shadow: 0 4px 6px rgba(0,0,0,0.05); max-width: 500px; margin: 0 auto;">
                            <h2 style="color: #1e1b4b; margin-bottom: 5px;">Tensai School ERP</h2>
                            
                            <h3 style="color: #ea580c; margin-top: 0;">${req.body.htmlTitle || 'تنبيه / Alert'}</h3>
                            
                            <p style="font-size: 16px; color: #334155; line-height: 1.6; font-weight: bold;">${message}</p>
                            <hr style="margin: 20px 0; border: none; border-top: 1px solid #e2e8f0;" />
                            <p style="font-size: 12px; color: #94a3b8;">نشكركم على تفهمكم.<br/>Thank you for your cooperation.</p>
                        </div>
                    </div>
                `
            });
            
            res.json({ success: true, message: "Email Sent Successfully" });
        } catch (emailErr) {
            console.error("Email sending failed:", emailErr);
            res.status(500).json({ message: "Failed to send the email. Please check your server email configuration." });
        }

    } catch (error) { 
        console.error(error);
        res.status(500).json({ message: "Server Error" }); 
    }
};
// 🌟 BULLETPROOF PARENT CHECKER
const checkParent = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.json({ found: false });

        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        const User = require('../models/User'); // Ensure User model is loaded

        // Look for an existing parent with this email
        const parent = await User.findOne({ 
            email: email.toLowerCase().trim(), 
            role: 'parent', 
            schoolId 
        });

        if (parent) {
            return res.json({ found: true, name: parent.name, phone: parent.phone });
        }

        res.json({ found: false });
    } catch (error) {
        console.error("Check Parent Error:", error);
        res.status(500).json({ message: "Server Error" });
    }
};



module.exports = { 
    getStudents, createStudent, updateStudent, deleteStudent, importStudents, 
    exportStudents, getStudentById, publicApply, getPublicSettings, getPublicSchools, notifyPayment, notifyMissingDocuments, checkParent
};