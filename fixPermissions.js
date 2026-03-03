const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./models/User'); 

dotenv.config();

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ MongoDB Connected');
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
};

const fixPermissions = async () => {
  await connectDB();

  // 🌟 The Keys needed to unlock the sidebar
  const allSecretaryPermissions = [
    "view_students",
    "manage_admissions",
    "manage_marks",
    "view_bulletins",
    "view_staff",
    "manage_clubs",      
    "manage_activities", 
    "view_archive",
    "manage_settings"
  ];

  try {
    // Find ALL secretaries
    const secretaries = await User.find({ role: 'secretary' });
    console.log(`🔍 Found ${secretaries.length} secretaries.`);

    for (const sec of secretaries) {
      // 💉 Inject the array
      sec.permissions = allSecretaryPermissions; 
      await sec.save();
      console.log(`✅ Updated permissions for: ${sec.name}`);
    }

    console.log('🎉 DONE! Log out and Log in again.');
    process.exit();
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
};

fixPermissions();