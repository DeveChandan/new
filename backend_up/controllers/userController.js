const { User, Worker, Employer, Admin } = require('../models/User.js');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const emailService = require('../services/emailService');
const mongoose = require('mongoose');
const Job = require('../models/Job.js');
const Otp = require('../models/Otp');
const Conversation = require('../models/Conversation');
const WorkLog = require('../models/WorkLog');
const Document = require('../models/Document.js');
const Application = require('../models/Application.js');
const Rating = require('../models/Rating.js');
const jwt = require('jsonwebtoken');
const recommendationService = require('../services/recommendationService');
const { geocodeAddress } = require('../services/geolocationService');
const { sendOTP } = require('../utils/fast2smsService');
const { getLocale, escapeRegex, getDistance } = require('../utils');
const { translateUser, translateRating, translateJob } = require('../services/translationService');
const { plans, getSubscriptionPlansFromDb } = require('../services/subscriptionService');
const { logActivity } = require('../services/activityService');

const checkMobile = async (req, res) => {
  try {
    const { mobile } = req.body;
    if (!mobile) {
      return res.status(400).json({ message: 'Mobile number is required' });
    }
    const user = await User.findOne({ mobile });
    if (user) {
      return res.json({ exists: true, role: user.role, message: `This number is already registered as ${user.role === 'employer' ? 'an employer' : 'a worker'}.` });
    }
    return res.json({ exists: false });
  } catch (error) {
    console.error('Error in checkMobile:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// Helper to set cookie
const setTokenCookie = (res, token) => {
  const cookieOptions = {
    httpOnly: true,
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', // Use 'none' for cross-site in production if needed, or 'lax' for local
  };
  res.cookie('access_token', token, cookieOptions);
};

const registerUser = async (req, res) => {
  try {
    const { name, email, password, role, mobile, profilePicture, skills, experience, availability, languages, documents, bankDetails, companyName, businessType, gstNumber, qualification, age, expectedSalary } = req.body;

    // Security: only allow worker/employer roles via public registration
    const ALLOWED_ROLES = ['worker', 'employer'];
    if (!role || !ALLOWED_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Invalid role. Must be worker or employer.' });
    }

    if (!name || typeof name !== 'string' || !mobile || typeof mobile !== 'string') {
      return res.status(400).json({ message: 'Name and mobile are required.' });
    }
    if (role === 'employer' && (!email || !password)) {
      return res.status(400).json({ message: 'Email and password are required for employers.' });
    }

    const dupConditions = [{ mobile: mobile.trim() }];
    if (typeof email === 'string' && email.trim()) {
      dupConditions.push({ email: email.trim().toLowerCase() });
    }

    const userExists = await User.findOne({ $or: dupConditions });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Use role-specific discriminator model
    const UserModel = role === 'worker' ? Worker : Employer;
    const user = await UserModel.create({
      name: name.trim(),
      email: typeof email === 'string' && email.trim() ? email.trim().toLowerCase() : undefined,
      password,
      mobile: mobile.trim(),
      profilePicture,
      skills,
      experience,
      availability,
      languages,
      documents,
      bankDetails,
      companyName,
      businessType,
      gstNumber,
      qualification,
      age,
      expectedSalary
    });

    if (user) {
      const token = generateToken(user._id);
      setTokenCookie(res, token);
      logActivity({
        user: user._id,
        userName: user.name,
        userMobile: user.mobile,
        role: user.role,
        action: 'USER_REGISTER',
        category: 'auth',
        description: `${user.name} registered as ${user.role}`,
        req
      });
      return res.status(201).json({ _id: user._id, name: user.name, email: user.email, role: user.role, token });
    }
    return res.status(400).json({ message: 'Invalid user data' });
  } catch (error) {
    console.error('Error in registerUser:', error.message);
    return res.status(500).json({ message: 'Failed to register user' });
  }
};

const initiateRegistration = async (req, res) => {
  try {
    const { name, email, password, role, mobile, workerType, isFresher, gender } = req.body;
    if (!name || !role || !mobile) {
      console.log('Missing basic fields');
      return res.status(400).json({ message: 'Please enter name, role, and mobile number' });
    }

    // Email and password are required for employers, optional for workers
    if (role === 'employer' && (!email || !password)) {
      return res.status(400).json({ message: 'Email and password are required for employers' });
    }

    if (role === 'worker' && (!workerType || workerType.length === 0)) {
      console.log('Missing workerType');
      return res.status(400).json({ message: 'Worker type is required for workers' });
    }
    if (role === 'worker' && !gender) {
      console.log('Missing gender');
      return res.status(400).json({ message: 'Gender is required for workers' });
    }
    if (role === 'worker' && !isFresher && (req.body.experience === undefined || req.body.experience === null)) {
      console.log('Missing experience for experienced worker');
      return res.status(400).json({ message: 'Experience is required for experienced workers' });
    }

    // Mandatory fields for worker: age, qualification, expected salary, languages known
    if (role === 'worker') {
      const ageNum = parseInt(req.body.age);
      if (!req.body.age || isNaN(ageNum) || ageNum < 14 || ageNum > 100) {
        return res.status(400).json({ message: 'Age is required (between 14 and 100 years)' });
      }
      if (!req.body.qualification || typeof req.body.qualification !== 'string' || req.body.qualification.trim() === '') {
        return res.status(400).json({ message: 'Education / Qualification is required' });
      }
      const hasExpectedSalary = (req.body.expectedSalary && (parseFloat(req.body.expectedSalary.min) > 0 || parseFloat(req.body.expectedSalary.max) > 0)) ||
                                (req.body.expectedSalaryMin && parseFloat(req.body.expectedSalaryMin) > 0);
      if (!hasExpectedSalary) {
        return res.status(400).json({ message: 'Expected salary is required' });
      }
      const hasLanguages = req.body.languages && (
        (Array.isArray(req.body.languages) && req.body.languages.length > 0) ||
        (typeof req.body.languages === 'string' && req.body.languages.trim().length > 0)
      );
      if (!hasLanguages) {
        return res.status(400).json({ message: 'At least one known language is required' });
      }
    }

    if (email) {
      const userExists = await User.findOne({ email });
      if (userExists) {
        return res.status(400).json({ message: 'User with this email already exists' });
      }
    }
    const mobileExists = await User.findOne({ mobile });
    if (mobileExists) {
      return res.status(400).json({ message: 'User with this mobile number already exists' });
    }
    const otp = crypto.randomInt(100000, 1000000).toString();
    try {
      // Security: Pre-hash password before saving in Otp.registrationData
      const registrationData = { ...req.body };
      if (registrationData.password && typeof registrationData.password === 'string') {
        const salt = await bcrypt.genSalt(10);
        registrationData.password = await bcrypt.hash(registrationData.password, salt);
        registrationData.isPasswordHashed = true;
      }

      await Otp.deleteMany({ mobile, purpose: 'registration' });
      await Otp.create({ mobile, otp, registrationData, purpose: 'registration', channel: 'sms' });

      // Send OTP via Fast2SMS
      const result = await sendOTP(mobile, otp);

      if (result.development) {
        if (process.env.NODE_ENV !== 'production') {
          console.log(`Development OTP for ${mobile}: ${otp}`);
        }
        res.status(200).json({ message: 'OTP sent successfully (logged to console for development)' });
      } else if (result.success) {
        res.status(200).json({ message: 'OTP sent successfully' });
      } else {
        if (process.env.NODE_ENV !== 'production') {
          console.log(`Development OTP for ${mobile}: ${otp}`);
        }
        res.status(200).json({ message: 'OTP sent (logged to console, Fast2SMS unavailable)' });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: 'Failed to initiate registration and send OTP' });
    }
  } catch (err) {
    console.error('Unexpected error in initiateRegistration:', err);
    res.status(500).json({ message: 'Server error during registration initiation' });
  }
};

const completeRegistration = async (req, res) => {
  const { mobile, otp } = req.body;
  try {
    const otpDoc = await Otp.findOne({ mobile, otp });
    if (!otpDoc || !otpDoc.registrationData) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }
    const {
      name, email, password, role, profilePicture, skills,
      experience, experienceMonths, hourlyRate, availability,
      languages, documents, bankDetails, companyName,
      businessType, gstNumber, workerType, isFresher, gender,
      companyDetails, currentJobTitle, currentCompany, currentSalary, expectedSalary,
      locationName, location, city, state,
      qualification, age
    } = otpDoc.registrationData;

    let queryOptions = [{ mobile }];
    if (email && email.trim() !== '') {
      queryOptions.push({ email });
    }
    const userExists = await User.findOne({ $or: queryOptions });
    if (userExists) {
      await Otp.deleteOne({ _id: otpDoc._id });
      return res.status(400).json({ message: 'User already exists with this email or mobile' });
    }

    // Security: only allow worker/employer roles via public registration
    const ALLOWED_ROLES = ['worker', 'employer'];
    if (!role || !ALLOWED_ROLES.includes(role)) {
      await Otp.deleteOne({ _id: otpDoc._id });
      return res.status(400).json({ message: 'Invalid role. Must be worker or employer.' });
    }

    // Use role-specific discriminator model
    const UserModel = role === 'worker' ? Worker : Employer;

    // Calculate total experience in years (e.g., 2.5 for 2 years 6 months)
    const totalExperience = isFresher ? 0 : (parseFloat(experience) || 0) + ((parseFloat(experienceMonths) || 0) / 12);

    const userData = {
      name, mobile, profilePicture, skills,
      hourlyRate, availability, languages, documents, bankDetails,
      companyName: companyName || (role === 'employer' ? name : undefined),
      businessType, gstNumber, workerType, isFresher
    };

    if (email && email.trim() !== '') {
      userData.email = email;
    } else {
      delete userData.email;
    }

    if (password && password.trim() !== '') {
      userData.password = password;
    }

    if (role === 'worker') {
      userData.experience = Math.max(0, totalExperience);
      userData.currentJobTitle = currentJobTitle;
      userData.currentCompany = currentCompany;
      userData.currentSalary = currentSalary;
      if (expectedSalary && typeof expectedSalary === 'object') {
        userData.expectedSalary = {
          min: Math.max(0, parseFloat(expectedSalary.min) || 0),
          max: Math.max(0, parseFloat(expectedSalary.max) || 0),
          currency: expectedSalary.currency || 'INR',
          period: ['monthly', 'daily', 'hourly'].includes(expectedSalary.period) ? expectedSalary.period : 'monthly'
        };
      }
      userData.gender = gender;
      if (qualification) userData.qualification = qualification;
      if (age) userData.age = Math.max(0, parseInt(age) || 0);
      if (languages) {
        userData.languages = Array.isArray(languages) ? languages : (typeof languages === 'string' ? languages.split(',').map(s => s.trim()).filter(Boolean) : []);
      }

      let workerCity = city || '';
      let workerState = state || '';
      const locName = locationName || (city && state ? `${city}, ${state}` : city || state);
      if (locName) {
        userData.locationName = locName;
        if (!workerCity) {
          const parts = locName.split(',').map(p => p.trim()).filter(Boolean);
          if (parts.length >= 2) {
            workerCity = parts[0];
            if (!workerState) workerState = parts[1];
          } else if (parts.length === 1) {
            workerCity = parts[0];
          }
        }
      }
      userData.city = workerCity;
      userData.state = workerState;

      if (location && location.coordinates && location.coordinates.length === 2) {
        userData.location = {
          type: 'Point',
          coordinates: location.coordinates
        };
      } else if (locName) {
        try {
          const geocoded = await geocodeAddress(locName);
          if (geocoded) {
            userData.location = geocoded;
          }
        } catch (err) {
          console.error('Geocoding error during worker registration:', err);
        }
      }
    }

    if (role === 'employer') {
      userData.companyDetails = companyDetails;
      if (locationName) {
        userData.locationName = locationName;
      }
      userData.city = city || companyDetails?.address?.city || '';
      userData.state = state || companyDetails?.address?.state || '';
    }

    const user = await UserModel.create(userData);

    await Otp.deleteOne({ _id: otpDoc._id });
    if (user) {
      if (user.role === 'worker') {
        recommendationService.findAndNotifyEmployers(user);
      }
      const token = generateToken(user._id);
      setTokenCookie(res, token);
      logActivity({
        user: user._id,
        userName: user.name,
        userMobile: user.mobile,
        role: user.role,
        action: 'USER_REGISTER',
        category: 'auth',
        description: `${user.name} completed registration as ${user.role}`,
        req
      });
      res.status(201).json({ _id: user._id, name: user.name, email: user.email, role: user.role, companyName: user.companyName, token });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Failed to complete registration' });
  }
};

const loginUser = async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email }).select('+password');
    if (user && (await user.matchPassword(password))) {
      if (user.isActive === false || ['suspended', 'deactivated'].includes(user.accountStatus)) {
        return res.status(403).json({ message: 'Account is suspended or deactivated. Please contact support.' });
      }

      user.lastLoginAt = new Date();
      await user.save();

      logActivity({
        user: user._id,
        userName: user.name,
        userMobile: user.mobile,
        role: user.role,
        action: 'USER_LOGIN',
        category: 'auth',
        description: `${user.name} logged in via password`,
        req
      });

      const token = generateToken(user._id);
      setTokenCookie(res, token);
      return res.json({ _id: user._id, name: user.name, email: user.email, role: user.role, companyName: user.companyName, token });
    }
    return res.status(401).json({ message: 'Invalid email or password' });
  } catch (error) {
    console.error('Error in loginUser:', error.message);
    return res.status(500).json({ message: 'Server error during login' });
  }
};

