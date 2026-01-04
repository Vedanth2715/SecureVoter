/**
 * OTP Log Model
 * Tracks OTP sending attempts for monitoring and analytics
 */

const mongoose = require('mongoose');

const OTPLogSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    required: true,
    index: true
  },
  otpCode: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['sent', 'failed', 'verified', 'expired'],
    required: true,
    index: true
  },
  provider: {
    type: String,
    enum: ['fast2sms', 'twilio', 'mock'],
    default: 'fast2sms'
  },
  attempts: {
    type: Number,
    default: 1
  },
  errorMessage: {
    type: String
  },
  sessionId: {
    type: String,
    required: true
  },
  ipAddress: {
    type: String,
    required: true
  },
  userAgent: {
    type: String
  },
  sentAt: {
    type: Date,
    default: Date.now
  },
  verifiedAt: {
    type: Date
  },
  expiresAt: {
    type: Date,
    default: function() {
      return new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    }
  }
}, {
  timestamps: true
});

// Indexes for performance
OTPLogSchema.index({ sentAt: -1 });
OTPLogSchema.index({ status: 1, sentAt: -1 });
OTPLogSchema.index({ phoneNumber: 1, sentAt: -1 });
OTPLogSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL index

// Static methods for analytics
OTPLogSchema.statics.getTodaysStats = async function() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const stats = await this.aggregate([
    {
      $match: {
        sentAt: { $gte: today }
      }
    },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);
  
  const result = {
    sent: 0,
    failed: 0,
    verified: 0,
    expired: 0
  };
  
  stats.forEach(stat => {
    result[stat._id] = stat.count;
  });
  
  return result;
};

OTPLogSchema.statics.getHourlyStats = async function(hours = 24) {
  const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);
  
  return await this.aggregate([
    {
      $match: {
        sentAt: { $gte: startTime }
      }
    },
    {
      $group: {
        _id: {
          hour: { $hour: '$sentAt' },
          status: '$status'
        },
        count: { $sum: 1 }
      }
    },
    {
      $sort: { '_id.hour': 1 }
    }
  ]);
};

module.exports = mongoose.model('OTPLog', OTPLogSchema);
