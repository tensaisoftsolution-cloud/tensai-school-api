const User = require("../models/User");

// 🌟 SUPER ADMIN STATS (Real Data)
exports.getDashboardStats = async (req, res) => {
  try {
    // 1. Calculate Counts
    const totalSchools = await User.countDocuments({ role: "director" });
    const totalAdmins = await User.countDocuments({ role: { $in: ["admin", "superAdmin"] } });
    const totalUsers = await User.countDocuments();
    
    // 🌟 2. THE REVENUE FIX: Calculate REAL revenue instead of hardcoded 20,000!
    // This goes into the database, finds all schools, and sums up their actual paid amounts.
    const revenueAgg = await User.aggregate([
      { $match: { role: "director" } },
      { 
        $group: { 
          _id: null, 
          // Note: If you save the school's SaaS subscription payment in a different field 
          // (like "$subscription.price" or "$planPrice"), change it right here!
          totalRevenue: { $sum: "$paymentDetails.amountPaid" } 
        } 
      }
    ]);
    
    const actualRevenue = revenueAgg.length > 0 ? revenueAgg[0].totalRevenue : 0;

    // 3. Fetch Recent Schools
    const recentSchools = await User.find({ role: "director" })
      .select("name schoolName email phone status createdAt") // Get only needed fields
      .sort({ createdAt: -1 }) // Newest first
      .limit(5); // Top 5

    res.status(200).json({
      schools: totalSchools,
      admins: totalAdmins,
      totalUsers: totalUsers,
      revenue: actualRevenue, // 👈 Sending the REAL calculated revenue!
      recentSchools: recentSchools
    });

  } catch (error) {
    console.error("Dashboard Stats Error:", error);
    res.status(500).json({ message: "Server Error" });
  }
};

// 👇 SECRETARY STATS (Kept exactly the same)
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