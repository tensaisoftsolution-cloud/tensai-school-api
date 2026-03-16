const User = require('../models/User');
const Settings = require('../models/Settings'); // 🌟 ADDED SETTINGS FOR EMAIL LOGO
const { createLog } = require('./logController'); 
const fs = require('fs');
const path = require('path');
const sendEmail = require('../utils/sendEmail');

const SYSTEM_ROLES = [
  "director", "co_director", "secretary", "accountant", 
  "stock_manager", "teacher", "security", 
  "worker", "driver", "guard", "librarian"
];

// 🌟 THE NEW BEAUTIFUL EMAIL TEMPLATE (SaaS Logo + School Logo)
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
            <p style="color: #475569; font-size: 16px; line-height: 1.6;">Your account has been successfully created. You have been assigned the role of <strong style="text-transform: capitalize;">${role.replace('_', ' ')}</strong>.</p>
            
            <div style="background-color: #f1f5f9; padding: 20px; border-radius: 8px; margin: 30px 0; border: 1px solid #e2e8f0; text-align: center;">
                <p style="margin: 0 0 10px 0; color: #334155; font-size: 13px; text-transform: uppercase; font-weight: bold; letter-spacing: 1px;">Your Login Credentials</p>
                <p style="margin: 0 0 10px 0; color: #0f172a; font-size: 16px;"><strong>Email:</strong> ${email}</p>
                <p style="margin: 0; color: #0f172a; font-size: 16px;"><strong>Password:</strong> <span style="font-family: monospace; background: #e2e8f0; padding: 6px 12px; border-radius: 6px; font-weight: bold; letter-spacing: 1px;">${password}</span></p>
            </div>
            
            <div style="background-color: #fffbeb; border-left: 4px solid #f59e0b; padding: 15px; margin-bottom: 25px;">
                <p style="margin: 0; color: #92400e; font-size: 14px;">⚠️ <strong>Security Notice:</strong> Please change your password immediately upon your first login for account safety.</p>
            </div>
            
            <div style="text-align: center; margin-top: 30px;">
                <a href="https://tensai-school.com" style="display: inline-block; background-color: #4f46e5; color: #ffffff; text-decoration: none; font-weight: bold; padding: 14px 30px; border-radius: 8px; font-size: 16px; box-shadow: 0 4px 6px rgba(79, 70, 229, 0.2);">Access Portal Now</a>
            </div>
            
            <div style="margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 20px; text-align: center;">
                <p style="color: #94a3b8; font-size: 12px; margin: 0;">Powered by Tensai School ERP</p>
            </div>
        </div>
    </div>
    `;
};

// =========================================================================
// 🌟 SMART FOLDER & FILE RENAMER FOR STAFF
// =========================================================================
const fixStaffFolderAndPaths = (schoolIdStr, staffName, role, files, newDirName = null) => {
    let updates = {};
    const safeName = String(staffName || 'Staff').trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    const safeRole = String(role || 'worker').trim().toLowerCase().replace(/\s+/g, '_');
    const folderName = newDirName || `${safeName}_(${safeRole})`;
    const targetDir = path.join(__dirname, '../uploads', schoolIdStr, folderName);

    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const fieldMap = {
        'photo': 'photo',
        'idDoc': 'idDoc',
        'certificateFile': 'certificateFile'
    };

    files.forEach(file => {
        const ext = path.extname(file.originalname);
        const fieldName = fieldMap[file.fieldname] || file.fieldname; 
        const newFileName = `${fieldName}${ext}`;
        const newPath = path.join(targetDir, newFileName);
        
        try {
            fs.renameSync(file.path, newPath);
            updates[fieldName] = `uploads/${schoolIdStr}/${folderName}/${newFileName}`;
        } catch (e) {
            console.error(`Failed to move ${file.path} to ${newPath}`, e);
        }
    });

    return updates;
};

// @desc    Get all staff for the school
// @route   GET /api/staff
// @access  Private (Director/Secretary)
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

// @desc    Add a new staff member
// @route   POST /api/staff
// @access  Private (Director/Secretary)
const createStaff = async (req, res) => {
  let { 
    name, nameAr, email, phone, role, password, permissions, 
    joinedDate, certificate, teachingAssignments, teachingPhases, isClubManager,
    birthDate, wilayaOfBirth, communeOfBirth, assignedRoute 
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
    
    // Convert object to a flat array (Just like you did in updateStaff!)
    let fileArray = [];
    if (hasFiles) {
        if (Array.isArray(incomingFiles)) {
            fileArray = incomingFiles;
        } else if (incomingFiles && typeof incomingFiles === 'object') {
            Object.values(incomingFiles).forEach(arr => {
                if (Array.isArray(arr)) fileArray = fileArray.concat(arr);
            });
        }
    }

    // Safely pass the flat array (even if it's empty, .forEach won't crash!)
    const fixedPaths = fixStaffFolderAndPaths(schoolIdStr, name, finalRole, fileArray); 
        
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
      birthDate: birthDate || null,
      wilayaOfBirth: wilayaOfBirth || "",
      communeOfBirth: communeOfBirth || "",
      assignedRoute: assignedRoute || "" // 🌟 ADDED HERE
    });

    if (user) {
      await createLog(schoolId, req.user.name, req.user.role === 'director' ? 'Director' : 'Secretary', 'Create Staff', `Added new ${jobTitle}: ${name}`);
      
      // 🌟 THE EMAIL TRIGGER (Runs only for accounts with credentials)
      if (email && password && ["director", "co_director", "secretary", "accountant", "stock_manager", "teacher"].includes(role.toLowerCase())) {
          setTimeout(async () => {
              let schoolLogoUrl = "";
              try {
                  const schoolSettings = await Settings.findOne({ schoolId: schoolId });
                  if (schoolSettings && schoolSettings.logo) {
                      schoolLogoUrl = `https://tensai-school-api.onrender.com/api/${schoolSettings.logo.replace(/\\/g, '/').replace(/^\/+/, '')}`;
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

