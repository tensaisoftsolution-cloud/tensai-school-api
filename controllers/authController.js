const User = require("../models/User");
const SaaSSettings = require("../models/SaaSSettings"); 
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Notification = require("../models/Notification"); 
const Log = require("../models/Log");
const nodemailer = require('nodemailer');

// 🌟 THE TITANIUM SCANNER (Language-Aware)
const deepFlatten = (data, lang = 'en') => {
    if (data === null || data === undefined) return data;
    let current = data;
    while (typeof current === 'string' && current.startsWith('{')) {
        try { current = JSON.parse(current); } catch(e) { break; }
    }
    if (Array.isArray(current)) return current.map(item => deepFlatten(item, lang));
    if (typeof current === 'object') {
        if ('ar' in current || 'fr' in current || 'en' in current) {
            let val = current[lang] || current.en || current.fr || current.ar || "";
            return deepFlatten(val, lang);
        }
        let cleanObj = {};
        for (let key in current) cleanObj[key] = deepFlatten(current[key], lang);
        return cleanObj;
    }
    return current;
};

const cleanResponse = (req, res, data) => {
    const langHeader = req.headers['x-language'] || req.headers['accept-language'] || 'en';
    const reqLang = langHeader.slice(0, 2).toLowerCase();
    const raw = JSON.parse(JSON.stringify(data.toObject ? data.toObject() : data));
    return res.json(deepFlatten(raw, reqLang));
};

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER , pass: process.env.EMAIL_PASS }
});

const generateToken = (id, rememberMe = false) => {
  const expiresIn = rememberMe ? "30d" : "1d";
  return jwt.sign({ id }, process.env.JWT_SECRET || "thiqa_fallback_secret", { expiresIn });
};

const getPublicSaaSSettings = async (req, res) => {
    try {
        const settings = await SaaSSettings.findOne();
        
        const langHeader = req.headers['x-language'] || req.headers['accept-language'] || 'en';
        const reqLang = langHeader.slice(0, 2).toLowerCase();
        
        // 🌟 FLATTEN WITH THE REQUESTED LANGUAGE!
        const flatSettings = deepFlatten(JSON.parse(JSON.stringify(settings || {})), reqLang);
        
        res.json({
            platformName: flatSettings.platformName || "Tensai School ERP",
            platformColor: flatSettings.platformColor || "#2563eb",
            platformLogo: flatSettings.platformLogo || ""
        });
    } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const login = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid email or password" });

    if (user.isActive === false) {
        const owner = await User.findOne({ role: 'superAdmin' }).select("email phone");
        return res.status(403).json({ message: `🚫 Account Suspended.\n📞 Phone: ${owner?.phone || "Support"}\n✉️ Email: ${owner?.email || "admin@system.com"}` });
    }

    let isMatch = false;
    if (user.matchPassword) isMatch = await user.matchPassword(password);
    else isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) return res.status(400).json({ message: "Invalid email or password" });

    cleanResponse(req, res, {
      _id: user._id, name: user.name, nameAr: user.nameAr, email: user.email, 
      role: user.role, photo: user.photo, permissions: user.permissions, 
      token: generateToken(user._id, rememberMe), studentClass: user.studentClass,
      academicLevel: user.academicLevel, teachingClasses: user.teachingClasses, 
      teachingPhases: user.teachingPhases, gameStats: user.gameStats || {} 
    });
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const register = async (req, res) => {
  try {
    const { name, email, password, schoolName, schoolAddress, schoolPhone, subscriptionPlanId } = req.body;
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: "User already exists" });

    let subData = { status: 'Active' };
    if (subscriptionPlanId) {
        const settings = await SaaSSettings.findOne();
        const plan = settings?.plans.find(p => p._id.toString() === subscriptionPlanId);
        if (plan) {
            const startDate = new Date();
            const endDate = new Date();
            endDate.setMonth(endDate.getMonth() + plan.durationMonths);
            subData = { planName: plan.name, price: plan.price, startDate, endDate, status: 'Active' };
        }
    }

    const user = await User.create({ name, email, password, role: "director", schoolName, schoolAddress, schoolPhone, subscription: subData, isActive: true });

    if (user) {
      await Log.create({ action: "Registered New School", actorName: req.user ? req.user.name : "Super Admin", actorRole: "superAdmin", schoolId: user._id, details: `Created school: ${schoolName}` });
      cleanResponse(req, res, { message: "✅ Registered Successfully!", user: { _id: user._id, name: user.name, email: user.email, role: user.role, token: generateToken(user._id) }});
    } else { res.status(400).json({ message: "Invalid user data" }); }
  } catch (error) { res.status(500).json({ message: "Server Error: " + error.message }); }
};

