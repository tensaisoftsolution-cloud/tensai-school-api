const mongoose = require('mongoose');

// 🌟 SUB-SCHEMA FOR PAYMENT HISTORY
const paymentTransactionSchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  date: { type: Date, default: Date.now },
  note: { type: String, default: "Payment" }, 
  collectedBy: { type: String } 
});

const studentSchema = mongoose.Schema({
  name: { type: String, required: true },
  nameAr: { type: String },
  email: { type: String, required: true, unique: true },
  phone: { type: String },
  birthDate: { type: String },
  address: { type: String },
  
  // School Info
  studentClass: { type: String, required: true },
  academicYear: { type: String, default: "2025-2026" },
  status: { type: String, default: "Active" },

  // Parent Info
  parentName: { type: String },
  parentNameAr: { type: String },
  parentEmail: { type: String },
  parentPhone: { type: String },
  
  // 🌟 NEW: PARENT STATUS & DOCS
  fatherStatus: { type: String, default: "Alive" }, // 'Alive' or 'Deceased'
  motherStatus: { type: String, default: "Alive" },
  fatherDeathDoc: { type: String }, // Path to file
  motherDeathDoc: { type: String }, // Path to file
  
  // Auth
  password: { type: String, required: true },

  // Financial Model
  paymentDetails: {
    baseFee: { type: Number, default: 0 },
    extraFees: { type: Array, default: [] },
    totalAmount: { type: Number, default: 0 },
    amountPaid: { type: Number, default: 0 }, 
    isPaid: { type: Boolean, default: false },
    structure: { type: String, default: 'Monthly' },
    nextDueDate: { type: Date },
    paymentHistory: [paymentTransactionSchema]
  },

  // Logistics
  isHandicapped: { type: Boolean, default: false },
  canteenSubscription: { type: Boolean, default: false },
  
  // Docs
  photo: { type: String },
  birthCertificate: { type: String },
  schoolCertificate: { type: String },
  medicalDoc: { type: String },
  visionDoc: { type: String },
  fatherIdDoc: { type: String },
  motherIdDoc: { type: String },
  
  // JSON Blobs
  handicapDetails: { type: String }, 

}, { timestamps: true });

module.exports = mongoose.model('Student', studentSchema);