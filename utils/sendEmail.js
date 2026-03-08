const nodemailer = require("nodemailer");

const sendEmail = async (options) => {
  // 1. Create a transporter using your email service (e.g., Gmail)
  // Ensure you have EMAIL_USER and EMAIL_PASS in your backend .env file!
  const transporter = nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "Gmail", 
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS, // Use an "App Password" if using Gmail
    },
  });

  // 2. Define the email options
  const mailOptions = {
    from: `Tensai School ERP <${process.env.EMAIL_USER}>`,
    to: options.email,
    subject: options.subject,
    text: options.message,
    html: options.html, // Supports beautiful HTML styling
    attachments: options.attachments
  };

  // 3. Send the email
  await transporter.sendMail(mailOptions);
};

module.exports = sendEmail;