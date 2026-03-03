const mongoose = require('mongoose');

const settingsSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  
  // Dynamic Lists
  classes: { type: [String], default: ["1AP", "2AP", "3AP", "4AP", "5AP"] },
  workerRoles: { type: [String], default: ["Worker", "Driver", "Guard", "Librarian"] }, // Excludes Teacher/Admin roles
}, { timestamps: true });

module.exports = mongoose.model('Settings', settingsSchema);