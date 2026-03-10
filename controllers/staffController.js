const User = require('../models/User');
const Settings = require('../models/Settings'); // 🌟 IMPORTED SETTINGS FOR THE EMAIL LOGO
const { createLog } = require('./logController'); 
const fs = require('fs');
const path = require('path');
const sendEmail = require('../utils/sendEmail');

const SYSTEM_ROLES = [
  "director", "co_director", "secretary", "accountant", 
  "stock_manager", "teacher", "security", 
  "worker", "driver", "guard", "librarian"
];

const generateWelcomeEmail = (name, role, email, password, schoolName, schoolLogoUrl) => {
    return `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 40px 20px; border-radius: 12px;">
        
        <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #4f46e5; margin: 0; font-size: 28px; font-weight: 900; letter-spacing: -1px;">TENSAI <span style="color: #f59e0b;">ERP</span></h1>
        </div>

        <div style="background-color: #ffffff; padding: 40px; border-radius: 16px; box-shadow: 0 4px 6px rgba(0,0,0,0.05); border-top: 6px solid #4f46e5;">
            
            <div style="text-align: center; margin-bottom: 20px;">
                ${schoolLogoUrl ? `<img src="${schoolLogoUrl}" alt="${schoolName}" style="height: 65px; object-fit: contain; margin-bottom: 15px;" />` : ''}
                <h2 style="color: #1e1b4b; margin-top: 0; font-size: 24px;">Welcome to ${schoolName}</h2>
            </div>

            <p style="color: #475569; font-size: 16px; line-height: 1.6;">Dear <strong>${name}</strong>,</p>
            <p style="color: #475569; font-size: 16px; line-height: 1.6;">Your account has been successfully registered in our system. Below are your official login credentials to access the <strong>Staff Portal</strong> as a <strong>${role}</strong>:</p>
            
            <div style="background-color: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0; border: 1px solid #e2e8f0; text-align: center;">
                <p style="margin: 0 0 10px 0; color: #334155; font-size: 16px;"><strong>Email (ID):</strong> <span style="color: #2563eb;">${email}</span></p>
                <p style="margin: 0; color: #334155; font-size: 16px;"><strong>Password:</strong> <span style="font-family: monospace; background: #e2e8f0; padding: 6px 12px; border-radius: 6px; font-weight: bold; letter-spacing: 1px;">${password}</span></p>
            </div>

            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 15px; margin-bottom: 25px;">
                <p style="margin: 0; color: #92400e; font-size: 14px;">⚠️ <strong>Security Notice:</strong> Please change your password immediately upon your first login for account safety.</p>
            </div>
            
            <div style="text-align: center; margin-top: 30px;">
                <a href="https://tensai-school.com" style="display: inline-block; background-color: #4f46e5; color: #ffffff; text-decoration: none; font-weight: bold; padding: 14px 30px; border-radius: 8px; font-size: 16px; box-shadow: 0 4px 6px rgba(79, 70, 229, 0.2);">Access Portal Now</a>
            </div>
            
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0;" />
            <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 0;">This is an automated message from Tensai School ERP. Please do not reply.</p>
        </div>
    </div>
    `;
};