const getUserProfile = async (req, res) => {
  const user = await User.findById(req.user._id).populate('subscription');
  if (user) {
    const documents = await Document.find({ user: user._id });
    const userObject = user.toObject();
    userObject.documents = documents;

    const locale = getLocale(req);
    const finalUser = locale !== 'en' ? await translateUser(userObject, locale) : userObject;

    res.json(finalUser);
  } else {
    res.status(404).json({ message: 'User not found' });
  }
};

const updateUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.name = req.body.name !== undefined ? req.body.name : user.name;
    user.email = req.body.email !== undefined ? req.body.email : user.email;
    if (req.body.password) {
      user.password = req.body.password;
    }
    user.profilePicture = req.body.profilePicture !== undefined ? req.body.profilePicture : user.profilePicture;
    user.skills = req.body.skills !== undefined ? req.body.skills : user.skills;
    user.experience = req.body.experience !== undefined ? Math.max(0, parseFloat(req.body.experience) || 0) : user.experience;
    user.hourlyRate = req.body.hourlyRate !== undefined ? req.body.hourlyRate : user.hourlyRate;
    user.availability = req.body.availability !== undefined ? req.body.availability : user.availability;
    if (req.body.languages !== undefined) {
      user.languages = Array.isArray(req.body.languages) ? req.body.languages : (typeof req.body.languages === 'string' ? req.body.languages.split(',').map(s => s.trim()).filter(Boolean) : []);
    }
    if (req.body.qualification !== undefined) {
      user.qualification = req.body.qualification;
    }
    if (req.body.age !== undefined) {
      user.age = req.body.age ? parseInt(req.body.age) : undefined;
    }
    user.locationName = req.body.locationName !== undefined ? req.body.locationName : user.locationName;

    if (req.body.city !== undefined) {
      user.city = req.body.city;
    } else if (req.body.locationName) {
      const parts = req.body.locationName.split(',').map(p => p.trim()).filter(Boolean);
      if (parts.length >= 1 && !user.city) user.city = parts[0];
    }
    if (req.body.state !== undefined) {
      user.state = req.body.state;
    }

    // Geocoding: only for workers who require 2dsphere location matching
    if (req.body.coordinates && req.body.coordinates.latitude && req.body.coordinates.longitude) {
      user.location = {
        type: 'Point',
        coordinates: [Number(req.body.coordinates.longitude), Number(req.body.coordinates.latitude)]
      };
    } else if (user.role === 'worker' && req.body.locationName && (!user.location || !user.location.coordinates || user.location.coordinates.length !== 2)) {
      try {
        const location = await geocodeAddress(req.body.locationName);
        if (location) {
          user.location = location;
        }
      } catch (geoErr) {
        console.warn('Geocoding failed during profile update:', geoErr.message);
      }
    }

    if (req.body.documents !== undefined) {
      user.documents = req.body.documents;
    }
    user.bankDetails = req.body.bankDetails !== undefined ? req.body.bankDetails : user.bankDetails;
    user.companyName = req.body.companyName !== undefined ? req.body.companyName : user.companyName;
    user.businessType = req.body.businessType !== undefined ? req.body.businessType : user.businessType;
    user.gstNumber = req.body.gstNumber !== undefined ? req.body.gstNumber : user.gstNumber;

    if (user.role === 'employer' && req.body.companyDetails) {
      const existing = user.companyDetails?.toObject ? user.companyDetails.toObject() : (user.companyDetails || {});
      const incoming = req.body.companyDetails || {};

      // Deep merge address
      const existingAddress = existing.address || {};
      const incomingAddress = incoming.address || {};
      const mergedAddress = {
        street: incomingAddress.street !== undefined ? incomingAddress.street : existingAddress.street,
        city: incomingAddress.city !== undefined ? incomingAddress.city : existingAddress.city,
        state: incomingAddress.state !== undefined ? incomingAddress.state : existingAddress.state,
        pincode: incomingAddress.pincode !== undefined ? incomingAddress.pincode : existingAddress.pincode,
        mapsLink: incomingAddress.mapsLink !== undefined ? incomingAddress.mapsLink : existingAddress.mapsLink,
      };

      // Deep merge contactPerson
      const existingContact = existing.contactPerson || {};
      const incomingContact = incoming.contactPerson || {};
      const mergedContact = {
        name: incomingContact.name !== undefined ? incomingContact.name : existingContact.name,
        designation: incomingContact.designation !== undefined ? incomingContact.designation : existingContact.designation,
        phone: incomingContact.phone !== undefined ? incomingContact.phone : existingContact.phone,
        email: incomingContact.email !== undefined ? incomingContact.email : existingContact.email,
      };

      // Clean foundedYear: ensure valid number or null
      let foundedYearVal = incoming.foundedYear !== undefined ? incoming.foundedYear : existing.foundedYear;
      if (foundedYearVal === '' || foundedYearVal === null || foundedYearVal === undefined || isNaN(Number(foundedYearVal))) {
        foundedYearVal = null;
      } else {
        foundedYearVal = Number(foundedYearVal);
      }

      const incomingDocs = incoming.documents && typeof incoming.documents === 'object' ? incoming.documents : null;
      user.companyDetails = {
        ...existing,
        description: incoming.description !== undefined ? incoming.description : existing.description,
        website: incoming.website !== undefined ? incoming.website : existing.website,
        employeeCount: incoming.employeeCount !== undefined ? incoming.employeeCount : existing.employeeCount,
        address: mergedAddress,
        contactPerson: mergedContact,
        documents: incomingDocs
          ? {
              gstCertificate: incomingDocs.gstCertificate !== undefined ? incomingDocs.gstCertificate : existing.documents?.gstCertificate,
              panCard: incomingDocs.panCard !== undefined ? incomingDocs.panCard : existing.documents?.panCard,
            }
          : existing.documents,
        foundedYear: foundedYearVal,
        verificationStatus: existing.verificationStatus || 'pending',
        isProfileComplete: existing.isProfileComplete || false,
      };

      // Sync top-level user.city and user.state from address if available
      if (mergedAddress.city) user.city = mergedAddress.city;
      if (mergedAddress.state) user.state = mergedAddress.state;
    }

    user.workerType = req.body.workerType !== undefined ? req.body.workerType : user.workerType;
    user.isFresher = req.body.isFresher !== undefined ? req.body.isFresher : user.isFresher;

    // Normalize gender: case-insensitive match for enum ['Male', 'Female', 'Other']
    if (req.body.gender !== undefined) {
      if (!req.body.gender || (typeof req.body.gender === 'string' && req.body.gender.trim() === '')) {
        user.gender = undefined;
      } else if (typeof req.body.gender === 'string') {
        const normalized = req.body.gender.trim().charAt(0).toUpperCase() + req.body.gender.trim().slice(1).toLowerCase();
        if (['Male', 'Female', 'Other'].includes(normalized)) {
          user.gender = normalized;
        } else {
          user.gender = undefined;
        }
      }
    }

    user.bio = req.body.bio !== undefined ? req.body.bio : user.bio;
    if (req.body.expectedSalary !== undefined && typeof req.body.expectedSalary === 'object' && req.body.expectedSalary !== null) {
      user.expectedSalary = {
        min: Math.max(0, parseFloat(req.body.expectedSalary.min) || 0),
        max: Math.max(0, parseFloat(req.body.expectedSalary.max) || 0),
        currency: req.body.expectedSalary.currency || 'INR',
        period: ['monthly', 'daily', 'hourly'].includes(req.body.expectedSalary.period) ? req.body.expectedSalary.period : 'monthly'
      };
    }

    if (user.isFresher) {
      user.experience = 0;
    }

    const updatedUser = await user.save();
    const token = generateToken(updatedUser._id);
    setTokenCookie(res, token);

    // Return the full updated public profile object so clients have fresh data immediately
    const publicProfile = updatedUser.getPublicProfile ? updatedUser.getPublicProfile() : updatedUser.toObject();
    publicProfile.token = token;
    return res.json(publicProfile);
  } catch (error) {
    console.error('Error in updateUserProfile:', error);
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors || {}).map(e => e.message);
      return res.status(400).json({ message: messages.join(', ') || 'Validation error' });
    }
    return res.status(500).json({ message: error.message || 'Server error updating profile' });
  }
};

