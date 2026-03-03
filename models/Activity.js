const mongoose = require('mongoose');

const activitySchema = mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  clubId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Club',
    default: null 
  },

  // 🌟 FIXED: Removed the strict 'enum' so custom categories from Settings won't crash the database!
  category: {
    type: String,
    required: true,
    default: 'Other'
  },
  
  type: { type: String, required: true },

  // English Data
  title: { type: String, required: true },
  description: { type: String, default: "" }, // 🌟 FIXED: Removed 'required: true'
  conditions: { type: String, default: "None" },
  
  // Arabic Data
  titleAr: { type: String, required: true },
  descriptionAr: { type: String, default: "" }, // 🌟 FIXED: Removed 'required: true'
  conditionsAr: { type: String, default: "لا توجد" },

  schedule: { type: String, required: true },
  status: { type: String, enum: ['Published', 'Draft', 'Archived'], default: 'Published' },
  photo: { type: String, default: null }
}, {
  timestamps: true
});

module.exports = mongoose.model('Activity', activitySchema);