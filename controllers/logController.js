const Log = require('../models/Log');

// @desc    Get Logs (Smart Filter)
// @route   GET /api/logs
const getLogs = async (req, res) => {
  try {
    let query = {}; // Default: Get Everything (for Super Admin)

    // 👇 FILTER: If user is NOT a Super Admin, restrict them to their own school AND hide Super Admin actions
    if (req.user.role !== 'superAdmin') {
       query = { 
           schoolId: req.user._id,
           actorRole: { $ne: 'superAdmin' } // This hides your tracks!
       };
    }

    const logs = await Log.find(query)
      .sort({ createdAt: -1 }) // Newest first
      .limit(100); 

    res.json(logs);
  } catch (error) {
    console.error("Log Fetch Error:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Internal Helper to Create a Log
const createLog = async (schoolId, actorName, actorRole, action, details) => {
  try {
    await Log.create({
      schoolId,
      actorName,
      actorRole,
      action,
      details
    });
    console.log(`📝 Log Created: ${action}`);
  } catch (error) {
    console.error("Log Error:", error);
  }
};

module.exports = { getLogs, createLog };