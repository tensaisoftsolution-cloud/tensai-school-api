const Translation = require('../models/Translation');
const { autoTranslateObject } = require('../utils/translator'); // We reuse your awesome translator!

// 1. Send the dictionary to React
const getAllTranslations = async (req, res) => {
    try {
        const translations = await Translation.find({});
        
        // We format it into a fast lookup dictionary for React!
        // Looks like: { "Tensai School": { ar: "مدرسة", fr: "École", en: "School" } }
        const dictionary = {};
        translations.forEach(t => {
            dictionary[t.originalText] = { ar: t.ar, fr: t.fr, en: t.en };
        });
        
        res.json(dictionary);
    } catch (error) {
        res.status(500).json({ message: "Error fetching translations" });
    }
};

// 2. Add or Auto-Translate a new string
const saveTranslation = async (req, res) => {
    try {
        const { originalText, category, ar, fr, en } = req.body;
        if (!originalText) return res.status(400).json({ message: "originalText is required" });

        let translation = await Translation.findOne({ originalText });
        
        // If it doesn't exist, Auto-Translate it!
        if (!translation) {
            const translatedObj = await autoTranslateObject(originalText);
            translation = new Translation({
                originalText,
                ar: translatedObj.ar || "",
                fr: translatedObj.fr || "",
                en: translatedObj.en || originalText,
                category: category || "general"
            });
        } else {
            // If it exists, update it manually (if the SuperAdmin wants to fix a typo)
            if (ar !== undefined) translation.ar = ar;
            if (fr !== undefined) translation.fr = fr;
            if (en !== undefined) translation.en = en;
        }

        await translation.save();
        res.json(translation);
    } catch (error) {
        res.status(500).json({ message: "Error saving translation" });
    }
};

module.exports = { getAllTranslations, saveTranslation };