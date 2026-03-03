const sendSMS = async (phone, message) => {
  if (!phone) return;

  try {
    // 🌟 TODO: INTEGRATE REAL SMS GATEWAY HERE (Twilio, Vonage, Infobip)
    // Example for Twilio:
    // await client.messages.create({ body: message, from: '+123456789', to: phone });

    // 🟢 FOR NOW: Log to console so you can see it works immediately
    console.log("========================================");
    console.log(`📱 SENDING SMS TO: ${phone}`);
    console.log(`💬 MESSAGE: ${message}`);
    console.log("========================================");
    
    return true;
  } catch (error) {
    console.error("❌ SMS Failed:", error.message);
    return false;
  }
};

module.exports = { sendSMS };