const Otp = require('../models/Otp');
const crypto = require('crypto');
const { User } = require('../models/User');
const jwt = require('jsonwebtoken');
const { sendOTP } = require('../utils/fast2smsService');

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
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  };
  res.cookie('access_token', token, cookieOptions);
};

// Request OTP via Fast2SMS
const requestOtp = async (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  if (!mobile || !/^[6-9]\d{9}$/.test(mobile)) {
    return res.status(400).json({ message: 'Valid 10-digit mobile number is required' });
  }

  const otp = crypto.randomInt(100000, 1000000).toString();

  try {
    // For login, verify that the user exists and is active before dispatching OTP
    const userExists = await User.findOne({ mobile }).select('_id isActive accountStatus');
    if (!userExists) {
      return res.status(404).json({ message: 'User not found. Please register first.' });
    }
    if (userExists.isActive === false || ['suspended', 'deactivated'].includes(userExists.accountStatus)) {
      return res.status(403).json({ message: 'Account is suspended or deactivated. Please contact support.' });
    }

    // Remove previous login OTPs for this mobile and save the new OTP
    await Otp.deleteMany({ mobile, purpose: 'login' });
    await Otp.create({ mobile, otp, purpose: 'login' });

    // Send OTP via Fast2SMS
    const result = await sendOTP(mobile, otp);

    if (result.development && process.env.NODE_ENV === 'development') {
      console.log(`[DEV ONLY] Login OTP generated for mobile ending ${mobile.slice(-4)}`);
      return res.status(200).json({ message: 'OTP sent successfully (development mode)' });
    }
    if (result.success) {
      return res.status(200).json({ message: 'OTP sent successfully' });
    }

    console.error(`Failed to send login OTP via Fast2SMS for mobile ending ${mobile.slice(-4)}`);
    return res.status(502).json({ message: 'Failed to deliver OTP SMS. Please try again shortly.' });
  } catch (error) {
    console.error('Error in requestOtp:', error.message);
    return res.status(500).json({ message: 'Failed to send OTP' });
  }
};

// Verify OTP (works for both legacy and new flow)
const verifyOtp = async (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.trim() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';

  if (!mobile || !otp) {
    return res.status(400).json({ message: 'Mobile number and OTP are required' });
  }

  try {
    const otpRecord = await Otp.findOne({ mobile, otp, purpose: { $in: ['login', undefined] } });

    if (!otpRecord) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }

    // Check if OTP is expired (10 minutes)
    const otpAge = Date.now() - new Date(otpRecord.createdAt).getTime();
    if (otpAge > 10 * 60 * 1000) {
      await Otp.deleteOne({ _id: otpRecord._id });
      return res.status(400).json({ message: 'OTP expired' });
    }

    // OTP is valid, check if user exists and is active
    const user = await User.findOne({ mobile });

    if (!user) {
      return res.status(404).json({ message: 'User not found. Please register first.' });
    }
    if (user.isActive === false || ['suspended', 'deactivated'].includes(user.accountStatus)) {
      return res.status(403).json({ message: 'Account is suspended or deactivated. Please contact support.' });
    }

    // Delete used OTP
    await Otp.deleteOne({ _id: otpRecord._id });

    // Update lastLoginAt
    user.lastLoginAt = new Date();
    await user.save();

    // Log Activity
    const { logActivity } = require('../services/activityService');
    logActivity({
      user: user._id,
      userName: user.name,
      userMobile: user.mobile,
      role: user.role,
      action: 'USER_LOGIN',
      category: 'auth',
      description: `${user.name} logged in via OTP verification`,
      req
    });

    const token = generateToken(user._id);
    setTokenCookie(res, token);
    return res.status(200).json({
      _id: user._id,
      name: user.name,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      companyName: user.companyName,
      token,
    });
  } catch (error) {
    console.error('Error in verifyOtp:', error.message);
    return res.status(500).json({ message: 'Server error' });
  }
};

module.exports = {
  requestOtp,
  verifyOtp,
};
