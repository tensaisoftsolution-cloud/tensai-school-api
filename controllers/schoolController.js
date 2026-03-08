const User = require('../models/User');
const SaaSSettings = require('../models/SaaSSettings'); 
const sendEmail = require('../utils/sendEmail');
const PDFDocument = require('pdfkit'); 
const fs = require('fs');
const path = require('path');
const bcrypt = require("bcryptjs"); 

const extractUploadPath = (absolutePath) => {
    if (!absolutePath) return "";
    const normalized = absolutePath.replace(/\\/g, '/');
    const uploadIndex = normalized.indexOf('uploads/');
    return uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;
};

const getSchools = async (req, res) => {
  try {
    const schools = await User.find({ 
      role: 'director',
      schoolName: { $exists: true, $ne: "" } 
    }).select('-password');
    res.json(schools);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

const createSchool = async (req, res) => {
  // 🌟 FIX: Added schoolWilaya and schoolAddress
  const { name, email, password, schoolName, schoolWilaya, schoolAddress, subscriptionPlan, phone, planName, planPrice, planDuration } = req.body;

  try {
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'Email already exists' });

    const userData = {
      name, email, password, phone, role: 'director', 
      schoolName, schoolWilaya, schoolAddress,
      subscriptionStatus: 'Active',
      permissions: ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access']
    };

    // 🌟 FIX: Using your exact path method that works perfectly!
    if (req.file) {
      userData.schoolLogo = req.file.path.replace(/\\/g, '/');
    } else if (req.body.schoolLogo) {
      userData.schoolLogo = req.body.schoolLogo;
    }

    if (planName) {
        userData.subscription = {
            planName: planName, price: Number(planPrice || 0),
            startDate: new Date(),
            endDate: new Date(new Date().setMonth(new Date().getMonth() + Number(planDuration || 12))),
            status: 'Active'
        };
    }

    const user = new User(userData);
    if (subscriptionPlan) user.set('subscriptionPlan', subscriptionPlan, { strict: false });

    await user.save();

    // 🌟 AUTOMATED EMAIL AND PDF ENGINE 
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
                    const getFullUrl = (p) => p ? `https://type-tensai-school-api-staging.onrender.com/api/${p.replace(/\\/g, "/")}` : '';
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
                                <a href="https://type-tensai-school-api-staging.onrender.com" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 14px 35px; border-radius: 8px; font-weight: bold; font-size: 15px;">Accéder à la Plateforme</a>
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

                // =========================================================
                // 📄 THE PERFECTED ENTERPRISE PDF LAYOUT
                // =========================================================
                const safeDrawImage = (imgPath, x, y, options) => {
                    if (imgPath && fs.existsSync(imgPath)) {
                        try { doc.image(imgPath, x, y, options); } catch(e){}
                    }
                };

                const saasLogoPath = saas.platformLogo ? path.join(__dirname, '../', saas.platformLogo) : null;
                const localSchoolLogo = userData.schoolLogo ? path.join(__dirname, '../', userData.schoolLogo) : null;

                // 💧 1. WATERMARK - MOVED DOWN TO Y=380
                if (saasLogoPath && fs.existsSync(saasLogoPath)) {
                    doc.save();
                    doc.opacity(0.12); 
                    doc.image(saasLogoPath, 147, 380, { width: 300 });
                    doc.restore();
                }

                // 🏢 2. HEADER LEFT: SAAS INFO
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

                // 🏫 3. HEADER RIGHT: CLIENT INFO
                let rightY = 50;
                if (localSchoolLogo && fs.existsSync(localSchoolLogo)) {
                    safeDrawImage(localSchoolLogo, 445, rightY, { width: 100, height: 45, align: 'right' });
                    rightY += 55;
                }
                doc.font('Helvetica-Bold').fontSize(10).fillColor('#3b82f6').text('Facturé à:', 250, rightY, { align: 'right', width: 295 });
                doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f172a').text(schoolName, 250, doc.y + 4, { align: 'right', width: 295 });
                doc.font('Helvetica').fontSize(10).fillColor('#475569')
                   .text(`Directeur: ${name}`, 250, doc.y + 3, { align: 'right', width: 295 })
                   .text(`Email: ${email}`, 250, doc.y + 2, { align: 'right', width: 295 })
                   .text(`Wilaya: ${schoolWilaya || '-'}`, 250, doc.y + 2, { align: 'right', width: 295 });

                // ➖ 4. BEAUTIFUL SEPARATOR LINE
                doc.moveDown(2);
                let lineY = Math.max(doc.y, 175); 
                doc.moveTo(50, lineY).lineTo(545, lineY).lineWidth(2).strokeColor('#3b82f6').stroke();
                doc.moveTo(50, lineY + 3).lineTo(545, lineY + 3).lineWidth(0.5).strokeColor('#e2e8f0').stroke();

                // 🧾 5. INVOICE TITLE
                doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f172a').text('FACTURE D\'ABONNEMENT', 50, lineY + 25, { align: 'center', letterSpacing: 2 });
                doc.font('Helvetica').fontSize(10).fillColor('#64748b')
                   .text(`Date: ${new Date().toLocaleDateString('fr-FR')}`, 50, doc.y + 8, { align: 'center' })
                   .text(`N°: INV-${Math.floor(100000 + Math.random() * 900000)}`, 50, doc.y + 3, { align: 'center' });

                // 📊 6. TABLE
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
                doc.text(planName || 'Forfait Personnalisé', 65, rowTop + 16);
                doc.font('Helvetica').text(`${planDuration || 12} Mois`, 300, rowTop + 16, { width: 100, align: 'center' });
                doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(13).text(`${Number(planPrice || 0).toLocaleString()} DA`, 400, rowTop + 15, { width: 130, align: 'right' });

                // ✍️ 7. STAMP & SIGNATURE
                doc.moveDown(4);
                const signY = doc.y;
                doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Cachet et Signature:', 350, signY, { width: 195, align: 'center' });
                const stampPath = saas.electronicStamp ? path.join(__dirname, '../', saas.electronicStamp) : null;
                const sigPath = saas.electronicSignature ? path.join(__dirname, '../', saas.electronicSignature) : null;
                if (stampPath) safeDrawImage(stampPath, 370, signY + 20, { width: 70 });
                if (sigPath) safeDrawImage(sigPath, 440, signY + 30, { width: 100 });

                // 📞 8. BOTTOM FOOTER SPLIT
                const footerY = 730; 
                doc.moveTo(50, footerY - 15).lineTo(545, footerY - 15).lineWidth(1).strokeColor('#e2e8f0').stroke();
                
                // Left (Contacts)
                doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Contact & Support', 50, footerY);
                doc.font('Helvetica').fillColor('#475569')
                   .text(`${mainOffice.address || 'Siège Social'} - ${mainOffice.wilaya || 'Algérie'}`, 50, footerY + 15)
                   .text(`Tel: ${mainOffice.mobile || mainOffice.whatsapp || '-'}`, 50, footerY + 28)
                   .text(`Email: ${supportEmail}`, 50, footerY + 41);

                // Right (Bank Info)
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

    res.status(201).json(user);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const toggleSchoolStatus = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (user) {
      user.subscriptionStatus = user.subscriptionStatus === 'Active' ? 'Suspended' : 'Active';
      user.permissions = ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access'];
      await user.save();
      res.json({ id: user._id, status: user.subscriptionStatus });
    } else {
      res.status(404).json({ message: 'School not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

const updateSchool = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
        return res.status(404).json({ message: 'School not found' });
    }

    if (req.body.email && req.body.email !== user.email) {
      const userExists = await User.findOne({ email: req.body.email, _id: { $ne: req.params.id } });
      if (userExists) return res.status(400).json({ message: 'Email already exists' });
    }

    const updateData = {
        permissions: ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access']
    };

    if (req.body.name) updateData.name = req.body.name;
    if (req.body.email) updateData.email = req.body.email;
    if (req.body.schoolName) updateData.schoolName = req.body.schoolName;
    if (req.body.schoolWilaya) updateData.schoolWilaya = req.body.schoolWilaya;
    if (req.body.schoolAddress) updateData.schoolAddress = req.body.schoolAddress;
    if (req.body.schoolPhone) updateData.schoolPhone = req.body.schoolPhone;
    if (req.body.phone) updateData.phone = req.body.phone;

    const planId = req.body.subscriptionPlanId || req.body.subscriptionPlan;
    if (planId) {
        updateData.subscriptionPlan = planId;
    }

    if (req.body.planName) {
        const currentSub = user.subscription || {};
        const isNewPlan = currentSub.planName !== req.body.planName;
        
        updateData.subscription = {
            planName: req.body.planName,
            price: Number(req.body.planPrice || 0),
            startDate: isNewPlan ? new Date() : (currentSub.startDate || new Date()),
            endDate: isNewPlan ? new Date(new Date().setMonth(new Date().getMonth() + Number(req.body.planDuration || 12))) : (currentSub.endDate || new Date(new Date().setMonth(new Date().getMonth() + 12))),
            status: currentSub.status || 'Active'
        };
    }

    if (req.body.password && req.body.password.trim() !== '') {
        const salt = await bcrypt.genSalt(10);
        updateData.password = await bcrypt.hash(req.body.password, salt);
    }

    // 🌟 FIX: Your exact path method that works perfectly!
    if (req.file) {
      updateData.schoolLogo = req.file.path.replace(/\\/g, '/');
    } else if (req.body.schoolLogo) {
      updateData.schoolLogo = req.body.schoolLogo;
    }

    const updatedUser = await User.findByIdAndUpdate(
        req.params.id,
        { $set: updateData },
        { new: true, strict: false }
    );

    res.json(updatedUser);

  } catch (error) {
    console.error("Update School Error:", error);
    res.status(400).json({ message: error.message });
  }
};
// 🌟 THE NEW INVOICE DOWNLOADER (Paste this at the bottom before module.exports)
const downloadInvoice = async (req, res) => {
    try {
        const school = await User.findById(req.params.id);
        if (!school) return res.status(404).json({ message: 'School not found' });

        const saas = await SaaSSettings.findOne({}) || {};
        const mainOffice = saas.offices && saas.offices.length > 0 ? saas.offices[0] : {};
        const supportEmail = saas.supportEmail || mainOffice.email || 'support@tensai-erp.com';

        // Set Headers so the browser knows it's receiving a PDF file to download!
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=Facture_${school.schoolName.replace(/\s+/g, '_')}.pdf`);

        const doc = new PDFDocument({ size: 'A4', margin: 50 });
        
        // 🌟 Pipe the PDF directly to the frontend!
        doc.pipe(res);

        // --- THE EXACT SAME PERFECTED PDF LAYOUT ---
        const safeDrawImage = (imgPath, x, y, options) => {
            if (imgPath && fs.existsSync(imgPath)) {
                try { doc.image(imgPath, x, y, options); } catch(e){}
            }
        };

        const saasLogoPath = saas.platformLogo ? path.join(__dirname, '../', saas.platformLogo) : null;
        const localSchoolLogo = school.schoolLogo ? path.join(__dirname, '../', school.schoolLogo) : null;

        if (saasLogoPath && fs.existsSync(saasLogoPath)) {
            doc.save(); doc.opacity(0.12); doc.image(saasLogoPath, 147, 380, { width: 300 }); doc.restore();
        }

        let leftY = 50;
        if (saasLogoPath && fs.existsSync(saasLogoPath)) {
            safeDrawImage(saasLogoPath, 50, leftY, { height: 45 }); leftY += 55;
        }
        doc.font('Helvetica-Bold').fontSize(16).fillColor('#0f172a').text(saas.platformName || 'Tensai ERP', 50, leftY);
        doc.font('Helvetica').fontSize(9).fillColor('#475569')
           .text(`RC: ${saas.registerCommerceNumber || '-'}`, 50, doc.y + 4)
           .text(`NIF: ${saas.nifNumber || '-'}`, 50, doc.y + 2)
           .text(`NIS: ${saas.nisNumber || '-'}`, 50, doc.y + 2)
           .text(`Art: ${saas.articleNumber || '-'}`, 50, doc.y + 2);

        let rightY = 50;
        if (localSchoolLogo && fs.existsSync(localSchoolLogo)) {
            safeDrawImage(localSchoolLogo, 445, rightY, { fit: [100, 45], align: 'right' }); rightY += 55;
        }
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#3b82f6').text('Facturé à:', 250, rightY, { align: 'right', width: 295 });
        doc.font('Helvetica-Bold').fontSize(14).fillColor('#0f172a').text(school.schoolName, 250, doc.y + 4, { align: 'right', width: 295 });
        doc.font('Helvetica').fontSize(10).fillColor('#475569')
           .text(`Directeur: ${school.name}`, 250, doc.y + 3, { align: 'right', width: 295 })
           .text(`Email: ${school.email}`, 250, doc.y + 2, { align: 'right', width: 295 })
           .text(`Wilaya: ${school.schoolWilaya || '-'}`, 250, doc.y + 2, { align: 'right', width: 295 });

        doc.moveDown(2); let lineY = Math.max(doc.y, 175); 
        doc.moveTo(50, lineY).lineTo(545, lineY).lineWidth(2).strokeColor('#3b82f6').stroke();
        doc.moveTo(50, lineY + 3).lineTo(545, lineY + 3).lineWidth(0.5).strokeColor('#e2e8f0').stroke();

        doc.font('Helvetica-Bold').fontSize(22).fillColor('#0f172a').text('FACTURE D\'ABONNEMENT', 50, lineY + 25, { align: 'center', letterSpacing: 2 });
        doc.font('Helvetica').fontSize(10).fillColor('#64748b')
           .text(`Date: ${new Date().toLocaleDateString('fr-FR')}`, 50, doc.y + 8, { align: 'center' })
           .text(`N°: INV-${Math.floor(100000 + Math.random() * 900000)}`, 50, doc.y + 3, { align: 'center' });

        doc.moveDown(3); const tableTop = doc.y;
        doc.rect(50, tableTop, 495, 35).fillAndStroke('#0f172a', '#0f172a');
        doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(11);
        doc.text('Description du Forfait', 65, tableTop + 12);
        doc.text('Durée', 300, tableTop + 12, { width: 100, align: 'center' });
        doc.text('Montant (DA)', 400, tableTop + 12, { width: 130, align: 'right' });

        const rowTop = tableTop + 35;
        doc.rect(50, rowTop, 495, 45).fillAndStroke('#f8fafc', '#e2e8f0');
        doc.fillColor('#334155').font('Helvetica-Bold').fontSize(11);
        
        const planName = school.subscription?.planName || 'Forfait Personnalisé';
        const planPrice = school.subscription?.price || 0;
        let planDuration = 12;
        if (school.subscription?.startDate && school.subscription?.endDate) {
            const start = new Date(school.subscription.startDate);
            const end = new Date(school.subscription.endDate);
            planDuration = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24 * 30)));
        }

        doc.text(planName, 65, rowTop + 16);
        doc.font('Helvetica').text(`${planDuration} Mois`, 300, rowTop + 16, { width: 100, align: 'center' });
        doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(13).text(`${Number(planPrice).toLocaleString()} DA`, 400, rowTop + 15, { width: 130, align: 'right' });

        doc.moveDown(4); const signY = doc.y;
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('Cachet et Signature:', 350, signY, { width: 195, align: 'center' });
        const stampPath = saas.electronicStamp ? path.join(__dirname, '../', saas.electronicStamp) : null;
        const sigPath = saas.electronicSignature ? path.join(__dirname, '../', saas.electronicSignature) : null;
        if (stampPath) safeDrawImage(stampPath, 400, signY + 15, { width: 80 });
        if (sigPath) safeDrawImage(sigPath, 415, signY + 25, { width: 110 });

        const footerY = 730; doc.moveTo(50, footerY - 15).lineTo(545, footerY - 15).lineWidth(1).strokeColor('#e2e8f0').stroke();
        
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
    } catch (error) {
        console.error("Invoice Download Error:", error);
        if (!res.headersSent) res.status(500).json({ message: 'Server Error' });
    }
};

// 🌟 Make sure you update the export at the very bottom of schoolController.js!
module.exports = { getSchools, createSchool, toggleSchoolStatus, updateSchool, downloadInvoice };
