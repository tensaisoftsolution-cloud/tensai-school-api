const mongoose = require('mongoose');

// 🌟 ISOLATED 3-WAY LANGUAGE SCHEMA
// Defined perfectly alone right here so it doesn't break other files!
const multiLangSchema = new mongoose.Schema({
  ar: { type: String, default: "" },
  fr: { type: String, default: "" },
  en: { type: String, default: "" }
}, { _id: false });

const saasUpgradeSchema = new mongoose.Schema({
    // 🌟 LINKS TO ANY USER (Director, Teacher, Student, Announcer)
    userId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true,
        unique: true 
    },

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
    },

    // 3. TEACHER / CREATOR MONETIZATION
    creatorMonetization: {
        isMonetized: { type: Boolean, default: false }, 
        adRevenueBalance: { type: Number, default: 0 }, 
        totalVideoViews: { type: Number, default: 0 },
        totalAdWatchTimeMinutes: { type: Number, default: 0 },
        revenueSharePercentage: { type: Number, default: 50 } 
    },

    // 4. CONNECTED APPS (Infinite App Ecosystem)
    connectedApps: [{
        appName: { type: String, required: true }, // e.g., "TensaiCourses", "TensaiAds"
        isConnected: { type: Boolean, default: false },
        appUserId: { type: String }, 
        lastSyncDate: { type: Date },
        subscriptionTier: { type: String, default: 'Free' },
        appToken: { type: String } 
    }]

}, { timestamps: true });

module.exports = mongoose.model('SaasUpgrade', saasUpgradeSchema);