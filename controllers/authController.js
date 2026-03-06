const User = require("../models/User");
const SaaSSettings = require("../models/SaaSSettings"); 
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Notification = require("../models/Notification"); 
const Log = require("../models/Log");
const nodemailer = require('nodemailer');

// 🌟 THE CHAINSAW SHAPE-SHIFTER (Added to protect the public doors!)
const flattenText = (textObj, defaultText = "") => {
    if (!textObj) return defaultText;
    let current = textObj;
    while (typeof current === 'string' && current.startsWith('{')) {
        try { current = JSON.parse(current); } catch(e) { break; }
    }
    if (typeof current === 'object' && current !== null) {
        return current.en || current.fr || current.ar || defaultText;
    }
    return typeof current === 'string' ? current : defaultText;
};

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER ,
        pass: process.env.EMAIL_PASS 
    }
});

const generateToken = (id, rememberMe = false) => {
  const expiresIn = rememberMe ? "30d" : "1d";
  return jwt.sign({ id }, process.env.JWT_SECRET || "thiqa_fallback_secret", { expiresIn });
};

// 🌟 FIX: FLATTENED FOR LOGIN/GUEST PAGES
const getPublicSaaSSettings = async (req, res) => {
    try {
        const settings = await SaaSSettings.findOne();
        res.json({
            // 👇 The magic shield is here!
            platformName: flattenText(settings?.platformName, "Tensai School ERP"),
            platformColor: settings?.platformColor || "#2563eb",
            platformLogo: settings?.platformLogo || ""
        });
    } catch (error) { 
        res.status(500).json({ message: "Server Error" }); 
    }
};

const login = async (req, res) => {
  try {
    const { email, password, rememberMe } = req.body;
    
    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ message: "Invalid email or password" });

    if (user.isActive === false) {
        const owner = await User.findOne({ role: 'superAdmin' }).select("email phone");
        const supportPhone = owner?.phone || "Support";
        const supportEmail = owner?.email || "admin@system.com";
        return res.status(403).json({ message: `🚫 Account Suspended. Please contact the owner.\n📞 Phone: ${supportPhone}\n✉️ Email: ${supportEmail}` });
    }

    let isMatch = false;
    if (user.matchPassword) isMatch = await user.matchPassword(password);
    else isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) return res.status(400).json({ message: "Invalid email or password" });

   res.json({
      _id: user._id, 
      name: user.name, 
	  nameAr: user.nameAr,
      email: user.email, 
      role: user.role,
	  photo: user.photo,
      permissions: user.permissions, 
      token: generateToken(user._id, rememberMe),
      studentClass: user.studentClass,
      academicLevel: user.academicLevel,
      teachingClasses: user.teachingClasses, 
      teachingPhases: user.teachingPhases, 
      gameStats: user.gameStats || {} 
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

    const user = await User.create({
      name, email, password, role: "director", schoolName, schoolAddress, schoolPhone, subscription: subData, isActive: true
    });

    if (user) {
      await Log.create({ action: "Registered New School", actorName: req.user ? req.user.name : "Super Admin", actorRole: "superAdmin", schoolId: user._id, details: `Created school: ${schoolName} (${email})` });
      res.status(201).json({
        message: "✅ New School Registered Successfully!",
        user: { _id: user._id, name: user.name, email: user.email, role: user.role, permissions: user.permissions, token: generateToken(user._id) },
      });
    } else { res.status(400).json({ message: "Invalid user data" }); }
  } catch (error) { res.status(500).json({ message: "Server Error: " + error.message }); }
};

