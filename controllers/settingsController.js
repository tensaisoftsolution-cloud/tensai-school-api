const SchoolSettings = require('../models/Settings'); 
const User = require('../models/User'); 
const SaaSSettings = require('../models/SaaSSettings'); 
const { createLog } = require('./logController');
const jwt = require('jsonwebtoken');

const extractUploadPath = (absolutePath) => {
    if (!absolutePath) return "";
    const normalized = absolutePath.replace(/\\/g, '/');
    const uploadIndex = normalized.indexOf('uploads/');
    return uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;
};

// @desc    Get Settings
const getSettings = async (req, res) => {
  try {
    let user = null;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        try {
            const token = req.headers.authorization.split(' ')[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            user = await User.findById(decoded.id).select('-password');
        } catch (err) {
            console.log("Guest access (No valid token) - Loading SaaS Settings...");
        }
    }

    if (user && user.role !== 'superAdmin') {
        const targetSchoolId = user.role === 'director' ? user._id : user.schoolId;
        let settings = await SchoolSettings.findOne({ schoolId: targetSchoolId });
        
        if (!settings) {
            settings = await SchoolSettings.create({ schoolId: targetSchoolId });
        }
        return res.json(settings);
    } 
    
    let saasSettings = await SaaSSettings.findOne({});
    if (!saasSettings) {
        return res.json({
            schoolName: "Tensai School ERP", primaryColor: "#2563eb", logo: null,
            baridiMob: { ccp: "", rip: "", apiKey: "" }
        });
    }

    return res.json({
        schoolName: saasSettings.platformName || "Tensai School ERP",
        primaryColor: saasSettings.platformColor || "#2563eb",
        logo: saasSettings.platformLogo || null,
        baridiMob: { ccp: "", rip: "", apiKey: "" }
    });

  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

const updateSettings = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    let settings = await SchoolSettings.findOne({ schoolId });

    if (!settings) {
        settings = new SchoolSettings({ schoolId });
    }

    // 🌟 1. Save Text Fields (Added address and wilaya)
    const textFields = [
        'schoolName', 'primaryColor', 'supportEmail', 
        'address', 'wilaya',
        'registerCommerceNumber', 'nifNumber', 'nisNumber', 'articleNumber',
        'bankAccount' 
    ];
    
    textFields.forEach(field => {
        if (req.body[field] !== undefined) settings[field] = req.body[field];
    });

    // 2. Parse BaridiMob safely from FormData JSON string
    if (req.body.baridiMob) {
        try {
            settings.baridiMob = typeof req.body.baridiMob === 'string' ? JSON.parse(req.body.baridiMob) : req.body.baridiMob;
            settings.markModified('baridiMob');
        } catch(e) {}
    }

    // 3. Save Uploaded Files perfectly
    if (req.files) {
        if (req.files.logo && req.files.logo[0]) {
            settings.logo = extractUploadPath(req.files.logo[0].path);
        }
        if (req.files.electronicStamp && req.files.electronicStamp[0]) {
            settings.electronicStamp = extractUploadPath(req.files.electronicStamp[0].path);
        }
        if (req.files.electronicSignature && req.files.electronicSignature[0]) {
            settings.electronicSignature = extractUploadPath(req.files.electronicSignature[0].path);
        }
    }

    const updatedSettings = await settings.save();

    if (req.user.role === 'director') {
        await User.findByIdAndUpdate(req.user._id, {
            schoolName: updatedSettings.schoolName,
            schoolColor: updatedSettings.primaryColor
        });
    }

    await createLog(schoolId, req.user.name, 'Director', 'Update Settings', 'Updated School Branding & Documents');
    res.json(updatedSettings);

  } catch (error) {
    console.error("Update Settings Error:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const updateStaffContracts = async (req, res) => {
    try {
        const { contracts } = req.body; 
        const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

        for (let contract of contracts) {
            await User.findOneAndUpdate(
                { _id: contract._id, schoolId: schoolId },
                { 
                    baseSalary: Number(contract.baseSalary) || 0, 
                    allowance: Number(contract.allowance) || 0,
                    monthlyIncentive: Number(contract.monthlyIncentive) || 0, 
                    deductionRate: Number(contract.deductionRate) || 0,
                    replacementRate: Number(contract.replacementRate) || 0,
                    ssNumber: contract.ssNumber || "", // 🌟 NEW
                    irg: Number(contract.irg) || 0
                }
            );
        }

        await createLog(schoolId, req.user.name, 'Director', 'Update Contracts', 'Updated Staff Base Salaries and Rates');
        res.json({ message: "Contracts updated successfully" });
    } catch (error) {
        res.status(500).json({ message: 'Server Error' });
    }
};

module.exports = { getSettings, updateSettings, updateStaffContracts };