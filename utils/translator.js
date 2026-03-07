// A zero-dependency Google Translate API fetcher!
const translateText = async (text, targetLang) => {
    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
        const response = await fetch(url);
        const data = await response.json();
        return data[0][0][0]; // Extracts the translated string from Google's array
    } catch (error) {
        console.error(`Translation to ${targetLang} failed:`, error);
        return text; // Fallback to original text if offline
    }
};

const autoTranslateObject = async (text) => {
    if (!text || typeof text !== 'string') return { ar: "", fr: "", en: "" };
    
    // Fire both translations at the exact same time for maximum speed!
    const [ar, fr] = await Promise.all([
        translateText(text, 'ar'),
        translateText(text, 'fr')
    ]);

    return { 
        ar: ar || text, 
        fr: fr || text, 
        en: text // Assumes the original input is usually English
    };
};

module.exports = { autoTranslateObject };