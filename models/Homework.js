const mongoose = require('mongoose');

const homeworkSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  teacherName: { type: String, required: true },

  // 🌟 CLASS & SUBJECT
  targetClass: { type: String, required: true },
  subject: { type: String, required: true },

  // 🌟 BILINGUAL CONTENT
  title: { type: String, required: true },
  titleAr: { type: String }, 
  
  instructions: { type: String },
  instructionsAr: { type: String },

  // 🌟 MULTIPLE FILES (From Teacher)
  attachments: [{ type: String }],

  // 🌟 APPROVAL SYSTEM
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected'],
    default: 'Pending'
  },
  
  dueDate: { type: Date },

  // 🌟 NEW: STUDENT SUBMISSIONS ARRAY
  submissions: [{
      studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      fileName: { type: String },
      filePath: { type: String },
      submittedAt: { type: Date, default: Date.now }
  }]

}, { timestamps: true });

module.exports = mongoose.model('Homework', homeworkSchema);