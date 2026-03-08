const User = require('../models/User');
const SaaSSettings = require('../models/SaaSSettings'); 
const sendEmail = require('../utils/sendEmail');
const bcrypt = require("bcryptjs");

// @desc    Get all Schools (Excluding Super Admin/Owner)
// @route   GET /api/schools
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

// @desc    Create a New School (Director)
// @route   POST /api/schools
const createSchool = async (req, res) => {
  const { name, email, password, schoolName, schoolWilaya, subscriptionPlan, phone, planName, planPrice, planDuration } = req.body;

  try {
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'Email already exists' });

    const userData = {
      name,
      email,
      password,
      phone,
      role: 'director', 
      schoolName,
      schoolWilaya,
      subscriptionStatus: 'Active',
      permissions: ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access']
    };

    // 🌟 BUG FIX: The logo wasn't saving on creation because we weren't looking for req.file!
    if (req.file) {
      userData.schoolLogo = req.file.path.replace(/\\/g, '/');
    } else if (req.body.schoolLogo) {
      userData.schoolLogo = req.body.schoolLogo;
    }

    if (planName) {
        userData.subscription = {
            planName: planName,
            price: Number(planPrice || 0),
            startDate: new Date(),
            endDate: new Date(new Date().setMonth(new Date().getMonth() + Number(planDuration || 12))),
            status: 'Active'
        };
    }

    const user = new User(userData);
    if (subscriptionPlan) user.set('subscriptionPlan', subscriptionPlan, { strict: false });

    await user.save();

    // 🌟 AUTOMATED FRENCH INVOICE EMAIL ENGINE (Fire & Forget)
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
                                <strong>Compte Bancaire / RIB:</strong> ${saas.bankAccount || '-'} &nbsp;|&nbsp; <strong>CCP:</strong> ${saas.ccpAccount || '-'} &nbsp;|&nbsp; <strong>BaridiMob:</strong> ${saas.baridiNumber || '-'}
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
                                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; font-weight: bold; color: #0f172a;">${planName || 'Forfait Personnalisé'}</td>
                                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; text-align: center;">${planDuration || 12} Mois</td>
                                    <td style="padding: 15px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #0f172a; font-size: 18px;">${planPrice ? Number(planPrice).toLocaleString() : 0}</td>
                                </tr>
                            </tbody>
                        </table>

                        <div style="display: flex; justify-content: flex-end;">
                            <div style="text-align: center; width: 280px;">
                                <p style="margin: 0 0 15px 0; font-weight: bold; color: #475569; font-size: 13px; text-transform: uppercase;">Cachet et Signature de l'Administration</p>
                                <div style="display: flex; justify-content: center; align-items: center; gap: 15px;">
                                    ${stampUrl ? `<img src="${stampUrl}" style="max-width: 100px; max-height: 100px; object-fit: contain;" alt="Stamp" />` : ''}
                                    ${sigUrl ? `<img src="${sigUrl}" style="max-width: 140px; max-height: 80px; object-fit: contain;" alt="Signature" />` : ''}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div style="text-align: center; padding: 30px 20px; color: #64748b; font-size: 13px;">
                    <a href="https://type-tensai-school-api-staging.onrender.com" style="display: inline-block; background-color: #0f172a; color: #ffffff; text-decoration: none; padding: 14px 35px; border-radius: 8px; font-weight: bold; font-size: 16px; margin-bottom: 25px;">Accéder à votre plateforme SaaS</a>
                    
                    <p style="margin: 5px 0;"><strong>${saas.platformName || 'Tensai ERP'}</strong></p>
                    <p style="margin: 5px 0;">📍 ${mainOffice.address || 'Adresse Non Définie'} - ${mainOffice.wilaya || 'Wilaya'}</p>
                    <p style="margin: 5px 0;">📞 ${mainOffice.mobile || mainOffice.whatsapp || '-'} &nbsp;|&nbsp; ✉️ support@tensai-erp.com</p>
                    <p style="margin: 20px 0 0 0; opacity: 0.7;">&copy; ${new Date().getFullYear()} Tous droits réservés.</p>
                </div>
            </div>
            `;

            await sendEmail({
                email: email.trim(),
                subject: `Bienvenue sur ${saas.platformName || 'Tensai ERP'} - Facture d'Abonnement`,
                html: emailHtml
            });
        } catch (emailErr) {
            console.error("Failed to send Welcome/Bill Email:", emailErr);
        }
    }, 1000);

    res.status(201).json(user);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Toggle Subscription (Suspend/Activate)
// @route   PUT /api/schools/:id/status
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

// @desc    Update a School (Director)
// @route   PUT /api/schools/:id
const updateSchool = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'School not found' });

    if (req.body.email && req.body.email !== user.email) {
      const userExists = await User.findOne({ email: req.body.email, _id: { $ne: req.params.id } });
      if (userExists) return res.status(400).json({ message: 'Email already exists' });
    }

    const updateData = { permissions: ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access'] };

    if (req.body.name) updateData.name = req.body.name;
    if (req.body.email) updateData.email = req.body.email;
    if (req.body.schoolName) updateData.schoolName = req.body.schoolName;
    if (req.body.schoolWilaya) updateData.schoolWilaya = req.body.schoolWilaya;
    if (req.body.schoolAddress) updateData.schoolAddress = req.body.schoolAddress;
    if (req.body.schoolPhone) updateData.schoolPhone = req.body.schoolPhone;
    if (req.body.phone) updateData.phone = req.body.phone;

    const planId = req.body.subscriptionPlanId || req.body.subscriptionPlan;
    if (planId) updateData.subscriptionPlan = planId;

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

    if (req.file) {
      updateData.schoolLogo = req.file.path.replace(/\\/g, '/');
    } else if (req.body.schoolLogo) {
      updateData.schoolLogo = req.body.schoolLogo;
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, { $set: updateData }, { new: true, strict: false });
    res.json(updatedUser);

  } catch (error) {
    console.error("Update School Error:", error);
    res.status(400).json({ message: error.message });
  }
};

module.exports = { getSchools, createSchool, toggleSchoolStatus, updateSchool };