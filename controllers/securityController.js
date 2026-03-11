const User = require('../models/User');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const SaaSSettings = require('../models/SaaSSettings'); // 🌟 IMPORT SAAS SETTINGS

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { 
        user: process.env.EMAIL_USER, 
        pass: process.env.EMAIL_PASS 
    }
});

const COOLDOWN_PERIOD = 24 * 60 * 60 * 1000;

// 🌟 THE PRO HTML EMAIL ENGINE
const generateEmailTemplate = (otp, type, saas) => {
    const platformName = saas?.platformName || "Tensai School ERP";
    const platformColor = saas?.platformColor || "#4f46e5";
    // Construct the absolute image URL if a logo exists
    const logoUrl = saas?.platformLogo 
        ? `https://type-tensai-school-api-staging.onrender.com/api/${saas.platformLogo.replace(/\\/g, '/').replace(/^\/+/, '')}`
        : "https://ui-avatars.com/api/?name=Tensai&background=4f46e5&color=fff";

    const title = type === 'verify' ? 'Email Verification Code' : 'Authorize Email Change';
    const message = type === 'verify' 
        ? 'We received a request to verify your email address. Please use the verification code below to complete the process.'
        : 'We received a request to change the email address linked to your account. Please use the verification code below to authorize this change.';

    return `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f3f4f6; margin: 0; padding: 40px 0;">
        <div style="max-w: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px rgba(0,0,0,0.05);">
            
            <div style="background-color: ${platformColor}; padding: 30px 20px; text-align: center;">
                <img src="${logoUrl}" alt="${platformName}" style="max-height: 60px; margin-bottom: 15px; border-radius: 8px; object-fit: contain;">
                <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: 0.5px;">${platformName}</h1>
            </div>

            <div style="padding: 40px 30px; text-align: center;">
                <h2 style="color: #1f2937; font-size: 20px; margin-top: 0; margin-bottom: 15px;">${title}</h2>
                <p style="color: #6b7280; font-size: 16px; line-height: 1.6; margin-bottom: 30px;">${message}</p>

                <div style="background-color: #f8fafc; border: 2px dashed ${platformColor}; border-radius: 12px; padding: 20px; margin: 0 auto; width: fit-content; margin-bottom: 30px;">
                    <span style="font-family: monospace; font-size: 36px; font-weight: 900; letter-spacing: 12px; color: ${platformColor}; display: block; margin-left: 12px;">${otp}</span>
                </div>

                <p style="color: #ef4444; font-size: 14px; font-weight: bold; margin-bottom: 0;">⏳ This code will expire in 10 minutes.</p>
                <p style="color: #9ca3af; font-size: 13px; margin-top: 10px;">If you did not request this action, please ignore this email and ensure your account is secure.</p>
            </div>

            <div style="background-color: #f9fafb; border-top: 1px solid #e5e7eb; padding: 20px; text-align: center;">
                <p style="color: #9ca3af; font-size: 12px; margin: 0;">
                    &copy; ${new Date().getFullYear()} ${platformName}. All rights reserved.<br>
                    This is an automated security message, please do not reply.
                </p>
            </div>
        </div>
    </body>
    </html>
    `;
};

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
            // 🌟 FETCH SAAS SETTINGS & SEND PRO EMAIL
            const saas = await SaaSSettings.findOne({});
            await transporter.sendMail({
                from: `"${saas?.platformName || 'Tensai ERP'}" <${process.env.EMAIL_USER}>`,
                to: user.email,
                subject: `🔒 ${saas?.platformName || 'Tensai ERP'} - Your Verification Code`,
                html: generateEmailTemplate(otp, 'verify', saas) // 🌟 INJECTS THE HTML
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
            // 🌟 FETCH SAAS SETTINGS & SEND PRO EMAIL
            const saas = await SaaSSettings.findOne({});
            await transporter.sendMail({
                from: `"${saas?.platformName || 'Tensai ERP'}" <${process.env.EMAIL_USER}>`,
                to: newEmail,
                subject: `🔒 ${saas?.platformName || 'Tensai ERP'} - Authorize Email Change`,
                html: generateEmailTemplate(otp, 'change', saas) // 🌟 INJECTS THE HTML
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