const getWorkerDashboard = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user || user.role !== 'worker') {
      return res.status(404).json({ message: 'Worker not found' });
    }
    const appliedJobs = await Application.find({ worker: req.user._id }).populate({ path: 'job', select: 'title employer', populate: { path: 'employer', select: 'name companyName' } }).sort({ appliedDate: -1 });

    const validAppliedJobs = appliedJobs.filter(app => app.job);

    const activeApplications = validAppliedJobs.filter(app => app.status === 'pending' || app.status === 'approved').length;
    const hiringRequests = validAppliedJobs.filter(app => app.status === 'offered').length;

    // Count jobs where worker is assigned and currently in-progress
    const assignedJobs = await Job.countDocuments({
      'workers': {
        $elemMatch: {
          workerId: req.user._id,
          status: 'in-progress'
        }
      }
    });
    const appliedJobIds = validAppliedJobs.map(app => app.job._id);

    let recommendedJobsQuery = {
      _id: { $nin: appliedJobIds },
      status: { $in: ['open', 'in-progress'] } // Only recommend active jobs
    };

    let recommendedJobs = [];

    // Only fetch recommendations if worker has a defined workerType
    // This strictly filters by role and prevents mismatched skills from bypassing workerType
    if (user.workerType && user.workerType.length > 0) {
      recommendedJobsQuery.workerType = { $in: user.workerType };

      // Try geospatial query if user has location
      if (user.location && user.location.coordinates && user.location.coordinates.length === 2) {
        try {
          const geoQuery = {
            ...recommendedJobsQuery,
            location: {
              $near: {
                $geometry: {
                  type: 'Point',
                  coordinates: user.location.coordinates,
                },
                $maxDistance: 50000, // 50km
              },
            },
          };

          recommendedJobs = await Job.find(geoQuery)
            .populate('employer', 'name companyName')
            .limit(5);
        } catch (geoError) {
          // Fallback to non-geospatial query if index is missing
          console.warn('Geospatial query failed, falling back to city/non-geospatial query:', geoError.message);

          if (user.city) {
            const cityEscaped = escapeRegex(user.city.trim());
            recommendedJobs = await Job.find({
              ...recommendedJobsQuery,
              $or: [
                { 'location.city': { $regex: cityEscaped, $options: 'i' } },
                { 'location.address': { $regex: cityEscaped, $options: 'i' } }
              ]
            }).populate('employer', 'name companyName').limit(5);
          }

          if (recommendedJobs.length === 0) {
            recommendedJobs = await Job.find(recommendedJobsQuery)
              .populate('employer', 'name companyName')
              .limit(5);
          }
        }
      } else {
        // No coordinates, match by worker city if available
        if (user.city) {
          const cityEscaped = escapeRegex(user.city.trim());
          recommendedJobs = await Job.find({
            ...recommendedJobsQuery,
            $or: [
              { 'location.city': { $regex: cityEscaped, $options: 'i' } },
              { 'location.address': { $regex: cityEscaped, $options: 'i' } }
            ]
          }).populate('employer', 'name companyName').limit(5);
        }

        if (recommendedJobs.length === 0) {
          recommendedJobs = await Job.find(recommendedJobsQuery)
            .populate('employer', 'name companyName')
            .limit(5);
        }
      }
    }

    const recentApplications = validAppliedJobs.map(app => ({
      _id: app.job._id,
      applicationId: app._id,
      title: app.job.title,
      employer: app.job.employer,
      status: app.status,
      appliedDate: app.appliedDate
    }));

    // Calculate actual worker earnings from completed jobs
    const completedJobs = await Job.find({
      'workers.workerId': req.user._id,
      status: 'closed',
    }).select('salary');
    const totalEarnings = completedJobs.reduce((sum, job) => sum + (job.salary || 0), 0);

    const Notification = require('../models/Notification');
    const messageCount = await Notification.countDocuments({ userId: user._id, type: 'new_message', isRead: false });

    // Translation
    const locale = getLocale(req);
    if (locale !== 'en') {
      recommendedJobs = await Promise.all(
        recommendedJobs.map(job => translateJob(job, locale))
      );
    }

    res.json({ activeApplications, assignedJobs, hiringRequests, recommendedJobs, recentApplications, totalEarnings, messages: messageCount });
  } catch (error) {
    console.error('Error in getWorkerDashboard:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const getEmployerDashboard = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('role');
    if (!user || user.role !== 'employer') {
      return res.status(404).json({ message: 'Employer not found' });
    }

    const employerJobIdsResponse = await Job.find({ employer: user._id }).select('_id');
    const employerJobIds = employerJobIdsResponse.map(job => job._id);

    // If employer has no jobs, return early with zeros
    if (employerJobIds.length === 0) {
      return res.json({
        activeJobs: 0,
        totalApplicants: 0,
        openApplications: 0,
        closedApplications: 0,
        hireRequests: 0,
        totalLifetimeHireRequests: 0,
        hires: 0,
        recentApplications: []
      });
    }

    const [
      activeJobs,
      totalApplicants,
      openApplications,
      closedApplications,
      hireRequests,
      totalLifetimeHireRequests,
      hiredApplications,
      recentApplications
    ] = await Promise.all([
      Job.countDocuments({ employer: user._id, status: { $in: ['open', 'in-progress'] } }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: { $in: ['pending', 'approved', 'rejected', 'hired'] } }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: 'pending' }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: { $in: ['reject', 'offerRejected'] } }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: 'offered' }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: { $in: ['offered', 'offerAccepted', 'rejected'] } }),
      Application.find({ job: { $in: employerJobIds }, status: { $in: ['hired', 'offerAccepted'] } }).select('worker'),
      Application.find({ job: { $in: employerJobIds } })
        .populate('worker', 'name email mobile availability rating profilePicture experience isFresher workerType skills qualification age languages expectedSalary')
        .populate('job', 'title')
        .sort({ appliedDate: -1 })
        .limit(5)
    ]);

    const hiredWorkerIds = new Set(hiredApplications.map(app => app.worker.toString()));
    const hires = hiredWorkerIds.size;

    res.json({
      activeJobs,
      totalApplicants,
      openApplications,
      closedApplications,
      hireRequests,
      totalLifetimeHireRequests,
      hires,
      recentApplications
    });
  } catch (error) {
    console.error("Error in getEmployerDashboard:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const searchWorkers = async (req, res) => {
  const { keyword, skills, location, availability, workerType, jobId, qualification, language, lat, lng, sortBy } = req.query;
  const query = { role: 'worker' };
  const mongoose = require('mongoose');

  let refLat = lat ? parseFloat(lat) : null;
  let refLon = lng ? parseFloat(lng) : null;

  try {
    // If jobId is provided, prioritize job-based recommendations
    if (typeof jobId === 'string' && mongoose.Types.ObjectId.isValid(jobId)) {
      const job = await Job.findById(jobId);
      if (job) {
        // 1. Worker Type Match (Exact)
        if (job.workerType && job.workerType.length > 0) {
          query.workerType = { $in: job.workerType };
        }

        // 2. Skills Match (Optional/Partial)
        if (job.skills && job.skills.length > 0) {
          query.skills = { $in: job.skills };
        }

        // If coordinates not passed in query, use job's coordinates as reference
        if ((refLat == null || refLon == null) && job.location && job.location.coordinates && job.location.coordinates.length === 2) {
          refLon = job.location.coordinates[0];
          refLat = job.location.coordinates[1];
        }
      }
    }

    // Fall back to employer profile coordinates if still not set
    if ((refLat == null || refLon == null) && req.user && req.user.location && req.user.location.coordinates && req.user.location.coordinates.length === 2) {
      refLon = req.user.location.coordinates[0];
      refLat = req.user.location.coordinates[1];
    }
  } catch (err) {
    console.error("Error applying job-based filters:", err);
  }

  if (typeof keyword === 'string' && keyword.trim()) {
    query.name = { $regex: escapeRegex(keyword.trim()), $options: 'i' };
  }
  if (typeof skills === 'string' && skills.trim()) {
    query.skills = { $in: skills.split(',').map(s => s.trim()).filter(Boolean) };
  }
  if (typeof location === 'string' && location.trim()) {
    query.locationName = { $regex: escapeRegex(location.trim()), $options: 'i' };
  }
  if (typeof availability === 'string' && availability.trim()) {
    query.availability = availability.trim();
  }
  if (typeof workerType === 'string' && workerType.trim()) {
    query.workerType = workerType.trim();
  }
  if (typeof qualification === 'string' && qualification.trim()) {
    query.qualification = qualification.trim();
  }
  if (typeof language === 'string' && language.trim()) {
    query.languages = { $in: [language.trim()] };
  }
  try {
    const workers = await User.find(query).select('-password -bankDetails').limit(100);

    let unlockedWorkerIds = new Set();
    if (req.user && req.user.role === 'employer') {
      const Subscription = require('../models/Subscription');
      const subscription = await Subscription.findOne({
        employer: req.user._id,
        status: 'active',
        endDate: { $gte: new Date() }
      });
      if (subscription && subscription.unlockedWorkers) {
        unlockedWorkerIds = new Set(subscription.unlockedWorkers.map(id => id.toString()));
      }
    }

    const workerIds = workers.map(w => w._id);
    const ratingCountsAgg = workerIds.length > 0
      ? await Rating.aggregate([
          { $match: { user: { $in: workerIds } } },
          { $group: { _id: '$user', count: { $sum: 1 } } }
        ])
      : [];
    const ratingCountMap = new Map(ratingCountsAgg.map(r => [r._id.toString(), r.count]));

    // Attach review counts and calculate distance for all found workers
    const workersWithReviewCount = workers.map((worker) => {
      const workerObj = worker.toObject();
      const reviewCount = ratingCountMap.get(worker._id.toString()) || 0;
      workerObj.reviews = Array.from({ length: reviewCount });
      workerObj.reviewCount = reviewCount;

      const isSelf = req.user && req.user._id.toString() === worker._id.toString();
      const isAdmin = req.user && req.user.role === 'admin';
      const isUnlocked = unlockedWorkerIds.has(worker._id.toString());

      if (!isSelf && !isAdmin) {
        delete workerObj.bankDetails;
      }

      if (!isSelf && !isAdmin && !isUnlocked) {
        delete workerObj.mobile;
        delete workerObj.email;
        delete workerObj.documents;
      }

      // Compute distance in km if reference coordinates and worker coordinates exist
      if (refLat != null && refLon != null && worker.location && worker.location.coordinates && worker.location.coordinates.length === 2) {
        const wLon = worker.location.coordinates[0];
        const wLat = worker.location.coordinates[1];
        if (wLat && wLon && (wLat !== 0 || wLon !== 0)) {
          const dist = getDistance(refLat, refLon, wLat, wLon);
          workerObj.distance = Math.round(dist * 10) / 10;
        }
      }

      return workerObj;
    });

    if (sortBy === 'distance') {
      workersWithReviewCount.sort((a, b) => {
        if (a.distance == null && b.distance == null) return 0;
        if (a.distance == null) return 1;
        if (b.distance == null) return -1;
        return a.distance - b.distance;
      });
    }

    const locale = getLocale(req);
    const finalWorkers = locale !== 'en'
      ? await Promise.all(workersWithReviewCount.map(w => translateUser(w, locale)))
      : workersWithReviewCount;

    res.json(finalWorkers);
  } catch (error) {
    console.error('Error in searchWorkers:', error.message);
    res.status(500).json({ message: 'Server Error' });
  }
};

const getPublicUserProfile = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password').populate('subscription');

    if (user) {
      let userObject = user.toObject();
      const documents = await Document.find({ user: user._id });
      userObject.documents = documents;

      const reviewCount = await Rating.countDocuments({ user: user._id });
      userObject.reviews = Array.from({ length: reviewCount });
      // Compute distance if employer coords or query params provided
      let refLat = req.query.lat ? parseFloat(req.query.lat) : null;
      let refLon = req.query.lng ? parseFloat(req.query.lng) : null;
      if ((refLat == null || refLon == null) && req.user && req.user.location && req.user.location.coordinates && req.user.location.coordinates.length === 2) {
        refLon = req.user.location.coordinates[0];
        refLat = req.user.location.coordinates[1];
      }

      if (refLat != null && refLon != null && user.location && user.location.coordinates && user.location.coordinates.length === 2) {
        const wLon = user.location.coordinates[0];
        const wLat = user.location.coordinates[1];
        if (wLat && wLon && (wLat !== 0 || wLon !== 0)) {
          const dist = getDistance(refLat, refLon, wLat, wLon);
          userObject.distance = Math.round(dist * 10) / 10;
        }
      }

      // Check if the requester is the user themselves or an admin
      const isSelf = req.user._id.toString() === user._id.toString();
      const isAdmin = req.user.role === 'admin';

      const locale = getLocale(req);

      if (isSelf || isAdmin) {
        const finalUser = locale !== 'en' ? await translateUser(userObject, locale) : userObject;
        res.json(finalUser);
        return;
      }

      // If user is an employer, check if they have unlocked this profile
      if (req.user.role === 'employer') {
        const Subscription = require('../models/Subscription');
        const subscription = await Subscription.findOne({
          employer: req.user._id,
          status: 'active',
          endDate: { $gte: new Date() }
        });

        const isUnlocked = subscription && subscription.unlockedWorkers && subscription.unlockedWorkers.some(id => id.toString() === user._id.toString());

        if (isUnlocked) {
          delete userObject.bankDetails;
          const finalUser = locale !== 'en' ? await translateUser(userObject, locale) : userObject;
          res.json(finalUser);
          return;
        }
      }

      // Hide bank details from anyone other than self or admin
      if (!isSelf && !isAdmin) {
        delete userObject.bankDetails;
      }

      // If not self, admin, or unlocked employer, hide sensitive contact info
      delete userObject.mobile;
      delete userObject.email;
      delete userObject.documents; // Hide documents too if strictly private
      // Keep name, skills, experience, location, etc.

      const finalUser = locale !== 'en' ? await translateUser(userObject, locale) : userObject;
      res.json(finalUser);
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    console.error('Error in getPublicUserProfile:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const getEmployerAnalytics = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('role');
    if (!user || user.role !== 'employer') {
      return res.status(404).json({ message: 'Employer not found' });
    }

    const jobs = await Job.find({ employer: user._id });
    const employerJobIds = jobs.map(job => job._id);

    if (employerJobIds.length === 0) {
      return res.json({
        activeJobs: 0,
        totalApplicants: 0,
        openApplications: 0,
        closedApplications: 0,
        hireRequests: 0,
        totalLifetimeHireRequests: 0,
        hires: 0,
        totalSpent: 0,
        hiresBySkill: [],
        jobBreakdown: []
      });
    }

    const [
      activeJobsCount,
      totalApplicants,
      openApplications,
      closedApplications,
      hireRequests,
      totalLifetimeHireRequests,
      hiredApplications,
      totalSpentResult,
      hiresBySkill,
      applicationStatsByJob
    ] = await Promise.all([
      Job.countDocuments({ employer: user._id, status: { $in: ['open', 'in-progress'] } }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: { $in: ['pending', 'approved', 'rejected', 'hired'] } }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: 'pending' }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: 'rejected' }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: 'offered' }),
      Application.countDocuments({ job: { $in: employerJobIds }, status: { $in: ['offered', 'offerAccepted', 'offerRejected'] } }),
      Application.find({ job: { $in: employerJobIds }, status: { $in: ['hired', 'offerAccepted'] } }).select('worker'),
      Job.aggregate([
        { $match: { employer: user._id } },
        { 
          $project: { 
            salary: 1, 
            workType: 1, 
            durationDays: 1,
            status: 1,
            completedWorkers: {
              $filter: {
                input: { $ifNull: ["$workers", []] },
                as: "worker",
                cond: { 
                  $or: [
                    { $eq: ["$$worker.status", "completed"] },
                    { $in: ["$status", ["completed", "done"]] }
                  ]
                }
              }
            }
          } 
        },
        { $unwind: { path: "$completedWorkers", preserveNullAndEmptyArrays: false } },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $multiply: [
                  "$salary",
                  { $cond: [{ $eq: ["$workType", "temporary"] }, { $ifNull: ["$durationDays", 1] }, 1] }
                ]
              }
            }
          }
        }
      ]),
      Application.aggregate([
        { $match: { job: { $in: employerJobIds }, status: { $in: ['hired', 'offerAccepted'] } } },
        { $lookup: { from: 'users', localField: 'worker', foreignField: '_id', as: 'workerInfo' } },
        { $unwind: '$workerInfo' },
        { $unwind: '$workerInfo.skills' },
        { $group: { _id: '$workerInfo.skills', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]),
      Application.aggregate([
        { $match: { job: { $in: employerJobIds } } },
        {
          $group: {
            _id: '$job',
            applicantCount: { $sum: 1 },
            hireCount: {
              $sum: {
                $cond: [{ $in: ['$status', ['hired', 'offerAccepted']] }, 1, 0]
              }
            }
          }
        }
      ])
    ]);

    const hires = new Set(hiredApplications.map(app => app.worker.toString())).size;
    const totalSpent = totalSpentResult.length > 0 ? totalSpentResult[0].total : 0;

    // Create a map for quick lookup of application stats
    const statsMap = applicationStatsByJob.reduce((acc, stat) => {
      acc[stat._id.toString()] = stat;
      return acc;
    }, {});

    const jobBreakdown = jobs.map(job => {
      const stats = statsMap[job._id.toString()] || { applicantCount: 0, hireCount: 0 };
      return {
        _id: job._id,
        title: job.title,
        totalOpenings: job.totalOpenings,
        status: job.status,
        applicants: stats.applicantCount,
        hires: stats.hireCount
      };
    });

    res.json({
      activeJobs: activeJobsCount,
      totalApplicants,
      openApplications,
      closedApplications,
      hireRequests,
      totalLifetimeHireRequests,
      hires,
      totalSpent,
      hiresBySkill,
      jobBreakdown
    });
  } catch (error) {
    console.error("Error in getEmployerAnalytics:", error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const getWorkerCompletedJobs = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ message: 'Invalid user ID' });
    }
    const jobs = await Job.find({ 'workers.workerId': userId, 'workers.status': { $in: ['completed', 'in-progress'] } }).populate('employer', 'name companyName').sort({ 'workers.completedAt': -1 }).lean();
    const Rating = require('../models/Rating');
    const jobsWithRatings = await Promise.all(jobs.map(async (job) => {
      const workerEntry = job.workers.find(w => w.workerId.toString() === userId && (w.status === 'completed' || w.status === 'in-progress'));
      if (!workerEntry) return null;
      let rating = await Rating.findOne({ job: job._id, user: userId, ratedBy: job.employer._id }).lean();

      const locale = getLocale(req);
      if (locale !== 'en' && rating) {
        rating = await translateRating(rating, locale);
      }

      const title = locale !== 'en' && job.title ? (await translateJob(job, locale)).title : job.title;

      return { _id: job._id, title: title, employer: { _id: job.employer._id, name: job.employer.name || job.employer.companyName }, status: workerEntry.status, assignedAt: workerEntry.assignedAt, completedAt: workerEntry.completedAt, rating: rating ? { rating: rating.rating, review: rating.review, createdAt: rating.createdAt } : null };
    }));
    const validJobs = jobsWithRatings.filter(job => job !== null);
    res.json(validJobs);
  } catch (error) {
    console.error('Error in getWorkerCompletedJobs:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const updateCompanyProfile = async (req, res) => {
  try {
    const { userId } = req.params;

    // Security: ensure the authenticated user can only update their own profile
    if (req.user._id.toString() !== userId) {
      return res.status(403).json({ message: 'Not authorized to update this profile' });
    }

    const { companyName, businessType, description, website, foundedYear, employeeCount, address, contactPerson, documents, isProfileComplete } = req.body;
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (user.role !== 'employer') {
      return res.status(403).json({ message: 'Only employers can update company profile' });
    }
    // Update top-level employer fields
    if (companyName) user.companyName = companyName;
    if (businessType) user.businessType = businessType;
    // Update nested companyDetails
    user.companyDetails = { ...user.companyDetails, description: description || user.companyDetails?.description, website: website || user.companyDetails?.website, foundedYear: foundedYear || user.companyDetails?.foundedYear, employeeCount: employeeCount || user.companyDetails?.employeeCount, address: address ? { ...user.companyDetails?.address, ...address } : user.companyDetails?.address, contactPerson: contactPerson ? { ...user.companyDetails?.contactPerson, ...contactPerson } : user.companyDetails?.contactPerson, documents: documents ? { ...user.companyDetails?.documents, ...documents } : user.companyDetails?.documents, isProfileComplete: isProfileComplete !== undefined ? isProfileComplete : user.companyDetails?.isProfileComplete };
    const updatedUser = await user.save();
    res.json({ _id: updatedUser._id, name: updatedUser.name, email: updatedUser.email, role: updatedUser.role, companyName: updatedUser.companyName, businessType: updatedUser.businessType, companyDetails: updatedUser.companyDetails });
  } catch (error) {
    console.error('Error in updateCompanyProfile:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const updateSubscription = async (req, res) => {
  try {
    const { userId, planType } = req.body;
    const Subscription = require('../models/Subscription');
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    let subscription = await Subscription.findOne({ employer: userId });
    const dbPlans = await getSubscriptionPlansFromDb();
    const selectedPlan = dbPlans[planType];
    if (!selectedPlan) {
      return res.status(400).json({ message: 'Invalid plan type' });
    }
    if (subscription) {
      subscription.planType = planType;
      subscription.maxActiveJobs = selectedPlan.maxActiveJobs;
      subscription.maxDatabaseUnlocks = selectedPlan.maxDatabaseUnlocks;
      subscription.price = selectedPlan.price;
      const startDate = new Date();
      const endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + selectedPlan.duration);
      subscription.startDate = startDate;
      subscription.endDate = endDate;
      subscription.status = 'active';
      await subscription.save();
    } else {
      const startDate = new Date();
      const endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + selectedPlan.duration);
      subscription = await Subscription.create({
        employer: userId,
        planType,
        maxActiveJobs: selectedPlan.maxActiveJobs,
        maxDatabaseUnlocks: selectedPlan.maxDatabaseUnlocks,
        price: selectedPlan.price,
        startDate,
        endDate,
        status: 'active'
      });
    }
    res.json(subscription);
  } catch (error) {
    console.error('Error in updateSubscription:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};



// Unlock worker profile (costs 1 database unlock)
const unlockWorkerProfile = async (req, res) => {
  try {
    const workerId = req.params.id;
    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(workerId)) {
      return res.status(400).json({ message: 'Invalid worker ID' });
    }

    const targetWorker = await User.findById(workerId).select('role');
    if (!targetWorker || targetWorker.role !== 'worker') {
      return res.status(404).json({ message: 'Worker not found' });
    }

    const subscription = req.subscription;

    const isAlreadyUnlocked = subscription.unlockedWorkers && subscription.unlockedWorkers.some(id => id.toString() === workerId);
    let updatedSubscription = subscription;

    if (!isAlreadyUnlocked) {
      const Subscription = require('../models/Subscription');
      // Atomic update with strict size limits to prevent double-charging or surpassing limit
      updatedSubscription = await Subscription.findOneAndUpdate(
        {
          _id: subscription._id,
          unlockedWorkers: { $ne: workerId },
          $expr: { $lt: ["$databaseUnlocksUsed", "$maxDatabaseUnlocks"] }
        },
        {
          $inc: { databaseUnlocksUsed: 1 },
          $push: { unlockedWorkers: workerId }
        },
        { new: true }
      );

      if (!updatedSubscription) {
        // Concurrency catch: did it fail because max was reached, or because another concurrent request just unlocked them?
        updatedSubscription = await Subscription.findById(subscription._id);
        if (!updatedSubscription.unlockedWorkers.some(id => id.toString() === workerId)) {
          return res.status(403).json({ message: 'Database unlock limit reached. Please upgrade your plan.' });
        }
      }
    }

    // Get full worker profile with contact details (excluding password/bankDetails)
    const worker = await User.findById(workerId)
      .select('+mobile +email -password -bankDetails')
      .populate('completedJobs');

    if (!worker) {
      return res.status(404).json({ message: 'Worker not found' });
    }

    logActivity({
      user: req.user._id,
      userName: req.user.name,
      userMobile: req.user.mobile,
      role: 'employer',
      action: 'WORKER_PROFILE_UNLOCKED',
      category: 'profile',
      description: `Unlocked contact details for worker ${worker.name}`,
      metadata: { workerId: worker._id, workerName: worker.name },
      req
    });

    res.status(200).json({
      worker,
      unlocksRemaining: updatedSubscription.maxDatabaseUnlocks - updatedSubscription.databaseUnlocksUsed,
      unlocksUsed: updatedSubscription.databaseUnlocksUsed,
      maxUnlocks: updatedSubscription.maxDatabaseUnlocks
    });
  } catch (error) {
    console.error('Error in unlockWorkerProfile:', error.message);
    res.status(500).json({ message: 'Failed to unlock worker profile' });
  }
};

const updatePushToken = async (req, res) => {
  const { pushToken, platform = 'android', deviceName } = req.body;

  if (!pushToken) {
    return res.status(400).json({ message: 'Push token is required' });
  }

  try {
    // 1. Remove this specific token from other users (in case device was re-assigned/sold)
    await Promise.all([
      User.updateMany(
        { pushToken, _id: { $ne: req.user._id } },
        { $unset: { pushToken: 1 } }
      ),
      User.updateMany(
        { 'pushTokens.token': pushToken, _id: { $ne: req.user._id } },
        { $pull: { pushTokens: { token: pushToken } } }
      )
    ]);

    // 2. Fetch current user with push tokens
    const user = await User.findById(req.user._id).select('+pushTokens +pushToken');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Set legacy field
    user.pushToken = pushToken;

    // Ensure pushTokens array exists
    if (!user.pushTokens) {
      user.pushTokens = [];
    }

    // Check if token already exists in array
    const existingIndex = user.pushTokens.findIndex(item => item.token === pushToken);
    if (existingIndex > -1) {
      user.pushTokens[existingIndex].lastUsedAt = new Date();
      if (platform) user.pushTokens[existingIndex].platform = platform;
      if (deviceName) user.pushTokens[existingIndex].deviceName = deviceName;
    } else {
      user.pushTokens.push({
        token: pushToken,
        platform: platform || 'android',
        deviceName: deviceName || 'Mobile Device',
        lastUsedAt: new Date()
      });
    }

    // Limit stored devices to top 5 most recent
    if (user.pushTokens.length > 5) {
      user.pushTokens.sort((a, b) => new Date(b.lastUsedAt) - new Date(a.lastUsedAt));
      user.pushTokens = user.pushTokens.slice(0, 5);
    }

    await user.save();
    console.log(`✅ [UserController] Push token registered for user ${user._id} (${user.pushTokens.length} active devices)`);
    
    res.json({ message: 'Push token updated successfully', devicesCount: user.pushTokens.length });
  } catch (error) {
    console.error('Error updating push token:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword) {
    return res.status(400).json({ message: 'Current password is required' });
  }

  if (!newPassword) {
    return res.status(400).json({ message: 'New password is required' });
  }

  // Security: enforce minimum password length
  if (newPassword.length < 6) {
    return res.status(400).json({ message: 'Password must be at least 6 characters long' });
  }

  try {
    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    user.passwordChangedAt = new Date(Date.now() - 1000);
    await user.save();

    logActivity({
      user: req.user._id,
      userName: req.user.name,
      userMobile: req.user.mobile,
      role: req.user.role,
      action: 'PASSWORD_CHANGED',
      category: 'auth',
      description: `${req.user.name} changed account password`,
      req
    });

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

/**
 * Initiate mobile number change by sending OTP to the new mobile number
 */
const initiateChangeMobile = async (req, res) => {
  try {
    const { newMobile } = req.body;

    if (!newMobile) {
      return res.status(400).json({ message: 'New mobile number is required' });
    }

    const cleanMobile = newMobile.toString().trim();
    // Validate standard 10-digit mobile number
    const mobileRegex = /^[6-9]\d{9}$/;
    if (!mobileRegex.test(cleanMobile)) {
      return res.status(400).json({ message: 'Please enter a valid 10-digit mobile number' });
    }

    const currentUser = await User.findById(req.user._id);
    if (!currentUser) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (currentUser.mobile === cleanMobile) {
      return res.status(400).json({ message: 'New mobile number cannot be the same as current mobile number' });
    }

    // Check if newMobile already registered to another account
    const existingUser = await User.findOne({ mobile: cleanMobile });
    if (existingUser) {
      return res.status(400).json({ message: 'This mobile number is already registered with another account' });
    }

    // Generate secure 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    // Delete any existing pending change_mobile OTPs for this user or number
    await Otp.deleteMany({
      $or: [
        { mobile: cleanMobile, purpose: 'change_mobile' },
        { userId: req.user._id, purpose: 'change_mobile' }
      ]
    });

    // Save OTP to DB
    await Otp.create({
      mobile: cleanMobile,
      otp,
      userId: req.user._id,
      purpose: 'change_mobile'
    });

    // Send OTP via Fast2SMS
    const result = await sendOTP(cleanMobile, otp);

    if (process.env.NODE_ENV !== 'production' || result.development) {
      console.log(`📲 [ChangeMobile] Development OTP for ${cleanMobile}: ${otp}`);
    }

    res.status(200).json({
      success: true,
      message: 'OTP sent successfully to the new mobile number',
      mobile: cleanMobile
    });
  } catch (error) {
    console.error('Error in initiateChangeMobile:', error);
    res.status(500).json({ message: 'Failed to send OTP for mobile number change' });
  }
};

/**
 * Verify OTP and update mobile number
 */
const verifyChangeMobile = async (req, res) => {
  try {
    const { newMobile, otp } = req.body;

    if (!newMobile || !otp) {
      return res.status(400).json({ message: 'Mobile number and OTP are required' });
    }

    const cleanMobile = newMobile.toString().trim();
    const cleanOtp = otp.toString().trim();

    // Find valid OTP record
    const otpDoc = await Otp.findOne({
      mobile: cleanMobile,
      otp: cleanOtp,
      userId: req.user._id,
      purpose: 'change_mobile'
    });

    if (!otpDoc) {
      return res.status(400).json({ message: 'Invalid or expired OTP. Please request a new one.' });
    }

    // Check again if mobile became taken in the meantime
    const existingUser = await User.findOne({ mobile: cleanMobile, _id: { $ne: req.user._id } });
    if (existingUser) {
      await Otp.deleteMany({ mobile: cleanMobile, purpose: 'change_mobile' });
      return res.status(400).json({ message: 'This mobile number is already in use by another account' });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const oldMobile = user.mobile;
    user.mobile = cleanMobile;
    const updatedUser = await user.save();

    // Delete OTP records
    await Otp.deleteMany({
      $or: [
        { mobile: cleanMobile, purpose: 'change_mobile' },
        { userId: req.user._id, purpose: 'change_mobile' }
      ]
    });

    // Log security activity
    logActivity({
      user: user._id,
      userName: user.name,
      userMobile: cleanMobile,
      role: user.role,
      action: 'MOBILE_NUMBER_CHANGED',
      category: 'security',
      description: `${user.name} changed mobile number from ${oldMobile} to ${cleanMobile}`,
      req
    });

    res.status(200).json({
      success: true,
      message: 'Mobile number updated successfully',
      mobile: updatedUser.mobile,
      user: {
        _id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        mobile: updatedUser.mobile,
        role: updatedUser.role
      }
    });
  } catch (error) {
    console.error('Error in verifyChangeMobile:', error);
    res.status(500).json({ message: 'Server error during mobile verification' });
  }
};

const logoutUser = async (req, res) => {
  if (req.user) {
    logActivity({
      user: req.user._id,
      userName: req.user.name,
      userMobile: req.user.mobile,
      role: req.user.role,
      action: 'USER_LOGOUT',
      category: 'auth',
      description: `${req.user.name} logged out`,
      req
    });
  }
  res.cookie('access_token', '', {
    httpOnly: true,
    expires: new Date(0),
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  });
  res.status(200).json({ message: 'Logged out successfully' });
};


/**
 * Initiate Forgot Password (Dispatches OTP via SMS or Email)
 */
const initiateForgotPassword = async (req, res) => {
  try {
    const { identifier, channel = 'sms' } = req.body;

    if (!identifier) {
      return res.status(400).json({ message: 'Registered mobile number or email is required' });
    }

    const cleanIdentifier = identifier.toString().trim();
    const query = cleanIdentifier.includes('@')
      ? { email: cleanIdentifier.toLowerCase() }
      : { mobile: cleanIdentifier };

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({ message: 'No account found matching this mobile number or email' });
    }

    // Determine target channel
    let selectedChannel = channel === 'email' ? 'email' : 'sms';
    if (selectedChannel === 'email' && !user.email) {
      return res.status(400).json({ message: 'No registered email address on file for this account. Please request OTP via SMS.' });
    }

    // Generate secure 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    // Delete existing pending forgot_password OTPs for this user
    await Otp.deleteMany({
      $or: [
        { userId: user._id, purpose: 'forgot_password' },
        { mobile: user.mobile, purpose: 'forgot_password' }
      ]
    });

    await Otp.create({
      mobile: user.mobile,
      email: user.email,
      otp,
      userId: user._id,
      purpose: 'forgot_password',
      channel: selectedChannel,
    });

    // Helper maskers for privacy
    const maskMobile = (mob) => mob ? mob.slice(0, 2) + '******' + mob.slice(-2) : '';
    const maskEmail = (em) => {
      if (!em) return '';
      const [local, dom] = em.split('@');
      return (local.length > 2 ? local.slice(0, 2) + '***' : local) + '@' + dom;
    };

    if (selectedChannel === 'email') {
      await emailService.sendOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        purpose: 'forgot_password',
      });
      return res.status(200).json({
        success: true,
        message: `OTP sent successfully to ${maskEmail(user.email)}`,
        channel: 'email',
        destination: maskEmail(user.email),
        hasEmail: true,
        hasMobile: !!user.mobile,
      });
    } else {
      const result = await sendOTP(user.mobile, otp);
      if (result.development && process.env.NODE_ENV !== 'production') {
        console.log(`Development Forgot Password OTP for ${user.mobile}: ${otp}`);
      }
      return res.status(200).json({
        success: true,
        message: `OTP sent successfully to ${maskMobile(user.mobile)}`,
        channel: 'sms',
        destination: maskMobile(user.mobile),
        hasEmail: !!user.email,
        maskedEmail: maskEmail(user.email),
        hasMobile: true,
      });
    }
  } catch (error) {
    console.error('Error in initiateForgotPassword:', error);
    res.status(500).json({ message: 'Failed to dispatch password reset OTP' });
  }
};

/**
 * Verify OTP and Reset Password
 */
const resetPasswordWithOtp = async (req, res) => {
  try {
    const { identifier, otp, newPassword } = req.body;

    if (!identifier || !otp || !newPassword) {
      return res.status(400).json({ message: 'Identifier, OTP, and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const cleanIdentifier = identifier.toString().trim();
    const cleanOtp = otp.toString().trim();

    const query = cleanIdentifier.includes('@')
      ? { email: cleanIdentifier.toLowerCase() }
      : { mobile: cleanIdentifier };

    const user = await User.findOne(query);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Validate OTP record
    const otpDoc = await Otp.findOne({
      userId: user._id,
      otp: cleanOtp,
      purpose: 'forgot_password',
    });

    if (!otpDoc) {
      return res.status(400).json({ message: 'Invalid or expired OTP. Please request a new code.' });
    }

    // Load full user doc including password field
    const userDoc = await User.findById(user._id).select('+password');
    userDoc.password = newPassword;
    userDoc.passwordChangedAt = new Date(Date.now() - 1000);
    await userDoc.save();

    // Delete used OTP
    await Otp.deleteMany({ userId: user._id, purpose: 'forgot_password' });

    logActivity({
      user: user._id,
      userName: user.name,
      userMobile: user.mobile,
      role: user.role,
      action: 'PASSWORD_RESET',
      category: 'auth',
      description: `${user.name} successfully reset their password via OTP`,
      req,
    });

    res.status(200).json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.',
    });
  } catch (error) {
    console.error('Error in resetPasswordWithOtp:', error);
    res.status(500).json({ message: 'Failed to reset password' });
  }
};

module.exports = {
  checkMobile,
  registerUser,
  initiateRegistration,
  completeRegistration,
  loginUser,
  logoutUser,
  getUserProfile,
  updateUserProfile,
  getWorkerDashboard,
  getEmployerDashboard,
  searchWorkers,
  getPublicUserProfile,
  getEmployerAnalytics,
  getWorkerCompletedJobs,
  updateCompanyProfile,
  updateSubscription,
  unlockWorkerProfile,
  updatePushToken,
  changePassword,
  initiateChangeMobile,
  verifyChangeMobile,
  initiateForgotPassword,
  resetPasswordWithOtp
};
