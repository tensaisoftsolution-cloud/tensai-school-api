const User = require("../models/User");
const SaaSSettings = require("../models/SaaSSettings"); 
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Notification = require("../models/Notification"); 
const Log = require("../models/Log");
const nodemailer = require('nodemailer');
const sendEmail = require('../utils/sendEmail'); // 🌟 IMPORTED OUR BULLETPROOF SENDER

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

// 🌟 PATH EXTRACTOR: Keeps logo links perfectly formatted
const extractUploadPath = (absolutePath) => {
    if (!absolutePath) return "";
    const normalized = absolutePath.replace(/\\/g, '/');
    const uploadIndex = normalized.indexOf('uploads/');
    return uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;
};

// 🌟 PUBLIC SAAS FETCHER FOR LOGIN/GUEST PAGES
const getPublicSaaSSettings = async (req, res) => {
    try {
        const settings = await SaaSSettings.findOne();
        res.json({
            platformName: settings?.platformName || "Tensai School ERP",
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
    let planNameForEmail = 'Forfait Personnalisé';
    let planPriceForEmail = 0;
    let planDurationForEmail = 12;

    if (subscriptionPlanId) {
        const settings = await SaaSSettings.findOne();
        const plan = settings?.plans.find(p => p._id.toString() === subscriptionPlanId);
        if (plan) {
            const startDate = new Date();
            const endDate = new Date();
            endDate.setMonth(endDate.getMonth() + plan.durationMonths);
            subData = { planName: plan.name, price: plan.price, startDate, endDate, status: 'Active' };
            
            planNameForEmail = plan.name;
            planPriceForEmail = plan.price;
            planDurationForEmail = plan.durationMonths;
        }
    }

    // 🌟 Ensure the School Logo is captured during Auth Registration!
    let schoolLogoPath = "";
    if (req.file) {
      schoolLogoPath = extractUploadPath(req.file.path);
    } else if (req.body.schoolLogo) {
      schoolLogoPath = extractUploadPath(req.body.schoolLogo);
    }

    const user = await User.create({
      name, email, password, role: "director", schoolName, schoolAddress, schoolPhone, subscription: subData, isActive: true,
      schoolLogo: schoolLogoPath
    });

    if (user) {
      await Log.create({ action: "Registered New School", actorName: req.user ? req.user.name : "Super Admin", actorRole: "superAdmin", schoolId: user._id, details: `Created school: ${schoolName} (${email})` });
      
      // 🌟 AUTOMATED FRENCH INVOICE EMAIL ENGINE (Timeout method perfectly copied from staffController)
      if (email && email.includes('@')) {
          setTimeout(async () => {
              try {
                  const saas = await SaaSSettings.findOne({}) || {};
                  const mainOffice = saas.offices && saas.offices.length > 0 ? saas.offices[0] : {};
                  const getFullUrl = (p) => p ? `https://type-tensai-school-api-staging.onrender.com/api/${p.replace(/\\/g, "/")}` : '';
                  
                  const logoUrl = getFullUrl(saas.platformLogo);
                  const stampUrl = getFullUrl(saas.electronicStamp);
                  const sigUrl = getFullUrl(saas.electronicSignature);
                  
                  const emailHtml = `
                  <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 750px; margin: auto; background-color: #f8fafc; padding: 20px; color: #334155;">
                      <div style="text-align: center; padding: 30px; background-color: #ffffff; border-radius: 12px 12px 0 0; border-bottom: 4px solid ${saas.platformColor || '#2563eb'};">
                          ${logoUrl ? `<img src="${logoUrl}" style="max-height: 70px;" alt="Logo" />` : `<h1 style="color: ${saas.platformColor || '#2563eb'}; margin: 0;">${saas.platformName || 'Tensai ERP'}</h1>`}
                      </div>
                      <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 12px 12px; margin-bottom: 20px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                          <h2 style="color: #0f172a; margin-top: 0;">Bienvenue sur ${saas.platformName || 'Tensai ERP'}</h2>
                          <p style="font-size: 16px;">Cher(e) Directeur/Directrice <strong>${name}</strong>,</p>
                          <p style="font-size: 16px;">Votre établissement <strong>${schoolName}</strong> a été enregistré avec succès. Voici vos identifiants de connexion exclusifs :</p>
                          <div style="background-color: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0; text-align: center; border: 1px solid #e2e8f0;">
                              <p style="margin: 0 0 10px 0; font-size: 16px;"><strong>Email de connexion :</strong> <span style="color: #2563eb;">${email}</span></p>
                              <p style="margin: 0; font-size: 16px;"><strong>Mot de passe :</strong> <span style="font-family: monospace; background-color: #e2e8f0; padding: 6px 12px; border-radius: 6px; font-weight: bold; letter-spacing: 2px;">${password}</span></p>
                          </div>
                      </div>
                      <div style="background-color: #ffffff; padding: 40px; border-radius: 12px; position: relative; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); border: 1px solid #cbd5e1;">
                          ${logoUrl ? `<img src="${logoUrl}" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); opacity: 0.04; width: 80%; max-width: 400px; pointer-events: none;" alt="" />` : ''}
                          <div style="position: relative; z-index: 10;">
                              <div style="text-align: center; border-bottom: 2px dashed #e2e8f0; padding-bottom: 20px; margin-bottom: 30px;">
                                  <h1 style="margin: 0; color: #0f172a; font-size: 24px; text-transform: uppercase; letter-spacing: 1px;">Facture d'Abonnement</h1>
                                  <p style="margin: 10px 0 0 0; color: #475569; font-size: 11px; line-height: 1.6;">
                                      <strong>RC:</strong> ${saas.registerCommerceNumber || '-'} &nbsp;|&nbsp; <strong>NIF:</strong> ${saas.nifNumber || '-'} &nbsp;|&nbsp; <strong>NIS:</strong> ${saas.nisNumber || '-'} &nbsp;|&nbsp; <strong>Art:</strong> ${saas.articleNumber || '-'}<br/>
                                      <strong>Compte Bancaire:</strong> ${saas.bankAccount || '-'} &nbsp;|&nbsp; <strong>CCP:</strong> ${saas.ccpAccount || '-'} &nbsp;|&nbsp; <strong>BaridiMob:</strong> ${saas.baridiNumber || '-'}
                                  </p>
                              </div>
                              <table style="width: 100%; border-collapse: collapse; margin-bottom: 40px; font-size: 15px;">
                                  <thead>
                                      <tr style="background-color: #f8fafc; border-bottom: 2px solid #cbd5e1;">
                                          <th style="padding: 15px; text-align: left; color: #475569;">Description du Forfait</th>
                                          <th style="padding: 15px; text-align: center; color: #475569;">Durée</th>
                                          <th style="padding: 15px; text-align: right; color: #475569;">Montant (DA)</th>
                                      </tr>
                                  </thead>
                                  <tbody>
                                      <tr>
                                          <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #0f172a;">${planNameForEmail}</td>
                                          <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; text-align: center;">${planDurationForEmail} Mois</td>
                                          <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #0f172a; font-size: 18px;">${planPriceForEmail ? Number(planPriceForEmail).toLocaleString() : 0}</td>
                                      </tr>
                                  </tbody>
                              </table>
                              <div style="display: flex; justify-content: flex-end;">
                                  <div style="text-align: center; width: 280px;">
                                      <p style="margin: 0 0 15px 0; font-weight: bold; color: #475569; font-size: 13px; text-transform: uppercase;">Cachet et Signature</p>
                                      <div style="display: flex; justify-content: center; align-items: center; gap: 15px;">
                                          ${stampUrl ? `<img src="${stampUrl}" style="max-width: 100px; max-height: 100px; object-fit: contain;" alt="Stamp" />` : ''}
                                          ${sigUrl ? `<img src="${sigUrl}" style="max-width: 140px; max-height: 80px; object-fit: contain;" alt="Signature" />` : ''}
                                      </div>
                                  </div>
                              </div>
                          </div>
                      </div>
                      <div style="text-align: center; padding: 30px 20px; color: #64748b; font-size: 13px;">
                          <a href="https://type-tensai-school-api-staging.onrender.com" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 14px 35px; border-radius: 8px; font-weight: bold; font-size: 16px; margin-bottom: 25px;">Accéder à la plateforme</a>
                          <p style="margin: 5px 0;"><strong>${saas.platformName || 'Tensai ERP'}</strong></p>
                          <p style="margin: 5px 0;">📍 ${mainOffice.address || '-'} - ${mainOffice.wilaya || '-'}</p>
                          <p style="margin: 5px 0;">📞 ${mainOffice.mobile || mainOffice.whatsapp || '-'} &nbsp;|&nbsp; ✉️ support@tensai-erp.com</p>
                      </div>
                  </div>
                  `;

                  await sendEmail({
                      email: email.trim(),
                      subject: `Bienvenue sur ${saas.platformName || 'Tensai ERP'} - Facture d'Abonnement`,
                      html: emailHtml
                  });
                  console.log("✅ School Registration Email Sent!");
              } catch (e) {
                  console.error("❌ School Email Failed:", e);
              }
          }, 1000);
      }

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

const getSaaSSettings = async (req, res) => {
    try {
        const settings = await SaaSSettings.findOne();
        res.json(settings || { plans: [] });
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