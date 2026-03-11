const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

// 🌟 NEW: HELPER SCHEMA FOR MULTI-LANGUAGE FIELDS (Used in Ads Network)
const multiLangSchema = new mongoose.Schema({
    en: { type: String, default: "" },
    ar: { type: String, default: "" },
    fr: { type: String, default: "" }
}, { _id: false });

const userSchema = mongoose.Schema(
  {
    // --- SECTION 1: MINISTRY REQUIRED INFO ---
    matricule: { type: String, unique: true, sparse: true }, 
    name: { type: String, required: true }, 
    nameAr: { type: String }, 
    
    fcmToken: { type: String, default: null },

    // 🌟 BILINGUAL NAMES
    firstNameAr: { type: String, default: "" },
    lastNameAr: { type: String, default: "" },
    firstNameEn: { type: String, default: "" },
    lastNameEn: { type: String, default: "" },

    // 🌟 DYNAMIC CLUB MEMBERSHIPS
    clubs: { type: [String], default: [] },
    isClubManager: { type: Boolean, default: false },

    // 🌟 NEW: SCHOOL DETAILS (For Directors/Owners)
    schoolName: { type: String }, 
    schoolAddress: { type: String },
    schoolWilaya: { type: String }, 
    schoolPhone: { type: String },
    schoolLogo: { type: String },   
    schoolColor: { type: String },  
    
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

    // --- 1. BOARDING & TRANSPORTATION ---
    boardingType: { type: String, default: 'External' },
    canteenSubscription: { type: Boolean, default: false }, 
    transportMode: { type: String, default: 'Private' }, 
    
    // 🌟 THE NEW GPS & ROUTE ENGINE
    transportRouteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transport' }, // Which bus they ride
    pickupLocation: {
        lat: { type: Number },
        lng: { type: Number },
        address: { type: String }, // Parent can drop a pin, and we save the exact coordinates!
        isConfirmed: { type: Boolean, default: false }
    },

    // 2. PAYMENT DETAILS 
    paymentDetails: {
        baseFee: { type: Number, default: 0 },
        extraFees: [{ type: String }], 
        totalAmount: { type: Number, default: 0 },
        isPaid: { type: Boolean, default: false },
        amountPaid: { type: Number, default: 0 }
    },

    // 3. PARENT WALLET & STORE DEBT 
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
    
    // Teacher Fields
    jobTitle: { type: String },
    certificate: { type: String },
    certificateFile: { type: String },
    teachingAssignments: [{ class: String, subject: String }],
    teachingSubjects: [{ type: String }],
    teachingClasses: [{ type: String }],
    teachingPhases: [{ type: String }],
    teachingDivision: [{ type: String }],
    
    // STAFF CONTRACT DETAILS
    baseSalary: { type: Number, default: 0 },
    allowance: { type: Number, default: 0 },
    monthlyIncentive: { type: Number, default: 0 },
    deductionRate: { type: Number, default: 0 },   
    replacementRate: { type: Number, default: 0 }, 
    ssNumber: { type: String, default: "" },       
    irg: { type: Number, default: 0 },
    // 🌟 NEW: FOR DRIVERS
    assignedRoute: { type: String, default: "" },
    
    // SECURITY & VERIFICATION
    emailChangeOtp: { type: String },
    emailChangeOtpExpires: { type: Date },
    isCurrentEmailVerified: { type: Boolean, default: false },
    newEmailOtp: { type: String },
    newEmailOtpExpires: { type: Date },
    pendingNewEmail: { type: String },
    lastPasswordChange: { type: Date },
    lastEmailChange: { type: Date },
    
    // 🎮 THE GAMIFICATION VAULT: Permanent XP & Levels 🎮
    gameStats: {
        globalXp: { type: Number, default: 0 },
        Math: { type: Number, default: 0 },
        Spelling: { type: Number, default: 0 },
        Science: { type: Number, default: 0 },
        Memory: { type: Number, default: 0 },
        Geography: { type: Number, default: 0 },
        Sentence: { type: Number, default: 0 },
        Trivia: { type: Number, default: 0 },          
        Coding: { type: Number, default: 0 },          
        ColorAlchemist: { type: Number, default: 0 },
        TimeMachine: { type: Number, default: 0 },
        Balance: { type: Number, default: 0 },
        Typing: { type: Number, default: 0 },
        Alphabet: { type: Number, default: 0 },
        languages: {
            ar: { type: Number, default: 0 },
            fr: { type: Number, default: 0 },
            en: { type: Number, default: 0 }
        },
        totalPlayTimeMinutes: { type: Number, default: 0 },
        lastPlayedDate: { type: Date },
        playStreakDays: { type: Number, default: 0 },
        totalMistakesMade: { type: Number, default: 0 },
        firstTrySuccesses: { type: Number, default: 0 }
    },

    // 🚀 --- SECTION 6: INTERNAL ADS & ADVERTISER NETWORK --- 🚀
    
    // 1. ADVERTISER (ANNOUNCER) PROFILE 
    advertiserProfile: {
        companyName: multiLangSchema,
        industryCategory: multiLangSchema, 
        billingAddress: multiLangSchema,
        taxId: { type: String },
        walletBalance: { type: Number, default: 0 }, 
        totalSpent: { type: Number, default: 0 },
        activeCampaignsCount: { type: Number, default: 0 },

        // FACEBOOK-STYLE MESSAGING & BROADCASTING
        messagingConfig: {
            canReceiveDirectMessages: { type: Boolean, default: true }, 
            autoReplyEnabled: { type: Boolean, default: false }, 
            autoReplyText: multiLangSchema,
            totalBroadcastsSent: { type: Number, default: 0 }, 
            followersCount: { type: Number, default: 0 } 
        },
        publicContactEmail: { type: String },
        supportPhone: { type: String }
    },

    // 2. THE UNIVERSAL AD BRAIN (Cold Start to Defined)
    adProfile: {
        profileStatus: { type: String, enum: ['Undefined', 'Learning', 'Defined'], default: 'Undefined' },
        testAdsShown: { type: Number, default: 0 }, 
        discoveredInterests: { type: [multiLangSchema], default: [] }, 
        
        behaviorTracking: {
            adsWatched: { type: Number, default: 0 },
            adsClicked: { type: Number, default: 0 },
            visitedPages: [{ 
                pageName: { type: String }, 
                visitCount: { type: Number, default: 0 },
                lastVisited: { type: Date }
            }],
            storeInteractions: {
                viewedCategories: { type: [multiLangSchema], default: [] }, 
                frequentPurchases: { type: [multiLangSchema], default: [] },
                cartAbandonmentCount: { type: Number, default: 0 }
            }
        }
    }
  },
  { timestamps: true }
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("User", userSchema);