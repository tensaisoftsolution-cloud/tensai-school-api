const mongoose = require('mongoose');

const staffAttendanceSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  staffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  staffName: { type: String, required: true },
  role: { type: String, required: true },
  
  date: { type: String, required: true }, // Format: 'YYYY-MM-DD'
  
  status: { 
      type: String, 
      enum: ['Present', 'Absent - Paid', 'Absent - Unpaid'], 
      required: true 
  },
  
  note: { type: String }, // e.g., "Medical Certificate provided"
  
  // 🌟 NEW: Permanent Lock State
  isLocked: { type: Boolean, default: false },
  
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, {
  timestamps: true
});

// Ensure one record per staff member per day!
staffAttendanceSchema.index({ schoolId: 1, staffId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('StaffAttendance', staffAttendanceSchema);