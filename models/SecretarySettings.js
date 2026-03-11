const mongoose = require('mongoose');

// 🌟 NEW: The Missing Link (Year / Niveau)
const yearSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  classes: { type: [String], default: [] } 
});

// Sub-schemas for the Education Pyramid
const divisionSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  // 🌟 REPLACED: 'classes' is now 'years'
  years: { type: [yearSchema], default: [] } 
});

const levelSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  fee: { type: Number, default: 0 }, // 🌟 NEW: Phase-Level Annual Fee added here!
  divisions: { type: [divisionSchema], default: [] }
});

// Subject Config Schema
const subjectConfigSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  coeff: { type: Number, default: 1 },    
  hasTP: { type: Boolean, default: false }, 
  group: { type: String, default: "General" } 
});

// Class Curriculum Schema
const curriculumSchema = new mongoose.Schema({
  className: { type: String, required: true }, 
  subjects: { type: [subjectConfigSchema], default: [] }
});

// Decision Rule Schema
const decisionSchema = new mongoose.Schema({
  min: { type: Number, required: true },
  max: { type: Number, required: true },
  decisionEn: { type: String, required: true },
  decisionAr: { type: String, required: true }
});

// Logistics & Finance Schemas
const transportSchema = new mongoose.Schema({
  name: { type: String, required: true }, // The Route (Chemin)
  vehicle: { type: String, default: "" }, // Bus Plate Number
  capacity: { type: Number, default: 30 },// 🌟 NEW: Bus Seat Capacity
  fee: { type: Number, default: 0 }       
});

const boardingSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  fee: { type: Number, default: 0 }       
});

// Extra Fees Schema
const extraFeeSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  fee: { type: Number, default: 0 }       
});

// Main Settings Schema
const secretarySettingsSchema = mongoose.Schema({
  schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  
  educationLevels: { type: [levelSchema], default: [] }, 
  subjects: { type: [String], default: [] },
  workerRoles: { type: [String], default: ["Worker", "Driver", "Guard"] },
  classes: { type: [String], default: [] }, 
  studentStatuses: { type: [String], default: ["Transferred", "Expelled", "Graduated", "Dropped Out"] },
  clubCategories: { type: [String], default: ["Sport", "Scientific", "Cultural", "Arts", "Other"] },
  
  // 🌟 NEW: PHYSICAL ROOMS (Classrooms, Labs, Gyms)
  rooms: { type: [String], default: [] },
  
  curriculum: { type: [curriculumSchema], default: [] },
  trimesterDecisions: { type: [decisionSchema], default: [] },
  annualDecisions: { type: [decisionSchema], default: [] },

  paymentConfig: {
    isOneTimePayment: { type: Boolean, default: false }, 
    structure: { type: String, enum: ['Monthly', 'Trimester', 'Yearly'], default: 'Monthly' },
    dueDate: { type: Number, default: 5 }, 
    monthsInYear: { type: Number, default: 10 } 
  },

  baseFee: { type: Number, default: 0 },      
  canteenFee: { type: Number, default: 0 },   
  
  transportOptions: { type: [transportSchema], default: [] },
  boardingTypes: { type: [boardingSchema], default: [] },
  extraFees: { type: [extraFeeSchema], default: [] } 

}, { timestamps: true });

module.exports = mongoose.model('SecretarySettings', secretarySettingsSchema);