const getSchools = async (req, res) => {
  try {
    const schools = await User.find({ role: "director" }).select("-password").sort({ createdAt: -1 });
    cleanResponse(req, res, schools);
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const sendBroadcast = async (req, res) => {
  try {
    const { title, message, target, targetEmail } = req.body; 
    const newNotification = await Notification.create({ title, message, targetAudience: target || "all", targetEmail: target === "specific" ? targetEmail : null, type: "info" });
    res.status(201).json({ message: "Broadcast sent successfully!", notification: newNotification });
  } catch (error) { res.status(500).json({ message: "Failed to send broadcast" }); }
};

const toggleUserStatus = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });

    if (user.isActive === undefined) user.isActive = true;
    user.isActive = !user.isActive;
    user.subscription = { ...user.subscription, status: user.isActive ? "Active" : "Suspended" };
    await user.save();
    res.json({ message: "Status updated", isActive: user.isActive });
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const getLogs = async (req, res) => {
  try {
    let query = {};
    if (req.user && req.user.role === 'superAdmin') query = {}; 
    else {
        const targetSchoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;
        query = { schoolId: targetSchoolId, actorRole: { $ne: 'superAdmin' } };
    }
    const logs = await Log.find(query).sort({ createdAt: -1 }).limit(50);
    res.json(logs);
  } catch (error) { res.status(500).json({ message: "Error fetching logs" }); }
};

const getSaaSSettings = async (req, res) => {
    try {
        const settings = await SaaSSettings.findOne();
        if (!settings) return res.json({ plans: [] });
        cleanResponse(req, res, settings);
    } catch (error) { res.status(500).json({ message: "Error fetching settings" }); }
};

const updateSaaSSettings = async (req, res) => {
    try {
        const { plans } = req.body;
        const settings = await SaaSSettings.findOneAndUpdate({}, { plans }, { new: true, upsert: true });
        cleanResponse(req, res, settings);
    } catch (error) { res.status(500).json({ message: "Error updating settings" }); }
};

const deleteSchool = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "School not found" });
    if (user.role === 'superAdmin') return res.status(400).json({ message: "Cannot delete Super Admin" });
    await user.deleteOne(); 
    res.json({ message: "School deleted successfully" });
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const requestPasswordReset = async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(404).json({ message: "No account found." });

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        await User.findByIdAndUpdate(user._id, { $set: { resetPasswordOtp: String(otp), resetPasswordExpires: Date.now() + 10 * 60 * 1000 } }, { strict: false });

        try {
            await transporter.sendMail({
                from: process.env.EMAIL_USER || 'ERP System', to: user.email,
                subject: "Password Reset", html: `<h3>Reset Your Password</h3><p>Code: <b>${otp}</b></p>`
            });
            res.json({ message: "Reset code sent." });
        } catch (err) { res.json({ message: "OTP Generated! (Check node console)." }); }
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const verifyResetOtp = async (req, res) => {
    try {
        const { email, otp } = req.body;
        const user = await User.findOne({ email }).lean();
        if (!user) return res.status(404).json({ message: "User not found." });
        if (String(user.resetPasswordOtp).trim() !== String(otp).trim()) return res.status(400).json({ message: "Invalid code." });
        res.json({ message: "Code verified." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const resetPassword = async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;
        const user = await User.findOne({ email }).lean();
        if (!user || String(user.resetPasswordOtp).trim() !== String(otp).trim()) return res.status(400).json({ message: "Invalid." });

        const salt = await bcrypt.genSalt(10);
        await User.findByIdAndUpdate(user._id, { $set: { password: await bcrypt.hash(newPassword, salt) }, $unset: { resetPasswordOtp: 1, resetPasswordExpires: 1 } }, { strict: false });
        res.json({ message: "Password reset successfully." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

module.exports = { login, register, getSchools, sendBroadcast, toggleUserStatus, getLogs, getSaaSSettings, getPublicSaaSSettings, updateSaaSSettings, deleteSchool, requestPasswordReset, verifyResetOtp, resetPassword };