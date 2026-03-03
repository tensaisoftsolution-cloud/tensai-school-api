const User = require("../models/User");

// 🌟 SUPER ADMIN STATS (Real Data)
exports.getDashboardStats = async (req, res) => {
  try {
    // 1. Calculate Counts
    const totalSchools = await User.countDocuments({ role: "director" });
    const totalAdmins = await User.countDocuments({ role: "admin" });
    const totalUsers = await User.countDocuments();
    
    // 2. Calculate Revenue (Assuming 20,000 DA per School Subscription)
    // You can change this formula if you have a specific 'Subscription' model later
    const estimatedRevenue = totalSchools * 20000; 

    // 3. 🌟 Fetch Recent Schools (The "Real List" you wanted)
    const recentSchools = await User.find({ role: "director" })
      .select("name schoolName email phone status createdAt") // Get only needed fields
      .sort({ createdAt: -1 }) // Newest first
      .limit(5); // Top 5

    res.status(200).json({
      schools: totalSchools,
      admins: totalAdmins,
      totalUsers: totalUsers,
      revenue: estimatedRevenue,
      recentSchools: recentSchools // 👈 Sending the list to frontend
    });

  } catch (error) {
    console.error("Dashboard Stats Error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

// 👇 SECRETARY STATS (Kept the same, it works well)
exports.getSecretaryStats = async (req, res) => {
  try {
    const schoolId = req.user.role === 'director' ? req.user._id : req.user.schoolId;

    const activeStudents = await User.countDocuments({ schoolId, role: 'student', status: { $ne: 'Pending' } });
    const teachers = await User.countDocuments({ schoolId, role: 'teacher' });
    const pendingAdmissions = await User.countDocuments({ schoolId, role: 'student', status: 'Pending' });
    const pendingHomework = 0; 

    res.json({
      activeStudents,
      teachers,
      pendingAdmissions,
      pendingHomework
    });

  } catch (error) {
    res.status(500).json({ message: "Error fetching secretary stats" });
  }
};