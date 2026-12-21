const mongoose = require('mongoose');
const { DISPUTE_STATUSES } = require('../constants/statusEnums');

const disputeSchema = new mongoose.Schema(
  {
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reportedUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: DISPUTE_STATUSES,
      default: 'pending',
    },
    resolution: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

disputeSchema.index({ reportedBy: 1, createdAt: -1 });
disputeSchema.index({ reportedUser: 1, createdAt: -1 });
disputeSchema.index({ status: 1, createdAt: -1 });

const Dispute = mongoose.model('Dispute', disputeSchema);

module.exports = Dispute;
