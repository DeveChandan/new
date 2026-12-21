const mongoose = require('mongoose');
const Dispute = require('../models/Dispute');
const Job = require('../models/Job');
const { User } = require('../models/User');
const notificationService = require('../services/notificationService');

const createDispute = async (req, res) => {
  const { job, reportedUser, reason } = req.body;
  const reportedBy = req.user._id;

  if (!mongoose.Types.ObjectId.isValid(job) || !mongoose.Types.ObjectId.isValid(reportedUser)) {
    return res.status(400).json({ message: 'Valid job and reportedUser IDs are required' });
  }
  if (typeof reason !== 'string' || !reason.trim()) {
    return res.status(400).json({ message: 'Dispute reason is required' });
  }
  if (reportedUser.toString() === reportedBy.toString()) {
    return res.status(400).json({ message: 'You cannot file a dispute against yourself' });
  }

  try {
    const [jobDoc, reportedUserDoc] = await Promise.all([
      Job.findById(job).select('employer workers assignedWorker title'),
      User.findById(reportedUser).select('role')
    ]);

    if (!jobDoc) {
      return res.status(404).json({ message: 'Job not found' });
    }
    if (!reportedUserDoc) {
      return res.status(404).json({ message: 'Reported user not found' });
    }

    const participantIds = new Set([
      jobDoc.employer?.toString(),
      jobDoc.assignedWorker?.toString(),
      ...(Array.isArray(jobDoc.workers) ? jobDoc.workers.map((w) => (w?.workerId?._id || w?.workerId || w)?.toString()) : [])
    ].filter(Boolean));

    if (!participantIds.has(reportedBy.toString()) || !participantIds.has(reportedUser.toString())) {
      return res.status(403).json({ message: 'Both users must be participants in this job' });
    }

    const dispute = await Dispute.create({
      job,
      reportedBy,
      reportedUser,
      reason: reason.trim(),
    });

    // Notify the reported user
    await notificationService.createAndSend({
      userId: reportedUser,
      userRole: reportedUserDoc.role,
      type: 'dispute_opened',
      title: 'A Dispute Has Been Opened',
      message: `A dispute has been opened by ${req.user.name} regarding job: ${jobDoc.title || job}.`,
      relatedId: dispute._id,
      relatedModel: 'Dispute',
      actionUrl: `/disputes/${dispute._id}`
    });

    // Notify all admins
    await notificationService.notifyAdmins({
      type: 'dispute_opened',
      title: 'New Dispute Opened',
      message: `A new dispute has been opened by ${req.user.name}.`,
      relatedId: dispute._id,
      relatedModel: 'Dispute',
      actionUrl: `/admin/disputes`
    });

    res.status(201).json(dispute);
  } catch (error) {
    console.error('Error creating dispute:', error);
    res.status(500).json({ message: 'Failed to create dispute' });
  }
};

const getDisputes = async (req, res) => {
  try {
    const filter = req.user.role === 'admin'
      ? {}
      : { $or: [{ reportedBy: req.user._id }, { reportedUser: req.user._id }] };
    const disputes = await Dispute.find(filter)
      .populate('job', 'title')
      .populate('reportedBy', 'name')
      .populate('reportedUser', 'name')
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(disputes);
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
};

const resolveDispute = async (req, res) => {
  const { resolution } = req.body;
  try {
    const dispute = await Dispute.findById(req.params.id);
    if (dispute) {
      dispute.status = 'resolved';
      dispute.resolution = resolution;
      await dispute.save();

      // Notify the user who reported the dispute
      await notificationService.createAndSend({
        userId: dispute.reportedBy,
        userRole: 'user', // Role might need to be fetched
        type: 'dispute_resolved',
        title: 'Dispute Resolved',
        message: `The dispute you opened has been resolved by an admin.`,
        relatedId: dispute._id,
        relatedModel: 'Dispute',
        actionUrl: `/disputes/${dispute._id}`
      });

      // Notify the user who was reported
      await notificationService.createAndSend({
        userId: dispute.reportedUser,
        userRole: 'user', // Role might need to be fetched
        type: 'dispute_resolved',
        title: 'Dispute Resolved',
        message: `The dispute against you has been resolved.`,
        relatedId: dispute._id,
        relatedModel: 'Dispute',
        actionUrl: `/disputes/${dispute._id}`
      });

      res.json({ message: 'Dispute resolved successfully' });
    } else {
      res.status(404).json({ message: 'Dispute not found' });
    }
  } catch (error) {
    console.error('Error resolving dispute:', error);
    res.status(500).json({ message: 'Server Error' });
  }
};

module.exports = { createDispute, getDisputes, resolveDispute };
