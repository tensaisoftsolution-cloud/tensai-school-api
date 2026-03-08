const mongoose = require('mongoose');

// 🌟 MULTI-OFFICE SCHEMA (For multiple Algeria branches)
const officeSchema = new mongoose.Schema({
    wilaya: { type: String, default: "" },
    address: { type: String, default: "" },
    mobile: { type: String, default: "" },
    fax: { type: String, default: "" },
    whatsapp: { type: String, default: "" }
});

const saasSettingsSchema = mongoose.Schema({
    platformName: { type: String, default: "Tensai School ERP" },
    platformColor: { type: String, default: "#2563eb" },
    platformLogo: { type: String },
    supportEmail: { type: String, default: "support@tensai-erp.com" },

    // 🌟 COMPANY LEGAL INFO
    registerCommerceNumber: { type: String, default: "" },
    nifNumber: { type: String, default: "" },
    nisNumber: { type: String, default: "" },
    articleNumber: { type: String, default: "" }, // Num d'article
    
    // 🌟 COMPANY FINANCIAL INFO
    ccpAccount: { type: String, default: "" },
    bankAccount: { type: String, default: "" },
    baridiNumber: { type: String, default: "" },

    // 🌟 ELECTRONIC DOCUMENTS
    electronicStamp: { type: String, default: "" },
    electronicSignature: { type: String, default: "" },

    // 🌟 MULTI-OFFICE DESKTOP
    offices: { type: [officeSchema], default: [] },

    // Subscription Packages
    plans: [{
        name: { type: String, required: true }, 
        price: { type: Number, required: true }, 
        durationMonths: { type: Number, required: true }, 
        description: String,
        features: [String]
    }]
}, { timestamps: true });

module.exports = mongoose.model('SaaSSettings', saasSettingsSchema);