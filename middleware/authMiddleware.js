const jwt = require('jsonwebtoken');
const User = require('../models/User');

const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(decoded.id).select('-password');
      next();
    } catch (error) {
      res.status(401);
      throw new Error('Not authorized, token failed');
    }
  }
  if (!token) {
    res.status(401);
    throw new Error('Not authorized, no token');
  }
};

// 👇 THIS WAS MISSING!
// It allows us to pass a list of roles: authorize('director', 'secretary')
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
       res.status(401);
       throw new Error('Not authorized');
    }
    
    if (!roles.includes(req.user.role)) {
      res.status(403);
      throw new Error(`User role ${req.user.role} is not authorized to access this route`);
    }
    next();
  };
};

const directorOnly = (req, res, next) => {
  if (req.user && (req.user.role === 'director' || req.user.role === 'co_director')) {
    next();
  } else {
    res.status(401);
    throw new Error('Not authorized as a director');
  }
};

const superAdminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'superAdmin') {
    next();
  } else {
    res.status(401);
    throw new Error('Not authorized as Super Admin');
  }
};

const adminOrDirector = (req, res, next) => {
  if (req.user && (req.user.role === 'superAdmin' || req.user.role === 'director' || req.user.role === 'co_director')) {
    next();
  } else {
    res.status(401);
    throw new Error('Not authorized');
  }
};

// ✅ Don't forget to export 'authorize' here!
module.exports = { protect, authorize, directorOnly, superAdminOnly, adminOrDirector };