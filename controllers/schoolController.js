const User = require('../models/User');
const bcrypt = require("bcryptjs"); // 🌟 REQUIRED FOR MANUAL HASHING DURING UPDATE

// 🌟 FIX: Path extractor to prevent Render's absolute paths from breaking image links!
const extractUploadPath = (absolutePath) => {
    if (!absolutePath) return "";
    const normalized = absolutePath.replace(/\\/g, '/');
    const uploadIndex = normalized.indexOf('uploads/');
    return uploadIndex !== -1 ? normalized.substring(uploadIndex) : normalized;
};

// @desc    Get all Schools (Excluding Super Admin/Owner)
// @route   GET /api/schools
const getSchools = async (req, res) => {
  try {
    // 🌟 FILTER: We only get Directors who actually have a valid schoolName filled out.
    // This instantly hides the Super Admin account from your public grid.
    const schools = await User.find({ 
      role: 'director',
      schoolName: { $exists: true, $ne: "" } 
    }).select('-password');
    
    res.json(schools);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Create a New School (Director)
// @route   POST /api/schools
const createSchool = async (req, res) => {
  // 🌟 FIX: Added 'schoolAddress' to destructuring so it doesn't get lost!
  const { name, email, password, schoolName, schoolWilaya, schoolAddress, subscriptionPlan, phone, planName, planPrice, planDuration } = req.body;

  try {
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(400).json({ message: 'Email already exists' });

    const userData = {
      name,
      email,
      password,
      phone,
      role: 'director', // Force role to Director
      schoolName,
      schoolWilaya,     // 🌟 Wilaya is explicitly saved
      schoolAddress,    // 🌟 Address is explicitly saved
      subscriptionStatus: 'Active',
      permissions: ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access']
    };

    // 🌟 FIX: Capture and save the School Logo perfectly on the VERY FIRST try!
    if (req.file) {
      userData.schoolLogo = extractUploadPath(req.file.path);
    } else if (req.body.schoolLogo) {
      userData.schoolLogo = extractUploadPath(req.body.schoolLogo);
    }

    // 🌟 FIX: Inject full subscription object immediately on creation!
    if (planName) {
        userData.subscription = {
            planName: planName,
            price: Number(planPrice || 0),
            startDate: new Date(),
            endDate: new Date(new Date().setMonth(new Date().getMonth() + Number(planDuration || 12))),
            status: 'Active'
        };
    }

    const user = new User(userData);
    
    if (subscriptionPlan) {
        user.set('subscriptionPlan', subscriptionPlan, { strict: false });
    }

    await user.save();

    res.status(201).json(user);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Toggle Subscription (Suspend/Activate)
// @route   PUT /api/schools/:id/status
const toggleSchoolStatus = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (user) {
      user.subscriptionStatus = user.subscriptionStatus === 'Active' ? 'Suspended' : 'Active';
      user.permissions = ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access'];
      await user.save();
      res.json({ id: user._id, status: user.subscriptionStatus });
    } else {
      res.status(404).json({ message: 'School not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

// @desc    Update a School (Director)
// @route   PUT /api/schools/:id
const updateSchool = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    
    if (!user) {
        return res.status(404).json({ message: 'School not found' });
    }

    // 1. Protect against duplicate emails from other accounts BEFORE updating
    if (req.body.email && req.body.email !== user.email) {
      const userExists = await User.findOne({ email: req.body.email, _id: { $ne: req.params.id } });
      if (userExists) return res.status(400).json({ message: 'Email already exists' });
    }

    // 2. Build the update payload dynamically
    const updateData = {
        permissions: ['admissions', 'academic', 'comms', 'fees', 'hr_teachers', 'gate_access']
    };

    if (req.body.name) updateData.name = req.body.name;
    if (req.body.email) updateData.email = req.body.email;
    if (req.body.schoolName) updateData.schoolName = req.body.schoolName;
    if (req.body.schoolWilaya) updateData.schoolWilaya = req.body.schoolWilaya;
    if (req.body.schoolAddress) updateData.schoolAddress = req.body.schoolAddress;
    if (req.body.schoolPhone) updateData.schoolPhone = req.body.schoolPhone;
    if (req.body.phone) updateData.phone = req.body.phone;

    const planId = req.body.subscriptionPlanId || req.body.subscriptionPlan;
    if (planId) {
        updateData.subscriptionPlan = planId;
    }

    // 🌟 FIX: Intelligently update the subscription object without destroying dates on unrelated edits!
    if (req.body.planName) {
        const currentSub = user.subscription || {};
        const isNewPlan = currentSub.planName !== req.body.planName;
        
        updateData.subscription = {
            planName: req.body.planName,
            price: Number(req.body.planPrice || 0),
            startDate: isNewPlan ? new Date() : (currentSub.startDate || new Date()),
            endDate: isNewPlan ? new Date(new Date().setMonth(new Date().getMonth() + Number(req.body.planDuration || 12))) : (currentSub.endDate || new Date(new Date().setMonth(new Date().getMonth() + 12))),
            status: currentSub.status || 'Active'
        };
    }

    // Securely handle password update manually (bypasses pre-save hooks)
    if (req.body.password && req.body.password.trim() !== '') {
        const salt = await bcrypt.genSalt(10);
        updateData.password = await bcrypt.hash(req.body.password, salt);
    }

    // 🌟 FIX: Handle School Logo upload via Multer with the safety extractor!
    if (req.file) {
      updateData.schoolLogo = extractUploadPath(req.file.path);
    } else if (req.body.schoolLogo) {
      updateData.schoolLogo = extractUploadPath(req.body.schoolLogo);
    }

    // 3. Use findByIdAndUpdate with strict:false!
    const updatedUser = await User.findByIdAndUpdate(
        req.params.id,
        { $set: updateData },
        { new: true, strict: false }
    );

    res.json(updatedUser);

  } catch (error) {
    console.error("Update School Error:", error);
    res.status(400).json({ message: error.message });
  }
};

module.exports = { getSchools, createSchool, toggleSchoolStatus, updateSchool };