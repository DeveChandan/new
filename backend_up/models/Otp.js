const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
  mobile: {
    type: String,
    required: false,
  },
  email: {
    type: String,
    required: false,
    lowercase: true,
    trim: true,
  },
  otp: {
    type: String,
    required: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: false,
  },
  purpose: {
    type: String,
    enum: ['registration', 'change_mobile', 'login', 'forgot_password'],
    default: 'registration',
  },
  channel: {
    type: String,
    enum: ['sms', 'email'],
    default: 'sms',
  },
  registrationData: { // To store data during registration
    type: Object,
    required: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 600, // 10 minutes
  },
});

otpSchema.index({ mobile: 1, purpose: 1, createdAt: -1 });
otpSchema.index({ email: 1, purpose: 1, createdAt: -1 });

const Otp = mongoose.model('Otp', otpSchema);

module.exports = Otp;
