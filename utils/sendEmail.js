const nodemailer = require("nodemailer");

const sendEmail = async (options) => {
  try {
    console.log(`[EMAIL_SYSTEM] ⏳ Preparing to send email to: ${options.email}`);
    
    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
        console.error("[EMAIL_SYSTEM] ❌ ERROR: EMAIL_USER or EMAIL_PASS is missing from .env!");
        return;
    }

    // 🌟 ENTERPRISE SETUP: Explicit SMTP config bypasses cloud blocking
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true, // MUST be true for port 465
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS, 
      },
      // 🌟 FIX: Prevents Render's internal network from throwing certificate errors
      tls: {
        rejectUnauthorized: false
      }
    });

    const mailOptions = {
      from: `Tensai School ERP <${process.env.EMAIL_USER}>`,
      to: options.email,
      subject: options.subject,
      text: options.message || "Please view this email in an HTML compatible client.",
      html: options.html, 
    };

    // 🌟 Send the email and wait for the official confirmation
    const info = await transporter.sendMail(mailOptions);
    console.log(`[EMAIL_SYSTEM] ✅ Email sent successfully! Message ID: ${info.messageId}`);
    
    return true;

  } catch (error) {
    console.error("[EMAIL_SYSTEM] ❌ CRITICAL ERROR sending email:", error.message);
    if (error.code === 'EAUTH') {
        console.error("[EMAIL_SYSTEM] 🚨 AUTHENTICATION FAILED: Google rejected your password. You MUST use a 16-character 'App Password', not your normal Gmail password!");
    }
    throw error; 
  }
};

module.exports = sendEmail;