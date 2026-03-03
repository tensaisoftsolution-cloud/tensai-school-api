// backend/check_models.js
require('dotenv').config();
const { GoogleGenerativeAI } = require("@google/generative-ai");

async function listModels() {
  if (!process.env.GEMINI_API_KEY) {
    console.log("❌ No API Key found in .env");
    return;
  }
  
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  
  try {
    // This lists all models your key has access to
    // Note: This function might not exist in older versions of the SDK, 
    // but the error message you shared suggested calling ListModels.
    // Usually it's done via a fetch request if the SDK doesn't expose it easily.
    console.log("Checking available models...");
    
    // Using raw fetch to be 100% sure what the API says
    const key = process.env.GEMINI_API_KEY;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    const data = await response.json();

    if (data.models) {
        console.log("\n✅ AVAILABLE MODELS:");
        data.models.forEach(m => {
            if (m.supportedGenerationMethods.includes("generateContent")) {
                console.log(`- ${m.name.replace('models/', '')}`);
            }
        });
    } else {
        console.log("❌ Error listing models:", data);
    }

  } catch (error) {
    console.error("Error:", error.message);
  }
}

listModels();