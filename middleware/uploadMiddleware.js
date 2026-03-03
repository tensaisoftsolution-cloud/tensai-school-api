const multer = require('multer');
const path = require('path');
const fs = require('fs');

// 🌟 SMART STORAGE ENGINE (NOW WITH ISOLATED SCHOOL VAULTS)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    
    // 1. Determine School ID (Multi-Tenant Isolation)
    let schoolId = 'common_vault';
    if (req.user) {
        schoolId = req.user.role === 'director' ? req.user._id.toString() : req.user.schoolId.toString();
    } else if (req.body && req.body.schoolId) {
        schoolId = req.body.schoolId;
    }

    // 2. Determine Role (Prioritize the exact role sent from frontend!)
    let role = 'User';
    if (req.body.role) {
        role = req.body.role.toLowerCase(); 
    } else if (req.baseUrl.includes('students')) {
        role = 'student';
    } else if (req.baseUrl.includes('teachers')) {
        role = 'teacher';
    } else if (req.baseUrl.includes('staff')) {
        role = 'employee'; 
    }

    // 3. Determine Name
    let safeName = 'Unknown';
    if (req.body.name) {
        safeName = req.body.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '');
    } else {
        safeName = `New_${Date.now()}`;
    }

    // 4. Construct Isolated Folder Path: uploads/{schoolId}/{Name}_{Role}
    const folderName = `${safeName}_(${role})`;
    const uploadPath = path.join('uploads', String(schoolId), folderName);

    // 5. Create Folder if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }

    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const cleanName = file.originalname.replace(/\s+/g, '_');
    cb(null, `${Date.now()}-${cleanName}`);
  }
});

// 🌟 SMART FILE FILTER (Context-Aware)
const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();

  // A. ALLOW EXCEL FOR IMPORTS 📊
  if (file.fieldname === 'file') {
      if (ext === '.xlsx' || ext === '.xls') {
          return cb(null, true);
      }
  }

  // B. STANDARD ALLOWED TYPES (Images & Docs) 📄
  const allowedTypes = /jpeg|jpg|png|pdf|doc|docx/;
  const isAllowedExt = allowedTypes.test(ext);
  
  if (isAllowedExt) {
    return cb(null, true);
  }

  cb(new Error('Invalid file type! Only Images, PDFs, and Excel (for imports) are allowed.'), false);
};

const upload = multer({ 
  storage: storage,
  fileFilter: fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

module.exports = upload;