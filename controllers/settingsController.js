const SchoolSettings = require('../models/SchoolSettings');
const User = require('../models/User'); 
const SaaSSettings = require('../models/SaaSSettings'); 
const { createLog } = require('./logController');
const jwt = require('jsonwebtoken'); // 🌟 NEW: We need this to read the token manually!

// @desc    Get Settings
// @route   GET /api/settings
const getSettings = async (req, res) => {
  try {
    let user = null;

    // 🌟 SMART TOKEN READER: Since this route is public, we manually check if a token was sent!
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        try {
            const token = req.headers.authorization.split(' ')[1];
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            user = await User.findById(decoded.id).select('-password');
        } catch (err) {
            console.log("Guest access (No valid token) - Loading SaaS Settings...");
        }
    }

    // 🌟 IF LOGGED IN: Get THEIR specific school settings
    if (user && user.role !== 'superAdmin') {
        const targetSchoolId = user.role === 'director' ? user._id : user.schoolId;
        let settings = await SchoolSettings.findOne({ schoolId: targetSchoolId });
        
        if (!settings) {
            settings = await SchoolSettings.create({ schoolId: targetSchoolId });
        }
        return res.json(settings);
    } 
    
    // 🌟 IF GUEST (Login Screen) OR SUPER ADMIN: Get the Master SaaS Settings
    let saasSettings = await SaaSSettings.findOne({});
    
    if (!saasSettings) {
        return res.json({
            schoolName: "Tensai School ERP",
            primaryColor: "#2563eb",
            logo: null,
            baridiMob: { ccp: "", rip: "", apiKey: "" }
        });
    }

    // Return the SaaS mapping for the login screen
    return res.json({
        schoolName: saasSettings.platformName || "Tensai School ERP",
        primaryColor: saasSettings.platformColor || "#2563eb",
        logo: saasSettings.platformLogo || null,
        baridiMob: { ccp: "", rip: "", apiKey: "" }
    });

  } catch (error) {
    console.error("Get Settings Error:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update Settings
// @route   PUT /api/settings
const updateSettings = async (req, res) => {
  const { schoolName, logo, primaryColor, baridiMob } = req.body;

  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
    let settings = await SchoolSettings.findOne({ schoolId });

    if (!settings) {
        settings = new SchoolSettings({ schoolId });
    }

    if (schoolName !== undefined) settings.schoolName = schoolName;
    if (logo !== undefined) settings.logo = logo;
    if (primaryColor !== undefined) settings.primaryColor = primaryColor;
    
    // Force Mongoose to save nested object updates!
    if (baridiMob !== undefined) {
        settings.baridiMob = baridiMob;
        settings.markModified('baridiMob'); 
    }

    const updatedSettings = await settings.save();

    if (req.user.role === 'director') {
        await User.findByIdAndUpdate(req.user._id, {
            schoolName: updatedSettings.schoolName,
            schoolColor: updatedSettings.primaryColor
            // Intentionally not saving massive base64 logo string to User table to prevent crashes
        });
    }

    await createLog(schoolId, req.user.name, 'Director', 'Update Settings', 'Updated School Branding');
    res.json(updatedSettings);

  } catch (error) {
    console.error("Update Settings Error:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @route   PUT /api/settings/contracts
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
                    replacementRate: Number(contract.replacementRate) || 0
                }
            );
        }

        await createLog(schoolId, req.user.name, 'Director', 'Update Contracts', 'Updated Staff Base Salaries and Rates');
        res.json({ message: "Contracts updated successfully" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error' });
    }
};

module.exports = { getSettings, updateSettings, updateStaffContracts };