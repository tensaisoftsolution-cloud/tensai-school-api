const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { autoTranslateObject } = require("../utils/translator");

const userSchema = mongoose.Schema(
  {
    // --- SECTION 1: MINISTRY REQUIRED INFO ---
    matricule: { type: String, unique: true, sparse: true }, 
    name: { type: String, required: true }, 
    nameAr: { type: String }, 
    
	fcmToken: { type: String, default: null },

    // 🌟 BILINGUAL NAMES
    firstNameAr: { 
        type: String, 
        default: "" 
    },
    lastNameAr: { 
        type: String, 
        default: "" 
    },
    firstNameEn: { 
        type: String, 
        default: "" 
    },
    lastNameEn: { 
        type: String, 
        default: "" 
    },

    // 🌟 DYNAMIC CLUB MEMBERSHIPS
    // No enum! The secretary can type anything, and it defaults to empty (no clubs).
    clubs: { 
        type: [String],
        default: [] 
    },
	// 🌟 ADD THIS ALONG WITH YOUR RECENT CHANGES
    isClubManager: { 
        type: Boolean, 
        default: false 
    },

    // 🌟 NEW: SCHOOL DETAILS (For Directors/Owners)
    // We add these here so the Director holds the School Info
    schoolName: { type: String }, 
    schoolAddress: { type: String },
    schoolWilaya: { type: String }, // 🌟 ADDED: Wilaya for the Guest Apply page
    schoolPhone: { type: String },
    schoolLogo: { type: String },   // 🌟 ADDED: Custom school logo
    schoolColor: { type: String },  // 🌟 ADDED: Custom school theme color
    
    // 🌟 NEW: SUBSCRIPTION STATUS (Controlled by Super Admin)
    subscription: {
        planName: { type: String },
        startDate: { type: Date },
        endDate: { type: Date },
        price: { type: Number },
        status: { type: String, enum: ['Active', 'Expired', 'Suspended'], default: 'Active' }
    },

    gender: { type: String, enum: ['male', 'female'], default: 'male' }, 
    birthDate: { type: Date },
    wilayaOfBirth: { type: String }, 
    communeOfBirth: { type: String },
    birthPlace: { type: String }, 
    nationality: { type: String, default: "Algerian" },
    address: { type: String },
    
    // --- SECTION 2: SCHOOL RECORDS ---
    photo: { type: String }, 
    birthCertificate: { type: String }, 
    schoolCertificate: { type: String }, 
    desiredYear: { type: String }, 
    transferReason: { type: String },

    // --- SECTION 3: PARENTS & GUARDIAN ---
    parentName: { type: String }, 
	parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    parentNameAr: { type: String },
    motherName: { type: String }, 
    parentPhone: { type: String },
    familyStatus: { type: String, default: 'Married' },
    legalGuardian: { type: String, default: 'Father' },
    parentEmail: { type: String }, 
    
    // Auth
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phone: { type: String }, 
    role: { type: String, default: "student" },
    status: { type: String, default: "Active" },
    joinedDate: { type: Date, default: Date.now },

    // --- SECTION 4: HEALTH & SAFETY ---
    bloodGroup: { type: String }, 
    healthStatus: { type: String }, 
    medicalDoc: { type: String }, 
    visionStatus: { type: String, enum: ['Good', 'Needs Glasses', 'Impaired'], default: 'Good' },
    visionDoc: { type: String },
    isHandicapped: { type: Boolean, default: false }, 
    handicapDetails: { 
        type: String, 
        companionName: String,
        companionPhone: String,
        companionIdDoc: String 
    },

    // --- SECTION 5: ACADEMIC & SERVICES ---
    academicYear: { type: String, default: "2025-2026" },
    academicLevel: { type: String }, 
    academicStream: { type: String }, 
    studentClass: { type: String }, 
    previousSchool: { type: String },
    academicHistory: { type: String },

    // 1. BOARDING TYPE 
    boardingType: {
        type: String, 
        default: 'External'
    },
    canteenSubscription: { type: Boolean, default: false }, 
    transportMode: { type: String, default: 'Private' }, 

    // 2. PAYMENT DETAILS 
    paymentDetails: {
        baseFee: { type: Number, default: 0 },
        extraFees: [{ type: String }], 
        totalAmount: { type: Number, default: 0 },
        isPaid: { type: Boolean, default: false },
        amountPaid: { type: Number, default: 0 }
    },

    // 🌟 3. NEW: PARENT WALLET & STORE DEBT 🌟
    walletBalance: { type: Number, default: 0 },
    storeDebt: { type: Number, default: 0 },
    isDebtBlocked: { type: Boolean, default: false },
	
    // --- DOCS ---
    fatherIdDoc: { type: String }, 
    motherIdDoc: { type: String },
    emergencyContact: { name: String, phone: String, relation: String },

    // System
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    permissions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true },
	
	// 🚀 FUTURE MOBILE PREP: FCM Token for Push Notifications
    fcmToken: { type: String },
    
    // Teacher Fields
    jobTitle: { type: String },
    certificate: { type: String },
    certificateFile: { type: String },
    teachingAssignments: [{ class: String, subject: String }],
    teachingSubjects: [{ type: String }],
    teachingClasses: [{ type: String }],
    teachingPhases: [{ type: String }],
	teachingDivision: [{ type: String }],
	
	// 🌟 STAFF CONTRACT DETAILS
	baseSalary: { type: Number, default: 0 },
    allowance: { type: Number, default: 0 },
    monthlyIncentive: { type: Number, default: 0 },
    deductionRate: { type: Number, default: 0 },   // Penalty per unexcused absence
    replacementRate: { type: Number, default: 0 }, // Bonus per replaced class
  
    // 🌟 NEW: SECURITY & VERIFICATION
    emailChangeOtp: { type: String },
    emailChangeOtpExpires: { type: Date },
	isCurrentEmailVerified: { type: Boolean, default: false },

    newEmailOtp: { type: String },
    newEmailOtpExpires: { type: Date },
    pendingNewEmail: { type: String },
	
	// 🌟 NEW: 24-HOUR COOLDOWN TRACKERS
    lastPasswordChange: { type: Date },
    lastEmailChange: { type: Date },
    
	// 🎮 🌟 THE GAMIFICATION VAULT: Permanent XP & Levels 🌟 🎮
    gameStats: {
        globalXp: { type: Number, default: 0 },
        Math: { type: Number, default: 0 },
        Spelling: { type: Number, default: 0 },
        Science: { type: Number, default: 0 },
        Memory: { type: Number, default: 0 },
        Geography: { type: Number, default: 0 },
        Sentence: { type: Number, default: 0 },
        Trivia: { type: Number, default: 0 },          // Speed Run (True/False)
        Coding: { type: Number, default: 0 },          // Robot Logic Game
        ColorAlchemist: { type: Number, default: 0 },
        TimeMachine: { type: Number, default: 0 },
        Balance: { type: Number, default: 0 },
        Typing: { type: Number, default: 0 },
        Alphabet: { type: Number, default: 0 },
    
	
	// 🌟 2. NEW: LANGUAGE-SPECIFIC XP (How good are they in each language?)
        languages: {
            ar: { type: Number, default: 0 },
            fr: { type: Number, default: 0 },
            en: { type: Number, default: 0 }
        },

        // 🌟 3. NEW: PLAY HABITS & ENGAGEMENT
        totalPlayTimeMinutes: { type: Number, default: 0 },
        lastPlayedDate: { type: Date },
        playStreakDays: { type: Number, default: 0 },

        // 🌟 4. NEW: PERFORMANCE METRICS
        totalMistakesMade: { type: Number, default: 0 },
        firstTrySuccesses: { type: Number, default: 0 }
    }
  },
  { timestamps: true }
);

userSchema.pre("save", async function () {
  // 🌟 NEW: Safely translate the School Name before saving it to the Vault!
  if (this.isModified("schoolName") && typeof this.schoolName === 'string' && !this.schoolName.startsWith('{')) {
      this.schoolName = await autoTranslateObject(this.schoolName);
  }

  // Existing password logic
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("User", userSchema);