const getSchools = async (req, res) => {
  try {
    const schools = await User.find({ role: "director" }).select("-password").sort({ createdAt: -1 });
    res.status(200).json(schools);
  } catch (error) { res.status(500).json({ message: "Server Error fetching schools" }); }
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

    await Log.create({ action: user.isActive ? "Activated School" : "Suspended School", actorName: req.user ? req.user.name : "Super Admin", actorRole: "superAdmin", schoolId: user._id, details: `Updated status for: ${user.email}` });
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

// 🌟 FIX: FLATTENED OLD LEGACY ENDPOINT
const getSaaSSettings = async (req, res) => {
    try {
        const settings = await SaaSSettings.findOne();
        if (!settings) return res.json({ plans: [] });
        
        const flat = JSON.parse(JSON.stringify(settings.toObject ? settings.toObject() : settings));
        flat.platformName = flattenText(flat.platformName, "Tensai School ERP");
        
        if (flat.plans && Array.isArray(flat.plans)) {
            flat.plans = flat.plans.map(plan => {
                if (plan.name) plan.name = flattenText(plan.name, "Plan");
                if (plan.features && Array.isArray(plan.features)) {
                    plan.features = plan.features.map(f => flattenText(f, "Feature"));
                }
                return plan;
            });
        }
        res.json(flat);
    } catch (error) { res.status(500).json({ message: "Error fetching settings" }); }
};

const updateSaaSSettings = async (req, res) => {
    try {
        const { plans } = req.body;
        const settings = await SaaSSettings.findOneAndUpdate({}, { plans }, { new: true, upsert: true });
        res.json(settings);
    } catch (error) { res.status(500).json({ message: "Error updating settings" }); }
};

const deleteSchool = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "School not found" });
    if (user.role === 'superAdmin') return res.status(400).json({ message: "Cannot delete Super Admin" });
    await user.deleteOne(); 
    await Log.create({ action: "Deleted School", actorName: req.user ? req.user.name : "Super Admin", actorRole: "superAdmin", details: `Permanently deleted school: ${user.schoolName} (${user.email})` });
    res.json({ message: "School deleted successfully" });
  } catch (error) { res.status(500).json({ message: "Server Error" }); }
};

const requestPasswordReset = async (req, res) => {
    try {
        const { email } = req.body;
        const user = await User.findOne({ email });
        if (!user) return res.status(404).json({ message: "No account found with this email." });

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        
        await User.findByIdAndUpdate(user._id, {
            $set: { resetPasswordOtp: String(otp), resetPasswordExpires: Date.now() + 10 * 60 * 1000 }
        }, { strict: false });

        try {
            await transporter.sendMail({
                from: process.env.EMAIL_USER || 'ERP System', to: user.email,
                subject: "Password Reset Request",
                html: `<h3>Reset Your Password</h3><p>Your 6-digit password reset code is: <b>${otp}</b></p><p>This code expires in 10 minutes.</p>`
            });
            res.json({ message: "Reset code sent to your email." });
        } catch (err) {
            console.log(`\n🛡️ PASSWORD RESET OTP FOR ${user.email}: [ ${otp} ]\n`);
            res.json({ message: "OTP Generated! (Check node console)." });
        }
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const verifyResetOtp = async (req, res) => {
    try {
        const { email, otp } = req.body;
        const user = await User.findOne({ email }).lean();
        if (!user) return res.status(404).json({ message: "User not found." });

        const dbOtp = user.resetPasswordOtp ? String(user.resetPasswordOtp).trim() : null;
        const inputOtp = otp ? String(otp).trim() : null;

        if (!dbOtp || dbOtp !== inputOtp) return res.status(400).json({ message: "Invalid code. Check for spaces." });
        if (new Date(user.resetPasswordExpires).getTime() < Date.now()) return res.status(400).json({ message: "Code has expired." });

        res.json({ message: "Code verified successfully." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const resetPassword = async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;
        const user = await User.findOne({ email }).lean();
        if (!user) return res.status(404).json({ message: "User not found." });

        const dbOtp = user.resetPasswordOtp ? String(user.resetPasswordOtp).trim() : null;
        const inputOtp = otp ? String(otp).trim() : null;

        if (!dbOtp || dbOtp !== inputOtp) return res.status(400).json({ message: "Security error: Invalid code." });
        if (new Date(user.resetPasswordExpires).getTime() < Date.now()) return res.status(400).json({ message: "Code has expired." });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);

        await User.findByIdAndUpdate(user._id, {
            $set: { password: hashedPassword },
            $unset: { resetPasswordOtp: 1, resetPasswordExpires: 1 }
        }, { strict: false });

        res.json({ message: "Password reset successfully! You can now log in." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

module.exports = { login, register, getSchools, sendBroadcast, toggleUserStatus, getLogs, getSaaSSettings, getPublicSaaSSettings, updateSaaSSettings, deleteSchool, requestPasswordReset, verifyResetOtp, resetPassword };