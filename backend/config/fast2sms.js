const axios = require('axios');
require('dotenv').config();
const logger = require('../utils/logger');

/**
 * Send OTP via Fast2SMS API
 * @param {string} mobileNumber - Recipient's mobile number
 * @param {string} otp - OTP to send
 * @param {string} customMessage - Optional custom message template
 * @returns {Promise} - Promise with SMS sending result
 */
const sendOTP = async (mobileNumber, otp, customMessage = null) => {
  try {
    const apiKey = process.env.FAST2SMS_API_KEY || process.env.SMS_API_KEY;
    
    // Check if API key is not configured or is a placeholder
    if (!apiKey || apiKey === 'your_sms_api_key_here' || apiKey === 'your_fast2sms_api_key_here') {
      logger.warn('SMS API key not configured or is placeholder - using test mode');
      logger.info(`TEST MODE: OTP for ${mobileNumber} is: ${otp}`);
      return {
        success: true,
        messageId: 'TEST_MODE_' + Date.now(),
        message: 'OTP sent successfully (test mode)'
      };
    }
    
    // Validate mobile number
    if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
      logger.error(`Invalid mobile number format: ${mobileNumber}`);
      return {
        success: false,
        error: 'Invalid mobile number format'
      };
    }
    
    // Prepare the request payload
    let payload;
    
    if (customMessage) {
      // Use custom message template
      payload = {
        route: 'q', // Quick transactional route for custom messages
        message: customMessage,
        numbers: mobileNumber,
        flash: 0 // Normal SMS (not flash)
      };
    } else {
      // Use default OTP template from Fast2SMS
      payload = {
        route: 'otp',
        variables_values: otp,
        numbers: mobileNumber,
      };
    }
    
    logger.info(`Sending OTP to ${mobileNumber} via Fast2SMS`);
    
    // Make API request to Fast2SMS
    const response = await axios({
      method: 'POST',
      url: 'https://www.fast2sms.com/dev/bulkV2',
      data: payload,
      headers: {
        'authorization': apiKey,
        'Content-Type': 'application/json'
      }
    });
    
    // Check if the SMS was sent successfully
    if (response.data && response.data.return === true) {
      logger.info(`OTP sent successfully to ${mobileNumber}, request ID: ${response.data.request_id}`);
      return {
        success: true,
        messageId: response.data.request_id,
        message: 'OTP sent successfully'
      };
    } else {
      logger.error(`Fast2SMS API error: ${JSON.stringify(response.data)}`);
      return {
        success: false,
        error: response.data?.message || 'Failed to send OTP'
      };
    }
  } catch (error) {
    logger.error(`Error sending OTP via Fast2SMS to ${mobileNumber}: ${error.message}`);
    return {
      success: false,
      error: 'SMS service is temporarily unavailable'
    };
  }
};

/**
 * Send a general SMS notification
 * @param {string} mobileNumber - Recipient's mobile number
 * @param {string} message - Message to send
 * @returns {Promise} - Promise with SMS sending result
 */
const sendSMS = async (mobileNumber, message) => {
  try {
    const apiKey = process.env.FAST2SMS_API_KEY || process.env.SMS_API_KEY;
    
    // Check if API key is not configured or is a placeholder
    if (!apiKey || apiKey === 'your_sms_api_key_here' || apiKey === 'your_fast2sms_api_key_here') {
      logger.warn('SMS API key not configured or is placeholder - using test mode');
      logger.info(`TEST MODE: SMS to ${mobileNumber}: ${message}`);
      return {
        success: true,
        messageId: 'TEST_MODE_' + Date.now(),
        message: 'SMS sent successfully (test mode)'
      };
    }
    
    // Validate mobile number
    if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
      logger.error(`Invalid mobile number format: ${mobileNumber}`);
      return {
        success: false,
        error: 'Invalid mobile number format'
      };
    }
    
    // Prepare the request payload for general SMS
    const payload = {
      route: 'q', // Quick transactional route
      message: message,
      numbers: mobileNumber,
      flash: 0 // Normal SMS (not flash)
    };
    
    logger.info(`Sending SMS to ${mobileNumber} via Fast2SMS`);
    
    // Make API request to Fast2SMS
    const response = await axios({
      method: 'POST',
      url: 'https://www.fast2sms.com/dev/bulkV2',
      data: payload,
      headers: {
        'authorization': apiKey,
        'Content-Type': 'application/json'
      }
    });
    
    // Check if the SMS was sent successfully
    if (response.data && response.data.return === true) {
      logger.info(`SMS sent successfully to ${mobileNumber}, request ID: ${response.data.request_id}`);
      return {
        success: true,
        messageId: response.data.request_id,
        message: 'SMS sent successfully'
      };
    } else {
      logger.error(`Fast2SMS API error: ${JSON.stringify(response.data)}`);
      return {
        success: false,
        error: response.data?.message || 'Failed to send SMS'
      };
    }
  } catch (error) {
    logger.error(`Error sending SMS via Fast2SMS to ${mobileNumber}: ${error.message}`);
    return {
      success: false,
      error: 'SMS service is temporarily unavailable'
    };
  }
};

module.exports = {
  sendOTP,
  sendSMS
};