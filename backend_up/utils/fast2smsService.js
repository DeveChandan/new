const axios = require('axios');

/**
 * Fast2SMS OTP Service
 * Handles sending OTPs via Fast2SMS API
 * API Documentation: https://docs.fast2sms.com/
 */

const FAST2SMS_API_KEY = process.env.FAST2SMS_API_KEY;
// Route can be 'otp', 'dlt', or 'v3'. Defaulting to 'otp' for simplest integration.
const FAST2SMS_ROUTE = process.env.FAST2SMS_ROUTE || 'otp';
// Required for 'dlt' route
const FAST2SMS_SENDER_ID = process.env.FAST2SMS_SENDER_ID;
const FAST2SMS_TEMPLATE_ID = process.env.FAST2SMS_TEMPLATE_ID;

/**
 * Send OTP via Fast2SMS
 * @param {string} mobile - Mobile number
 * @param {string} otp - OTP to send
 * @returns {Promise<Object>} - Result of SMS sending
 */
const sendOTP = async (mobile, otp) => {
    try {
        if (!FAST2SMS_API_KEY) {
            console.error('FAST2SMS_API_KEY not configured');
            if (process.env.NODE_ENV === 'development') {
                console.log(`[DEV ONLY] OTP generated for ${mobile}: ${otp}`);
            }
            return {
                success: false,
                message: 'SMS service is not configured',
                development: process.env.NODE_ENV === 'development'
            };
        }

        // Fast2SMS expects numbers without +91 usually, but handles 10 digits efficiently.
        // We'll strip non-numeric characters just in case, keeping last 10 digits if it's longer.
        let cleanMobile = String(mobile || '').replace(/\D/g, '');
        if (cleanMobile.length > 10) {
            cleanMobile = cleanMobile.slice(-10);
        }

        const params = {
            route: FAST2SMS_ROUTE,
            variables_values: otp,
            flash: '0',
            numbers: cleanMobile
        };
        if (FAST2SMS_SENDER_ID && FAST2SMS_TEMPLATE_ID) {
            params.sender_id = FAST2SMS_SENDER_ID;
            params.message = FAST2SMS_TEMPLATE_ID;
        }

        const response = await axios.get('https://www.fast2sms.com/dev/bulkV2', {
            params,
            headers: {
                'authorization': FAST2SMS_API_KEY,
                'Content-Type': 'application/json'
            },
            timeout: 10000
        });

        console.log('Fast2SMS API Response:', response.data);

        return {
            success: response.data.return,
            message: response.data.message[0] || 'OTP sent successfully',
            data: response.data
        };
    } catch (error) {
        console.error('Error sending OTP via Fast2SMS:', error.message);

        if (process.env.NODE_ENV === 'development') {
            console.log(`[DEV ONLY] Fast2SMS fallback triggered for ${mobile}`);
        }

        return {
            success: false,
            message: 'Failed to send OTP via Fast2SMS',
            development: process.env.NODE_ENV === 'development'
        };
    }
};

/**
 * Resend OTP (Mock wrapper for consistency)
 * Fast2SMS doesn't have a specific "retry" endpoint,
 * so we just send the OTP again.
 */
const resendOTP = async (mobile, otp) => {
    return sendOTP(mobile, otp);
};

module.exports = {
    sendOTP,
    resendOTP
};
