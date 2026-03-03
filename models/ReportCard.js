const mongoose = require("mongoose");

const reportCardSchema = mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    trimester: { type: String, enum: ['1', '2', '3'], required: true },
    
    totalCoefficients: { type: Number },
    totalPoints: { type: Number },
    generalAverage: { type: Number }, // Moyenne Générale
    
    honorBoard: { type: String }, // e.g. "Tableau d'Honneur", "Excellence", "Encouragements"
    secretaryRemark: { type: String }, // The General Remark you asked for
    
    isPublished: { type: Boolean, default: false }, // Should parents see it yet?
  },
  { timestamps: true }
);

module.exports = mongoose.model("ReportCard", reportCardSchema);