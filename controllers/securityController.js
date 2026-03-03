const User = require('../models/User');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { 
        user: process.env.EMAIL_USER, 
        pass: process.env.EMAIL_PASS 
    }
});

const COOLDOWN_PERIOD = 24 * 60 * 60 * 1000;

// 🌟 FIX: Added 'email' and 'isCurrentEmailVerified' to the response
const getSecurityStatus = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('lastPasswordChange lastEmailChange email isCurrentEmailVerified');
        res.json(user);
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const changePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ message: "User not found" });

        if (user.lastPasswordChange && Date.now() < new Date(user.lastPasswordChange).getTime() + COOLDOWN_PERIOD) {
            return res.status(400).json({ message: "Security Lock: Password can only be changed once every 24 hours." });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) return res.status(400).json({ message: "Incorrect current password." });

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(newPassword, salt);

        await User.findByIdAndUpdate(user._id, {
            password: hashedPassword,
            lastPasswordChange: Date.now()
        }, { strict: false });

        res.json({ message: "Password updated successfully! Vault locked for 24 hours." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

// ===============================================
// 🌟 PATH 1: VERIFY CURRENT EMAIL ONLY
// ===============================================
const requestCurrentOtp = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).lean();
        if (!user) return res.status(404).json({ message: "User not found" });
        if (user.isCurrentEmailVerified) return res.status(400).json({ message: "Email is already verified." });

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        
        await User.findByIdAndUpdate(user._id, {
            $set: { currentEmailOtp: String(otp), currentEmailOtpExpires: Date.now() + 10 * 60 * 1000 }
        }, { strict: false });

        try {
            await transporter.sendMail({
                from: process.env.EMAIL_USER || 'ERP System', to: user.email,
                subject: "Verify Your Email",
                html: `<h3>Email Verification</h3><p>Your verification code is: <b>${otp}</b></p>`
            });
            res.json({ message: "Verification code sent to your email." });
        } catch (err) {
            console.log(`\n🛡️ PATH 1 (VERIFY CURRENT) OTP FOR ${user.email}: [ ${otp} ]\n`);
            res.json({ message: "OTP Generated! (Check node console)." });
        }
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const verifyCurrentOtp = async (req, res) => {
    try {
        const { otp } = req.body;
        const user = await User.findById(req.user._id).lean(); 
        if (!user) return res.status(404).json({ message: "User not found" });

        const dbOtp = user.currentEmailOtp ? String(user.currentEmailOtp).trim() : null;
        const inputOtp = otp ? String(otp).trim() : null;

        if (!dbOtp || dbOtp !== inputOtp) return res.status(400).json({ message: "Invalid code. Please check your OTP and try again." });
        if (new Date(user.currentEmailOtpExpires).getTime() < Date.now()) return res.status(400).json({ message: "Code has expired." });

        await User.findByIdAndUpdate(user._id, {
            $set: { isCurrentEmailVerified: true },
            $unset: { currentEmailOtp: 1, currentEmailOtpExpires: 1 } 
        }, { strict: false });

        res.json({ message: "Success! Your email is now verified." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

// ===============================================
// 🌟 PATH 2: CHANGE EMAIL (INDEPENDENT)
// ===============================================
const requestNewOtp = async (req, res) => {
    try {
        const { newEmail } = req.body;
        const user = await User.findById(req.user._id).lean();
        if (!user) return res.status(404).json({ message: "User not found" });

        if (user.lastEmailChange && Date.now() < new Date(user.lastEmailChange).getTime() + COOLDOWN_PERIOD) {
            return res.status(400).json({ message: "Security Lock: Email can only be changed once every 24 hours." });
        }

        const emailExists = await User.findOne({ email: newEmail });
        if (emailExists) return res.status(400).json({ message: "Email is already registered." });

        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        
        await User.findByIdAndUpdate(user._id, {
            $set: { newEmailOtp: String(otp), newEmailOtpExpires: Date.now() + 10 * 60 * 1000, pendingNewEmail: newEmail }
        }, { strict: false });

        try {
            await transporter.sendMail({
                from: process.env.EMAIL_USER || 'ERP System', to: newEmail,
                subject: "Verify New Email",
                html: `<h3>Verify Email Address</h3><p>Your code to link this email to your account is: <b>${otp}</b></p>`
            });
            res.json({ message: "Verification code sent to your NEW email." });
        } catch (err) {
            console.log(`\n🛡️ PATH 2 (CHANGE EMAIL) OTP FOR ${newEmail}: [ ${otp} ]\n`);
            res.json({ message: "OTP Generated! (Check node console)." });
        }
    } catch (error) { res.status(500).json({ message: error.message }); }
};

const verifyNewOtp = async (req, res) => {
    try {
        const { otp } = req.body;
        const user = await User.findById(req.user._id).lean();
        if (!user) return res.status(404).json({ message: "User not found" });

        const dbOtp = user.newEmailOtp ? String(user.newEmailOtp).trim() : null;
        const inputOtp = otp ? String(otp).trim() : null;

        if (!dbOtp || dbOtp !== inputOtp) return res.status(400).json({ message: "Invalid code." });
        if (new Date(user.newEmailOtpExpires).getTime() < Date.now()) return res.status(400).json({ message: "Code has expired." });

        const oldEmail = user.email;
        const newEmail = user.pendingNewEmail;

        // 1. Update the Parent
        await User.findByIdAndUpdate(user._id, {
            $set: {
                email: newEmail,
                isCurrentEmailVerified: true, // Auto-verifies the new email
                lastEmailChange: Date.now()
            },
            $unset: { newEmailOtp: 1, newEmailOtpExpires: 1, pendingNewEmail: 1 }
        }, { strict: false });

        // 🌟 2. CASCADING UPDATE: Automatically pull all kids to the new email!
        if (user.role === 'parent') {
            await User.updateMany(
                { parentEmail: oldEmail, role: 'student' },
                { $set: { parentEmail: newEmail, parentId: user._id } },
                { strict: false }
            );
        }

        res.json({ message: "Email successfully updated! Vault locked for 24 hours." });
    } catch (error) { res.status(500).json({ message: error.message }); }
};

module.exports = { getSecurityStatus, changePassword, requestCurrentOtp, verifyCurrentOtp, requestNewOtp, verifyNewOtp };