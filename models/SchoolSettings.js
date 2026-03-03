const mongoose = require('mongoose');

const schoolSettingsSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  
  schoolName: { type: String, default: "Tensai School" },
  primaryColor: { type: String, default: "#2563eb" },
  logo: { type: String, default: "" },
  
  baridiMob: {
    ccp: { type: String, default: "" },
    rip: { type: String, default: "" },
    apiKey: { type: String, default: "" }
  }
}, { timestamps: true });

// 🌟 MUST MATCH WHAT THE CONTROLLER IMPORTS
module.exports = mongoose.model('SchoolSettings', schoolSettingsSchema);