// @desc    Delete a staff member
// @route   DELETE /api/staff/:id
// @access  Private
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

// @desc    Update staff profile
// @route   PUT /api/staff/:id
// @access  Private
const updateStaff = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    const schoolIdStr = schoolId.toString();
    
    if (req.body.password && req.body.password.trim() !== "") {
        const user = await User.findOne({ _id: req.params.id, schoolId: schoolId });
        if (!user) return res.status(404).json({ message: 'Staff not found' });
        const bcrypt = require('bcryptjs');
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(req.body.password, salt);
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
      birthDate: req.body.birthDate,
      wilayaOfBirth: req.body.wilayaOfBirth,
      communeOfBirth: req.body.communeOfBirth,
      assignedRoute: req.body.assignedRoute || "" // 🌟 ADDED HERE
    };

    if (req.body.isClubManager !== undefined) {
        updateData.isClubManager = req.body.isClubManager === 'true' || req.body.isClubManager === true;
    }

    let actualOldDirName = null;
    const existingFiles = [existingUser.photo, existingUser.certificateFile, existingUser.idDoc];
    
    for (const fileUrl of existingFiles) {
        let strUrl = Array.isArray(fileUrl) ? fileUrl[0] : fileUrl;
        if (strUrl && typeof strUrl === 'string') {
            const parts = strUrl.replace(/\\/g, '/').split('/');
            if (parts.length >= 2) {
                actualOldDirName = parts[parts.length - 2]; 
                break;
            }
        }
    }

    const oldSafeName = String(existingUser.name || '').trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    const oldSafeRole = String(existingUser.role || 'worker').trim().toLowerCase().replace(/\s+/g, '_');
    const expectedOldDirName = `${oldSafeName}_(${oldSafeRole})`;
    const finalOldDirName = actualOldDirName || expectedOldDirName;
    
    const oldDirPath = path.join(__dirname, '../uploads', schoolIdStr, finalOldDirName);

    const targetName = String(req.body.name || existingUser.name || '');
    const targetRole = String(finalRole || existingUser.role || '');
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
                
                // 🌟 100% BULLETPROOF STRING REPLACER
                const rewritePath = (p) => {
                    if (!p) return null;
                    let strPath = Array.isArray(p) ? p[0] : p;
                    if (typeof strPath === 'string') {
                        return strPath.replace(`/${finalOldDirName}/`, `/${newDirName}/`);
                    }
                    return null;
                };
                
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
            let oldFieldVal = existingUser[fieldName];
            let strOldVal = Array.isArray(oldFieldVal) ? oldFieldVal[0] : oldFieldVal;
            
            if (strOldVal && typeof strOldVal === 'string') {
                const oldFileFullPath = path.join(__dirname, '../', strOldVal);
                if (fs.existsSync(oldFileFullPath)) {
                    try {
                        fs.unlinkSync(oldFileFullPath);
                    } catch (e) {}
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