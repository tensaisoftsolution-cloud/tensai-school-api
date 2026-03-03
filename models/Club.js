const mongoose = require('mongoose');

const clubSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  category: { type: String, required: true },
  
  name: { type: String, required: true }, 
  nameAr: { type: String, required: true }, 
  
  description: { type: String, default: "" },
  descriptionAr: { type: String, default: "" },

  managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, 
  managerName: { type: String, default: "TBD" }, 
  
  // 🌟 NEW: TRACK WHO IS APPLYING
  pendingStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  
  establishedDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['Active', 'Inactive', 'Archived'], default: 'Active' },
  logo: { type: String, default: null }
}, {
  timestamps: true
});

module.exports = mongoose.model('Club', clubSchema);