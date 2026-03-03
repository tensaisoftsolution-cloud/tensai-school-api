const User = require('../models/User');
const jwt = require('jsonwebtoken');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

const authUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });

    if (user && (await user.matchPassword(password))) {
   res.json({
      _id: user._id, 
      name: user.name, 
      email: user.email, 
      role: user.role,
      permissions: user.permissions, 
      token: generateToken(user._id),
      studentClass: user.studentClass,
      academicLevel: user.academicLevel,
      teachingClasses: user.teachingClasses, 
      // 🌟 ADD THIS LINE:
      teachingPhases: user.teachingPhases, 
      gameStats: user.gameStats || {} 
    });
    } else {
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = { authUser };