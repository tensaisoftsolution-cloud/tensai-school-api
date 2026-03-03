const mongoose = require('mongoose');

const markSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  
  // The Context
  classId: { type: String, required: true },   // e.g. "2AS Science"
  subjectId: { type: String, required: true }, // e.g. "Mathematics" (or ID)
  trimester: { type: String, required: true, enum: ['1', '2', '3'] },

  // The Numbers (The "Meat")
  evaluation: { type: Number, min: 0, max: 20 },
  devoir1: { type: Number, min: 0, max: 20 },
  devoir2: { type: Number, min: 0, max: 20 },
  tp: { type: Number, min: 0, max: 20 }, // Practical work
  exam: { type: Number, min: 0, max: 20 }, // Normalized to /20 usually, or /60 input
  
  average: { type: Number }, // Auto-calculated

  remark: { type: String },

  // 🌟 SECURITY & WORKFLOW FIELDS (The "Anti-Corruption" Layer)
  status: { 
    type: String, 
    enum: ['DRAFT', 'SUBMITTED', 'APPROVED', 'DISPUTED'], 
    default: 'DRAFT' 
  },
  isLocked: { type: Boolean, default: false }, // If true, Teacher cannot edit
  
  // 🌟 THE AUDIT TRAIL (Who changed what and why)
  history: [{
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    oldMark: Number,
    newMark: Number,
    reason: String,
    date: { type: Date, default: Date.now }
  }]

}, { timestamps: true });

// Compound Index: One mark per Student per Subject per Trimester
markSchema.index({ studentId: 1, subjectId: 1, trimester: 1 }, { unique: true });

module.exports = mongoose.model('Mark', markSchema);