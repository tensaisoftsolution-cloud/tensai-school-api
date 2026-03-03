const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./models/User');
const connectDB = require('./config/db');

dotenv.config();
connectDB();

const importData = async () => {
  try {
    // Clear existing users
    await User.deleteMany();

    // Create the Boss
    const createdUser = await User.create({
      name: 'Director Admin',
      email: 'admin@thiqa.com', // 👈 Use the email from your screenshot
      password: '123', // 👈 Simple password for now
      role: 'director',
      permissions: { admissions: true, academic: true, comms: true, fees: true, salaries: true, inventory_add: true, inventory_delete: true, hr_teachers: true, hr_workers: true, gate_access: true }
    });

    console.log('✅ Admin User Created!');
    console.log('📧 Email: admin@thiqa.com');
    console.log('🔑 Password: 123');
    process.exit();
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
};

importData();