const mongoose = require("mongoose");

const subjectSchema = mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true }, // e.g. "Mathematics"
    nameAr: { type: String }, // e.g. "الرياضيات"
    
    classes: [{ type: String }], // e.g. ["1AS", "2AS"] - Classes that study this
    coefficient: { type: Number, default: 1 }, // 🌟 Crucial for Algerian Average Calculation
    
    teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // Optional: Link to a specific teacher
  },
  { timestamps: true }
);

module.exports = mongoose.model("Subject", subjectSchema);