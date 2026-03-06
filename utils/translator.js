const axios = require('axios');
const SaasUpgrade = require('../models/SaasUpgrade');

// 🌍 The core translation function
const translateText = async (text, targetLang) => {
    try {
        // Using a free Google Translate public API for development
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
        const response = await axios.get(url);
        return response.data[0][0][0]; // Extracts the translated string
    } catch (error) {
        console.error(`🚨 Translation to ${targetLang} failed:`, error.message);
        return text; // Fallback to the original text if translation fails
    }
};

// 🤖 The Auto-Translation Interceptor
const autoTranslateObject = async (incomingString) => {
    try {
        // 1. Check the SaaS Upgrade rules we just saved!
        const config = await SaasUpgrade.findOne({});
        
        // If forceTranslation is OFF, or config is missing, just return the raw string
        if (!config || !config.translation || !config.translation.forceTranslation) {
            return incomingString; 
        }

        const activeLanguages = config.translation.activeLanguages; // e.g., ['ar', 'fr', 'en']
        let translatedObject = {};

        // 2. Loop through active languages and translate!
        for (const lang of activeLanguages) {
            // Give it a tiny delay so Google doesn't block us for spamming
            await new Promise(resolve => setTimeout(resolve, 300)); 
            translatedObject[lang] = await translateText(incomingString, lang);
        }

        return translatedObject; // Returns perfectly formatted: { ar: "...", fr: "...", en: "..." }

    } catch (error) {
        console.error("Auto-Translate Interceptor Error:", error);
        return incomingString; // Safe fallback
    }
};

module.exports = { translateText, autoTranslateObject };