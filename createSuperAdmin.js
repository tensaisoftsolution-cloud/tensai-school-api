const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./models/User');
const connectDB = require('./config/db');

dotenv.config();
connectDB();

const createBoss = async () => {
  try {
    // 1. Check if Boss exists
    const bossExists = await User.findOne({ email: 'owner@tensai.com' });
    
    if (bossExists) {
      console.log('⚠️ Boss already exists!');
      process.exit();
    }

    // 2. Create the Owner Account
    await User.create({
      name: 'Tensai Owner',
      email: 'owner@tensai.com', 
      password: 'admin', 
      role: 'superAdmin', // 👑 THE KING ROLE
      phone: '0000000000',
      subscriptionPlan: 'Premium',
      subscriptionStatus: 'Active',
      // Super Admins don't strictly need these, but we add them to avoid errors
      permissions: { 
        fees: true, 
        hr_teachers: true 
      }
    });

    console.log('✅ Super Admin Created Successfully!');
    console.log('📧 Email: owner@tensai.com');
    console.log('🔑 Password: admin');
    
    process.exit();
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
};

createBoss();