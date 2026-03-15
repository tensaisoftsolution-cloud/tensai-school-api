const mongoose = require('mongoose');

const settingsSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  
  // 🌟 GENERAL INFO
  schoolName: { type: String, default: "" },
  primaryColor: { type: String, default: "#2563eb" },
  logo: { type: String, default: "" },
  supportEmail: { type: String, default: "" }, 
  address: { type: String, default: "" }, // 🌟 ADDED
  wilaya: { type: String, default: "" },  // 🌟 ADDED

  // 🌟 LEGAL INFO
  registerCommerceNumber: { type: String, default: "" },
  nifNumber: { type: String, default: "" },
  nisNumber: { type: String, default: "" },
  articleNumber: { type: String, default: "" },

  // 🌟 ELECTRONIC DOCUMENTS
  electronicStamp: { type: String, default: "" },
  electronicSignature: { type: String, default: "" },

  // 🌟 FINANCE
  bankAccount: { type: String, default: "" },
  baridiMob: {
    ccp: { type: String, default: "" },
    rip: { type: String, default: "" },
    apiKey: { type: String, default: "" }
  },

  // Dynamic Lists
  classes: { type: [String], default: ["1AP", "2AP", "3AP", "4AP", "5AP"] },
  workerRoles: { type: [String], default: ["Worker", "Driver", "Guard", "Librarian"] },
}, { timestamps: true });

module.exports = mongoose.model('Settings', settingsSchema);