// =========================================================================
// 🌟 SMART FOLDER & FILE RENAMER FOR STAFF (SCOPED BY SCHOOL ID)
// =========================================================================
const fixStaffFolderAndPaths = (schoolId, staffName, role, files, existingDirName = null) => {
    const safeName = staffName.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    const safeRole = (role || 'worker').trim().toLowerCase().replace(/\s+/g, '_');
    const schoolFolder = String(schoolId);
    
    let correctDirName;
    if (existingDirName) {
        correctDirName = existingDirName;
    } else {
        correctDirName = `${safeName}_(${safeRole})`;
    }
    
    const correctDirPath = path.join(__dirname, '../uploads', schoolFolder, correctDirName);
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
        fileArray.forEach(file => {
            const oldPath = file.path; 
            const fieldName = file.fieldname || 'file';
            
            const originalExt = path.extname(file.originalname || oldPath) || '.jpg';
            const specificFileName = `${safeName}_${safeRole}_${fieldName}${originalExt}`;
            const newPath = path.join(correctDirPath, specificFileName);

            if (fs.existsSync(oldPath)) {
                if (oldPath !== newPath) {
                    if (fs.existsSync(newPath)) fs.unlinkSync(newPath); 
                    fs.renameSync(oldPath, newPath);
                }
                paths[fieldName] = `uploads/${schoolFolder}/${correctDirName}/${specificFileName}`;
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
            console.error("⚠️ Ghost Folder Cleanup Blocked:", e); 
        }
    }

    return paths;
};

const getStaffList = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const staff = await User.find({ 
      schoolId: schoolId,
      role: { $in: ['co_director', 'secretary', 'accountant', 'stock_manager', 'security', 'teacher', 'worker', 'driver', 'guard', 'librarian'] } 
    }).select('-password');
    res.json(staff);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

const createStaff = async (req, res) => {
  let { 
    name, nameAr, email, phone, role, password, permissions, 
    joinedDate, certificate, teachingAssignments, teachingPhases, isClubManager,
    birthDate, wilayaOfBirth, communeOfBirth // 🌟 ADDED MISSING DATA RECEIVERS
  } = req.body; 

  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const schoolIdStr = schoolId.toString();
    const schoolName = req.user.schoolName || "Tensai School"; 

    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'User already exists' });

    let finalRole = role;
    let jobTitle = role;

    if (!SYSTEM_ROLES.includes(role)) {
       finalRole = 'worker';
       jobTitle = role;
    }

    let incomingFiles = {};
    if (req.files) {
        incomingFiles = req.files;
    } else if (req.file) {
        incomingFiles = { [req.file.fieldname || 'certificateFile']: [req.file] };
    }

    const hasFiles = Array.isArray(incomingFiles) ? incomingFiles.length > 0 : (incomingFiles && Object.keys(incomingFiles).length > 0);
    const fixedPaths = hasFiles 
        ? fixStaffFolderAndPaths(schoolIdStr, name, finalRole, incomingFiles) 
        : fixStaffFolderAndPaths(schoolIdStr, name, finalRole, {}); 
        
    const getPath = (fieldname) => fixedPaths[fieldname] || null;

    const certificateFile = getPath('certificateFile') || null;
    const photo = getPath('photo') || null;
    const idDoc = getPath('idDoc') || null;

    let finalAssignments = [];
    if (teachingAssignments) {
        try { finalAssignments = typeof teachingAssignments === 'string' ? JSON.parse(teachingAssignments) : teachingAssignments; } catch (e) { finalAssignments = []; }
    }

    let finalPhases = [];
    if (teachingPhases) {
        try { finalPhases = typeof teachingPhases === 'string' ? JSON.parse(teachingPhases) : teachingPhases; } catch (e) { finalPhases = []; }
    }

    const legacySubjects = [...new Set(finalAssignments.map(a => a.subject))];
    const legacyClasses = [...new Set(finalAssignments.map(a => a.class))];

    const user = await User.create({
      name, nameAr, email, phone, role: finalRole, jobTitle: jobTitle, password, permissions, schoolId: schoolId,
      joinedDate: joinedDate || Date.now(), certificate, certificateFile, photo, idDoc,
      isClubManager: isClubManager === 'true' || isClubManager === true,
      teachingAssignments: finalAssignments, teachingPhases: finalPhases, 
      teachingSubjects: legacySubjects, teachingClasses: legacyClasses,
      birthDate: birthDate || null, // 🌟 ADDED
      wilayaOfBirth: wilayaOfBirth || "", // 🌟 ADDED
      communeOfBirth: communeOfBirth || "" // 🌟 ADDED
    });

    if (user) {
      await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Create Staff', `Added new ${jobTitle}: ${name}`);
      
      // 🌟 THE NEW EMAIL SENDER WITH SAAS & SCHOOL LOGOS
      if (email && email.includes('@')) {
          setTimeout(async () => {
              let schoolLogoUrl = "";
              try {
                  const schoolSettings = await Settings.findOne({ schoolId: schoolId });
                  if (schoolSettings && schoolSettings.logo) {
                      schoolLogoUrl = `https://type-tensai-school-api-staging.onrender.com/api/${schoolSettings.logo.replace(/\\/g, '/').replace(/^\/+/, '')}`;
                  }
              } catch(e) {}
              
              const staffHtml = generateWelcomeEmail(name, jobTitle || role, email, password, schoolName, schoolLogoUrl);
              try { 
                  await sendEmail({ email: email, subject: `Welcome to ${schoolName} - Staff Portal`, html: staffHtml }); 
              } catch (e) { console.error("Staff Email Failed:", e); }
          }, 1000);
      }
      res.status(201).json({ message: "Staff Created" });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteStaff = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    
    if (req.params.id === req.user._id.toString()) {
        return res.status(403).json({ message: "Action Denied: You cannot delete your own account!" });
    }
    const user = await User.findOne({ _id: req.params.id, schoolId: schoolId });

    if (user) {
      
      const existingFiles = [user.photo, user.certificateFile, user.idDoc];
      let actualDirToDelete = null;

      for (const fileUrl of existingFiles) {
          if (fileUrl && typeof fileUrl === 'string') {
              const parts = fileUrl.replace(/\\/g, '/').split('/');
              if (parts.length >= 3 && parts[0] === 'uploads') {
                  actualDirToDelete = path.join(__dirname, '../uploads', parts[1], parts[2]); 
                  break;
              }
          }
      }

      if (actualDirToDelete && fs.existsSync(actualDirToDelete)) {
          try {
              if (fs.rmSync) {
                  fs.rmSync(actualDirToDelete, { recursive: true, force: true });
              } else {
                  fs.rmdirSync(actualDirToDelete, { recursive: true });
              }
          } catch (e) {
              console.error("Could not delete staff folder:", e);
          }
      }

      await user.deleteOne();
      await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Delete Staff', `Removed ${user.role}: ${user.name}`);
      res.json({ message: 'Staff member removed and associated files deleted' });
    } else {
      res.status(404).json({ message: 'Staff not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

const updateStaff = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const schoolIdStr = schoolId.toString();
    
    if (req.body.password && req.body.password.trim() !== "") {
        const user = await User.findOne({ _id: req.params.id, schoolId: schoolId });
        if (!user) return res.status(404).json({ message: 'Staff not found' });
        user.password = req.body.password; 
        await user.save();
    }

    let finalRole = req.body.role;
    let jobTitle = req.body.role;

    if (req.body.role && !SYSTEM_ROLES.includes(req.body.role)) {
       finalRole = 'worker';
       jobTitle = req.body.role;
    }

    let finalAssignments = [];
    if (req.body.teachingAssignments) {
        try { finalAssignments = typeof req.body.teachingAssignments === 'string' ? JSON.parse(req.body.teachingAssignments) : req.body.teachingAssignments; } catch (e) { finalAssignments = []; }
    }

    let finalPhases = [];
    if (req.body.teachingPhases) {
        try { finalPhases = typeof req.body.teachingPhases === 'string' ? JSON.parse(req.body.teachingPhases) : req.body.teachingPhases; } catch (e) { finalPhases = []; }
    }

    const legacySubjects = [...new Set(finalAssignments.map(a => a.subject))];
    const legacyClasses = [...new Set(finalAssignments.map(a => a.class))];

    let incomingFiles = {};
    if (req.files) {
        incomingFiles = req.files;
    } else if (req.file) {
        incomingFiles = { [req.file.fieldname || 'certificateFile']: [req.file] };
    }

    const existingUser = await User.findOne({ _id: req.params.id, schoolId: schoolId });
    if (!existingUser) return res.status(404).json({ message: 'Staff not found' });

    const updateData = {
      name: req.body.name, nameAr: req.body.nameAr, email: req.body.email, phone: req.body.phone,
      role: finalRole, jobTitle: jobTitle, permissions: req.body.permissions, joinedDate: req.body.joinedDate, certificate: req.body.certificate,
      teachingAssignments: finalAssignments, teachingPhases: finalPhases, teachingSubjects: legacySubjects, teachingClasses: legacyClasses,
      birthDate: req.body.birthDate, // 🌟 ADDED
      wilayaOfBirth: req.body.wilayaOfBirth, // 🌟 ADDED
      communeOfBirth: req.body.communeOfBirth // 🌟 ADDED
    };

    if (req.body.isClubManager !== undefined) {
        updateData.isClubManager = req.body.isClubManager === 'true' || req.body.isClubManager === true;
    }

    let actualOldDirName = null;
    const existingFiles = [existingUser.photo, existingUser.certificateFile, existingUser.idDoc];
    
    for (const fileUrl of existingFiles) {
        if (fileUrl && typeof fileUrl === 'string') {
            const parts = fileUrl.replace(/\\/g, '/').split('/');
            if (parts.length >= 2) {
                actualOldDirName = parts[parts.length - 2]; 
                break;
            }
        }
    }

    const oldSafeName = existingUser.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    const oldSafeRole = (existingUser.role || 'worker').trim().toLowerCase().replace(/\s+/g, '_');
    const expectedOldDirName = `${oldSafeName}_(${oldSafeRole})`;
    const finalOldDirName = actualOldDirName || expectedOldDirName;
    
    const oldDirPath = path.join(__dirname, '../uploads', schoolIdStr, finalOldDirName);

    const targetName = req.body.name || existingUser.name;
    const targetRole = finalRole || existingUser.role;
    const newSafeName = targetName.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    const newSafeRole = targetRole.trim().toLowerCase().replace(/\s+/g, '_');
    const newDirName = `${newSafeName}_(${newSafeRole})`;
    const newDirPath = path.join(__dirname, '../uploads', schoolIdStr, newDirName);

    updateData.photo = existingUser.photo;
    updateData.certificateFile = existingUser.certificateFile;
    updateData.idDoc = existingUser.idDoc;

    if (oldDirPath !== newDirPath && fs.existsSync(oldDirPath)) {
        if (!fs.existsSync(newDirPath)) {
            try {
                fs.renameSync(oldDirPath, newDirPath);
                const rewritePath = (p) => p ? p.replace(`/${finalOldDirName}/`, `/${newDirName}/`) : null;
                updateData.photo = rewritePath(existingUser.photo);
                updateData.certificateFile = rewritePath(existingUser.certificateFile);
                updateData.idDoc = rewritePath(existingUser.idDoc);
            } catch (e) {
                console.error("Folder rename failed:", e);
            }
        }
    }

    const hasFiles = Array.isArray(incomingFiles) ? incomingFiles.length > 0 : (incomingFiles && Object.keys(incomingFiles).length > 0);
    if (hasFiles) {
        
        let fileArray = [];
        if (Array.isArray(incomingFiles)) {
            fileArray = incomingFiles;
        } else if (incomingFiles && typeof incomingFiles === 'object') {
            Object.values(incomingFiles).forEach(arr => {
                if (Array.isArray(arr)) fileArray = fileArray.concat(arr);
            });
        }

        fileArray.forEach(file => {
            const fieldName = file.fieldname || 'certificateFile'; 
            if (existingUser[fieldName] && typeof existingUser[fieldName] === 'string') {
                const oldFileFullPath = path.join(__dirname, '../', existingUser[fieldName]);
                if (fs.existsSync(oldFileFullPath)) {
                    try {
                        fs.unlinkSync(oldFileFullPath);
                    } catch (e) {
                        console.error(`Could not delete old file to save space: ${oldFileFullPath}`, e);
                    }
                }
            }
        });

        const fixedPaths = fixStaffFolderAndPaths(schoolIdStr, targetName, targetRole, incomingFiles, newDirName);
        Object.assign(updateData, fixedPaths);
    }

    const updatedUser = await User.findOneAndUpdate(
      { _id: req.params.id, schoolId: schoolId },
      { $set: updateData },
      { new: true, runValidators: true } 
    );

    await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Update Profile', `Updated profile for: ${updatedUser.name}`);
    
    res.json({ message: "Profile updated successfully", user: updatedUser });

  } catch (error) {
    res.status(500).json({ message: error.message || 'Server Error' });
  }
};

module.exports = { getStaffList, createStaff, deleteStaff, updateStaff };