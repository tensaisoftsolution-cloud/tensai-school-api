const Translation = require('../models/Translation');
const { autoTranslateObject } = require('./translator');

// 🌟 THE MASTER DICTIONARY OF FIELDS TO TRANSLATE 🌟
const TARGET_FIELDS = new Set([
  'status', 'type', 'category', 'feeType', 'gameType', 'paymentMethod', 'targetAudience',
  'visionStatus', 'fatherStatus', 'motherStatus', 'gender', 'familyStatus', 'legalGuardian', 
  'boardingType', 'transportMode', 'healthStatus', 'jobTitle',
  'title', 'description', 'instructions', 'conditions', 'subject', 'note', 'notes', 
  'message', 'honorBoard', 'secretaryRemark', 'itemsNeeded', 'accountantNotes', 
  'platformName', 'schoolName', 'name' // 'name' will be filtered based on context
]);

const TARGET_ARRAYS = new Set([
  'classes', 'workerRoles', 'behaviors', 'strengths', 'weaknesses', 'recommendations', 
  'teachingSubjects', 'clubs', 'subjects', 'rooms', 'studentStatuses', 'clubCategories', 'features'
]);

// 🚀 THE SILENT BACKGROUND WORKER
const processTranslation = async (text, category, modelName, docId) => {
    if (!text || typeof text !== 'string') return;
    
    try {
        // 1. Check if this exact document already translated this exact word
        const existing = await Translation.findOne({ referenceId: docId, originalText: text });
        if (existing) return; 

        // 2. Ask Google for the translation
        const translatedObj = await autoTranslateObject(text);

        // 3. Save it securely to the Vault
        await Translation.create({
            referenceId: docId,
            referenceModel: modelName,
            originalText: text,
            ar: translatedObj.ar || "",
            fr: translatedObj.fr || "",
            en: translatedObj.en || text,
            category: category
        });
        console.log(`✅ Vault Auto-Synced: [${modelName}] "${text}"`);
    } catch (error) {
        // Fail silently so we NEVER crash the main app!
    }
};

// 🕵️‍♀️ THE CCTV SCANNER (Recursively searches the document for our target fields)
const scanAndTranslate = (doc, modelName) => {
    const docObj = doc.toObject();
    const docId = doc._id;

    const extractStrings = (obj, currentKey = '') => {
        if (!obj) return;

        // If it's a target String field (and not a human 'name' unless it's a Plan/Level/Subject)
        if (typeof obj === 'string' && TARGET_FIELDS.has(currentKey)) {
             // Block human names from User/Student models
            if (currentKey === 'name' && ['User', 'Student', 'StaffAttendance'].includes(modelName)) return;
            
            processTranslation(obj, currentKey, modelName, docId);
        }
        
        // If it's a target Array of strings (like 'classes' or 'strengths')
        else if (Array.isArray(obj) && TARGET_ARRAYS.has(currentKey)) {
            obj.forEach(item => {
                if (typeof item === 'string') processTranslation(item, currentKey, modelName, docId);
            });
        }
        
        // If it's an Array of Objects (like plans, exceptions) -> dig deeper!
        else if (Array.isArray(obj)) {
            obj.forEach(item => extractStrings(item, currentKey));
        }
        
        // If it's a nested Object -> dig deeper!
        else if (typeof obj === 'object') {
            for (let key in obj) {
                extractStrings(obj[key], key);
            }
        }
    };

    extractStrings(docObj);
};

// 🔌 THE ACTUAL MONGOOSE PLUGIN
module.exports = function translationPlugin(schema, options) {
    // Watch every time a document is created or updated!
    schema.post('save', function(doc) {
        const modelName = doc.constructor.modelName;
        // Run the scanner in the background so it doesn't slow down the save!
        setTimeout(() => scanAndTranslate(doc, modelName), 0);
    });
};