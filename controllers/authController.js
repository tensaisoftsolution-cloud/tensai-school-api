const User = require("../models/User");
const SaaSSettings = require("../models/SaaSSettings"); 
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Notification = require("../models/Notification"); 
const Log = require("../models/Log");
const nodemailer = require('nodemailer');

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

// 🌟 NEW: PUBLIC SAAS FETCHER FOR LOGIN/GUEST PAGES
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

      
      if (email && email.includes('@')) {
          setTimeout(async () => {
              try {
                  const saas = await SaaSSettings.findOne({}) || {};
                  const mainOffice = saas.offices && saas.offices.length > 0 ? saas.offices[0] : {};
                  const supportEmail = saas.supportEmail || mainOffice.email || 'support@tensai-erp.com';
                  
                  const doc = new PDFDocument({ size: 'A4', margin: 50 });
                  const buffers = [];
                  doc.on('data', buffers.push.bind(buffers));
                  doc.on('end', async () => {
                      const pdfData = Buffer.concat(buffers);
                      const getFullUrl = (p) => p ? `https://tensai-school-api.onrender.com/api/${p.replace(/\\/g, "/")}` : '';
                      const logoUrl = getFullUrl(saas.platformLogo);

                      const emailHtml = `
                      <div style="font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; max-width: 600px; margin: auto; background-color: #f8fafc; padding: 20px; color: #334155;">
                          <div style="text-align: center; padding: 30px; background-color: #ffffff; border-radius: 12px 12px 0 0; border-bottom: 4px solid ${saas.platformColor || '#2563eb'};">
                              ${logoUrl ? `<img src="${logoUrl}" style="max-height: 60px;" alt="Logo" />` : `<h1 style="color: ${saas.platformColor || '#2563eb'}; margin: 0;">${saas.platformName || 'Tensai ERP'}</h1>`}
                          </div>
                          <div style="background-color: #ffffff; padding: 40px; border-radius: 0 0 12px 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
                              <h2 style="color: #0f172a; margin-top: 0; font-size: 22px;">Bienvenue sur ${saas.platformName || 'Tensai ERP'}</h2>
                              <p style="font-size: 15px; line-height: 1.6;">Cher(e) Directeur/Directrice <strong>${name}</strong>,</p>
                              <p style="font-size: 15px; line-height: 1.6;">Votre établissement <strong>${schoolName}</strong> a été activé avec succès sur notre plateforme.</p>
                              
                              <div style="background-color: #f1f5f9; padding: 20px; border-radius: 8px; margin: 25px 0; text-align: center; border: 1px solid #e2e8f0;">
                                  <p style="margin: 0 0 8px 0; font-size: 14px; text-transform: uppercase; letter-spacing: 1px; color: #64748b;">Vos Identifiants d'Accès</p>
                                  <p style="margin: 0 0 10px 0; font-size: 16px;"><strong>Email :</strong> <span style="color: #2563eb;">${email}</span></p>
                                  <p style="margin: 0; font-size: 16px;"><strong>Mot de passe :</strong> <span style="font-family: monospace; background-color: #e2e8f0; padding: 6px 12px; border-radius: 6px; font-weight: bold; letter-spacing: 2px;">${password}</span></p>
                              </div>

                              <div style="background-color: #eff6ff; padding: 15px; border-radius: 8px; border-left: 4px solid #3b82f6; margin-bottom: 25px;">
                                  <p style="margin: 0; color: #1e3a8a; font-size: 14px;">📄 <strong>Facture d'Abonnement :</strong> Veuillez trouver en pièce jointe la facture officielle de votre souscription au format PDF.</p>
                              </div>
                              
                              <div style="text-align: center; margin-top: 30px;">
                                  <a href="https://tensai-school-api.onrender.com" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 14px 35px; border-radius: 8px; font-weight: bold; font-size: 15px;">Accéder à la Plateforme</a>
                              </div>
                          </div>
                          <div style="text-align: center; padding: 20px; color: #94a3b8; font-size: 12px;">
                              <p style="margin: 5px 0;">📍 ${mainOffice.address || '-'} - ${mainOffice.wilaya || '-'}</p>
                              <p style="margin: 5px 0;">📞 ${mainOffice.mobile || mainOffice.whatsapp || '-'} &nbsp;|&nbsp; ✉️ ${supportEmail}</p>
                              <p style="margin: 15px 0 0 0;">&copy; ${new Date().getFullYear()} ${saas.platformName || 'Tensai ERP'}. Tous droits réservés.</p>
                          </div>
                      </div>
                      `;

                      await sendEmail({
                          email: email.trim(),
                          subject: `Bienvenue sur ${saas.platformName || 'Tensai ERP'} - Facture et Identifiants`,
                          html: emailHtml,
                          attachments: [{
                              filename: `Facture_${schoolName.replace(/\s+/g, '_')}.pdf`,
                              content: pdfData,
                              contentType: 'application/pdf'
                          }]
                      });
                  });

                  const safeDrawImage = (imgPath, x, y, options) => {
                      if (imgPath && fs.existsSync(imgPath)) {
                          try { doc.image(imgPath, x, y, options); } catch(e){}
                      }
                  };

                  const saasLogoPath = saas.platformLogo ? path.join(__dirname, '../', saas.platformLogo) : null;
                  const localSchoolLogo = schoolLogoPath ? path.join(__dirname, '../', schoolLogoPath) : null;

                  if (saasLogoPath && fs.existsSync(saasLogoPath)) {
                      doc.save();
                      doc.opacity(0.12);
                      doc.image(saasLogoPath, 147, 380, { width: 300 });
                      doc.restore();
                  }

                  let leftY = 50;
                  if (saasLogoPath && fs.existsSync(saasLogoPath)) {
                      safeDrawImage(saasLogoPath, 50, leftY, { height: 45 });
                      leftY += 55;
                  }
                  doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f172a').text(saas.platformName || 'Tensai ERP', 50, leftY);
                  doc.font('Helvetica').fontSize(9).fillColor('#475569')
                     .text(`RC: ${saas.registerCommerceNumber || '-'}`, 50, doc.y + 4)
                     .text(`NIF: ${saas.nifNumber || '-'}`, 50, doc.y + 2)
                     .text(`NIS: ${saas.nisNumber || '-'}`, 50, doc.y + 2)
                     .text(`Art: ${saas.articleNumber || '-'}`, 50, doc.y + 2);

                  let rightY = 50;
                  if (localSchoolLogo && fs.existsSync(localSchoolLogo)) {
                      safeDrawImage(localSchoolLogo, 445, rightY, { fit: [100, 45], align: 'right' });
                      rightY += 55;
                  }
                  doc.font('Helvetica-Bold').fontSize(10).fillColor('#3b82f6').text('Facturé à:', 250, rightY, { align: 'right', width: 295 });
                  doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f172a').text(schoolName, 250, doc.y + 4, { align: 'right', width: 295 });
                  doc.font('Helvetica').fontSize(10).fillColor('#475569')
                     .text(`Directeur: ${name}`, 250, doc.y + 3, { align: 'right', width: 295 })
                     .text(`Email: ${email}`, 250, doc.y + 2, { align: 'right', width: 295 })
                     .text(`Wilaya: ${schoolWilaya || '-'}`, 250, doc.y + 2, { align: 'right', width: 295 });

                  doc.moveDown(2);
                  let lineY = Math.max(doc.y, 175); 
                  doc.moveTo(50, lineY).lineTo(545, lineY).lineWidth(2).strokeColor('#3b82f6').stroke();
                  doc.moveTo(50, lineY + 3).lineTo(545, lineY + 3).lineWidth(0.5).strokeColor('#e2e8f0').stroke();

                  doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f172a').text('FACTURE D\'ABONNEMENT', 50, lineY + 25, { align: 'center', letterSpacing: 2 });
                  doc.font('Helvetica').fontSize(10).fillColor('#64748b')
                     .text(`Date: ${new Date().toLocaleDateString('fr-FR')}`, 50, doc.y + 8, { align: 'center' })
                     .text(`N°: INV-${Math.floor(100000 + Math.random() * 900000)}`, 50, doc.y + 3, { align: 'center' });

                  doc.moveDown(3);
                  const tableTop = doc.y;
                  doc.rect(50, tableTop, 495, 35).fillAndStroke('#0f172a', '#0f172a');
                  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(11);
                  doc.text('Description du Forfait', 65, tableTop + 12);
                  doc.text('Durée', 300, tableTop + 12, { width: 100, align: 'center' });
                  doc.text('Montant (DA)', 400, tableTop + 12, { width: 130, align: 'right' });

                  const rowTop = tableTop + 35;
                  doc.rect(50, rowTop, 495, 45).fillAndStroke('#f8fafc', '#e2e8f0');
                  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(11);
                  doc.text(planNameForEmail || 'Forfait Personnalisé', 65, rowTop + 16);
                  doc.font('Helvetica').text(`${planDurationForEmail || 12} Mois`, 300, rowTop + 16, { width: 100, align: 'center' });
                  doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(13).text(`${Number(planPriceForEmail || 0).toLocaleString()} DA`, 400, rowTop + 15, { width: 130, align: 'right' });

                  doc.moveDown(4);
                  const signY = doc.y;
                  doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Cachet et Signature:', 350, signY, { width: 195, align: 'center' });
                  const stampPath = saas.electronicStamp ? path.join(__dirname, '../', saas.electronicStamp) : null;
                  const sigPath = saas.electronicSignature ? path.join(__dirname, '../', saas.electronicSignature) : null;
                  if (stampPath) safeDrawImage(stampPath, 400, signY + 15, { width: 80 });
                  if (sigPath) safeDrawImage(sigPath, 415, signY + 25, { width: 110 });

                  const footerY = 730; 
                  doc.moveTo(50, footerY - 15).lineTo(545, footerY - 15).lineWidth(1).strokeColor('#e2e8f0').stroke();
                  
                  doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Contact & Support', 50, footerY);
                  doc.font('Helvetica').fillColor('#475569')
                     .text(`${mainOffice.address || 'Siège Social'} - ${mainOffice.wilaya || 'Algérie'}`, 50, footerY + 15)
                     .text(`Tel: ${mainOffice.mobile || mainOffice.whatsapp || '-'}`, 50, footerY + 28)
                     .text(`Email: ${supportEmail}`, 50, footerY + 41);

                  doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Coordonnées Bancaires', 250, footerY, { width: 295, align: 'right' });
                  doc.font('Helvetica').fillColor('#475569')
                     .text(`Banque (RIB): ${saas.bankAccount || '-'}`, 250, footerY + 15, { width: 295, align: 'right' })
                     .text(`Compte CCP: ${saas.ccpAccount || '-'}`, 250, footerY + 28, { width: 295, align: 'right' })
                     .text(`BaridiMob: ${saas.baridiNumber || '-'}`, 250, footerY + 41, { width: 295, align: 'right' });

                  doc.end();
              } catch (e) {
                  console.error("❌ PDF Generation Failed:", e);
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

// 🌟 THE ULTIMATE SAAS SETTINGS FIX
const updateSaaSSettings = async (req, res) => {
    try {
        // 1. Grab any text fields sent in the FormData
        let updateData = { ...req.body };

        // 2. Handle single file upload (just in case)
        if (req.file) {
            if (req.file.fieldname === 'logo' || req.file.fieldname === 'platformLogo') updateData.platformLogo = req.file.path.replace(/\\/g, '/');
            if (req.file.fieldname === 'stamp' || req.file.fieldname === 'electronicStamp') updateData.electronicStamp = req.file.path.replace(/\\/g, '/');
            if (req.file.fieldname === 'signature' || req.file.fieldname === 'electronicSignature') updateData.electronicSignature = req.file.path.replace(/\\/g, '/');
        }
        
        // 3. Handle multiple files upload (multer .fields())
        if (req.files) {
            if (req.files.logo && req.files.logo.length > 0) updateData.platformLogo = req.files.logo[0].path.replace(/\\/g, '/');
            if (req.files.platformLogo && req.files.platformLogo.length > 0) updateData.platformLogo = req.files.platformLogo[0].path.replace(/\\/g, '/');
            if (req.files.stamp && req.files.stamp.length > 0) updateData.electronicStamp = req.files.stamp[0].path.replace(/\\/g, '/');
            if (req.files.electronicStamp && req.files.electronicStamp.length > 0) updateData.electronicStamp = req.files.electronicStamp[0].path.replace(/\\/g, '/');
            if (req.files.signature && req.files.signature.length > 0) updateData.electronicSignature = req.files.signature[0].path.replace(/\\/g, '/');
            if (req.files.electronicSignature && req.files.electronicSignature.length > 0) updateData.electronicSignature = req.files.electronicSignature[0].path.replace(/\\/g, '/');
        }

        // 4. Safely parse JSON strings (FormData ruins Arrays)
        if (updateData.plans && typeof updateData.plans === 'string') {
            try { updateData.plans = JSON.parse(updateData.plans); } catch(e) {}
        }
        if (updateData.offices && typeof updateData.offices === 'string') {
            try { updateData.offices = JSON.parse(updateData.offices); } catch(e) {}
        }

        // 5. Update the Database!
        const settings = await SaaSSettings.findOneAndUpdate(
            {}, 
            { $set: updateData }, 
            { new: true, upsert: true }
        );

        res.json(settings);
    } catch (error) { 
        // 🌟 NO MORE HIDING: Explicitly log the error to Render!
        console.error("🔥 CRITICAL SAAS SETTINGS ERROR:", error);
        res.status(500).json({ message: "Error updating settings", error: error.message }); 
    }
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