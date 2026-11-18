const { activateSubscription, plans, getSubscriptionPlansFromDb } = require('../services/subscriptionService');
const Subscription = require('../models/Subscription');
const Payment = require('../models/Payment');
const { User } = require('../models/User');
const Invoice = require('../models/Invoice');
const { applyPaytmRefund } = require('../utils/paytmUtils');
const path = require('path');
const fs = require('fs');

/**
 * Get available subscription plans
 */
const getSubscriptionPlans = async (req, res) => {
  try {
    const dbPlans = await getSubscriptionPlansFromDb();
    const plansArray = Object.entries(dbPlans).map(([key, value]) => ({
      ...value,
      planKey: key
    }));
    res.status(200).json(plansArray);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Legacy/Manual subscription creation
 */
const createSubscription = async (req, res) => {
  const { plan } = req.body;
  const employerId = req.user._id;

  try {
    if (plan !== 'free') {
      return res.status(400).json({ message: 'Only the Free Trial plan can be activated directly. Paid plans require successful payment.' });
    }
    const subscription = await activateSubscription(employerId, plan);
    res.status(201).json(subscription);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get current active subscription
 */
const getCurrentSubscription = async (req, res) => {
  try {
    const subscription = await Subscription.findOne({
      employer: req.user._id,
      status: 'active',
      endDate: { $gte: new Date() }
    }).sort({ createdAt: -1 });

    if (!subscription) {
      const recentSubscription = await Subscription.findOne({ employer: req.user._id }).sort({ endDate: -1 });
      return res.status(200).json(recentSubscription || null);
    }

    res.status(200).json(subscription);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get all invoices for employer
 */
const getInvoices = async (req, res) => {
  try {
    const employerId = req.user._id;
    const invoices = await Invoice.find({ employer: employerId })
      .populate('subscription', 'planType endDate startDate')
      .sort({ createdAt: -1 });

    // Sync dueDate with subscription.endDate if mismatched
    for (const inv of invoices) {
      if (inv.subscription && inv.subscription.endDate && (!inv.dueDate || new Date(inv.dueDate).getTime() !== new Date(inv.subscription.endDate).getTime())) {
        Invoice.updateOne({ _id: inv._id }, { $set: { dueDate: inv.subscription.endDate } }).exec().catch(() => {});
        inv.dueDate = inv.subscription.endDate;
      }
    }

    res.status(200).json(invoices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get specific invoice
 */
const getInvoiceById = async (req, res) => {
  try {
    const { id } = req.params;
    const employerId = req.user._id;

    const invoice = await Invoice.findOne({ _id: id, employer: employerId })
      .populate('subscription')
      .populate('employer', 'name email phone');

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    res.status(200).json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Helper to resolve invoice PDF path from private storage, fallback legacy uploads, or generate on-demand
 */
const resolveInvoiceFilePath = async (invoice) => {
  const filename = `${invoice.invoiceNumber}.pdf`;
  const privateDir = path.join(__dirname, '../storage/invoices');
  const privatePath = path.join(privateDir, filename);

  if (fs.existsSync(privatePath)) {
    return privatePath;
  }

  // Check legacy uploads path
  const legacyPath = path.join(__dirname, '../../uploads/invoices', filename);
  if (fs.existsSync(legacyPath)) {
    return legacyPath;
  }

  // Generate on-demand if missing
  try {
    const employer = await User.findById(invoice.employer);
    const pdfService = require('../services/pdfService');
    const generatedUrl = await pdfService.generateInvoicePDF(invoice, employer || {});
    invoice.pdfUrl = generatedUrl;
    await invoice.save();
    return fs.existsSync(privatePath) ? privatePath : null;
  } catch (genErr) {
    console.error('[PaymentController] On-demand PDF generation error:', genErr);
    return null;
  }
};
/**
 * View/Stream invoice PDF (inline)
 */
const viewInvoicePdf = async (req, res) => {
  try {
    const { id } = req.params;
    const isUserAdmin = req.user && req.user.role === 'admin';
    const query = isUserAdmin ? { _id: id } : { _id: id, employer: req.user._id };

    const invoice = await Invoice.findOne(query);

    if (!invoice) {
      const existsOther = await Invoice.findById(id);
      if (existsOther) {
        return res.status(403).json({ success: false, code: 403, message: 'Access denied: You do not have permission to view this invoice' });
      }
      return res.status(404).json({ success: false, code: 404, message: 'Invoice not found (404)' });
    }

    const pdfPath = await resolveInvoiceFilePath(invoice);

    if (!pdfPath || !fs.existsSync(pdfPath)) {
      return res.status(404).json({ success: false, code: 404, message: 'Invoice PDF file not found on server (404)' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${invoice.invoiceNumber || 'invoice'}.pdf"`);
    return res.sendFile(path.resolve(pdfPath));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Download invoice PDF (attachment)
 */
const downloadInvoicePdf = async (req, res) => {
  try {
    const { id } = req.params;
    const isUserAdmin = req.user && req.user.role === 'admin';
    const query = isUserAdmin ? { _id: id } : { _id: id, employer: req.user._id };

    const invoice = await Invoice.findOne(query);

    if (!invoice) {
      const existsOther = await Invoice.findById(id);
      if (existsOther) {
        return res.status(403).json({ success: false, code: 403, message: 'Access denied: You do not have permission to download this invoice' });
      }
      return res.status(404).json({ success: false, code: 404, message: 'Invoice not found (404)' });
    }

    const pdfPath = await resolveInvoiceFilePath(invoice);

    if (!pdfPath || !fs.existsSync(pdfPath)) {
      return res.status(404).json({ success: false, code: 404, message: 'Invoice PDF file not found on server (404)' });
    }

    res.download(path.resolve(pdfPath), `${invoice.invoiceNumber || 'invoice'}.pdf`);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * Check if employer can post a job
 */
const canPostJob = async (req, res) => {
  try {
    const employerId = req.user._id;

    const subscription = await Subscription.findOne({
      employer: employerId,
      status: 'active',
      endDate: { $gte: new Date() }
    }).sort({ createdAt: -1 });

    if (!subscription) {
      const lastSubscription = await Subscription.findOne({ employer: employerId }).sort({ endDate: -1 });
      if (lastSubscription && lastSubscription.endDate < new Date()) {
        return res.json({
          canPostJob: false,
          reason: 'expired',
          message: 'Your subscription has expired. Please renew to post new jobs.'
        });
      }

      return res.json({
        canPostJob: false,
        reason: 'no_subscription',
        message: 'You need an active subscription to post jobs.'
      });
    }

    const Job = require('../models/Job');
    const activeJobsCount = await Job.countDocuments({
      employer: employerId,
      status: { $in: ['open', 'in-progress'] }
    });

    if (activeJobsCount >= subscription.maxActiveJobs) {
      return res.json({
        canPostJob: false,
        reason: 'limit_reached',
        message: `You have reached your limit of ${subscription.maxActiveJobs} active job(s). Close existing jobs or upgrade your plan.`,
        subscription: {
          name: subscription.planType,
          maxActiveJobs: subscription.maxActiveJobs,
          activeJobsCount,
          remainingSlots: Math.max(0, subscription.maxActiveJobs - activeJobsCount),
          daysRemaining: Math.ceil((new Date(subscription.endDate) - new Date()) / (1000 * 60 * 60 * 24))
        }
      });
    }

    return res.json({
      canPostJob: true,
      message: 'You can post a job.',
      subscription: {
        name: subscription.planType,
        maxActiveJobs: subscription.maxActiveJobs,
        activeJobsCount,
        remainingSlots: Math.max(0, subscription.maxActiveJobs - activeJobsCount),
        daysRemaining: Math.ceil((new Date(subscription.endDate) - new Date()) / (1000 * 60 * 60 * 24))
      }
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Admin: Get all invoices with filtering
 */
const getAdminInvoices = async (req, res) => {
  try {
    const { status, search, startDate, endDate } = req.query;
    let query = {};

    if (status && status !== 'all') {
      query.status = status;
    }

    if (search) {
      const searchRegex = new RegExp(search, 'i');
      const employers = await User.find({
        $or: [{ name: searchRegex }, { email: searchRegex }],
        role: 'employer'
      }).select('_id');

      const employerIds = employers.map(e => e._id);

      query.$or = [
        { invoiceNumber: searchRegex },
        { employer: { $in: employerIds } }
      ];
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        let end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    const invoices = await Invoice.find(query)
      .populate('employer', 'name email companyName phone')
      .populate('subscription', 'planType endDate startDate')
      .sort({ createdAt: -1 });

    for (const inv of invoices) {
      if (inv.subscription && inv.subscription.endDate && (!inv.dueDate || new Date(inv.dueDate).getTime() !== new Date(inv.subscription.endDate).getTime())) {
        Invoice.updateOne({ _id: inv._id }, { $set: { dueDate: inv.subscription.endDate } }).exec().catch(() => {});
        inv.dueDate = inv.subscription.endDate;
      }
    }

    res.status(200).json(invoices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Admin: Update invoice status
 */
const updateInvoiceStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!['pending', 'paid', 'overdue', 'refunded', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const invoice = await Invoice.findById(id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    invoice.status = status;
    await invoice.save();

    res.status(200).json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Admin: Send payment reminder
 */
const sendPaymentReminder = async (req, res) => {
  try {
    const { id } = req.params;

    const invoice = await Invoice.findById(id).populate('employer', 'name email');
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    if (!invoice.employer.email) {
      return res.status(400).json({ message: 'Employer has no email address on file' });
    }

    const emailService = require('../services/emailService');
    await emailService.sendPaymentReminderEmail({
      to: invoice.employer.email,
      employerName: invoice.employer.name,
      invoice,
    });

    invoice.emailSent = true;
    invoice.reminderSentAt = new Date();
    await invoice.save();

    res.status(200).json({ message: 'Payment reminder sent successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Purchase the worklog tracking add-on
 * Direct unsecured activation is disabled to prevent bypass.
 * Addons must be initiated via payment gateway.
 */
const purchaseWorklogAddon = async (req, res) => {
  return res.status(400).json({
    success: false,
    message: 'Direct addon activation without payment is disabled. Please initiate payment via /api/payments/paytm/initiate with planId "worklog_access".'
  });
};

/**
 * Admin: Process refund for a subscription
 * Refund Policy: Full refund within 48 hours if no features used.
 */
const processRefund = async (req, res) => {
  try {
    const { subscriptionId, reason } = req.body;

    if (!subscriptionId) {
      return res.status(400).json({ message: 'Subscription ID is required' });
    }

    const subscription = await Subscription.findById(subscriptionId);
    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    const employer = await User.findById(subscription.employer);
    if (!employer) {
      return res.status(404).json({ message: 'Employer not found' });
    }

    if (subscription.status === 'cancelled') {
      return res.status(400).json({ message: 'Subscription is already cancelled' });
    }

    if (subscription.price === 0 || subscription.planType === 'free') {
      return res.status(400).json({ message: 'Free plan subscriptions cannot be refunded' });
    }

    const hoursSinceStart = (new Date() - new Date(subscription.startDate)) / (1000 * 60 * 60);
    const within48Hours = hoursSinceStart <= 48;
    const featuresUsed = subscription.databaseUnlocksUsed > 0 || subscription.locationChangesUsed > 0;

    const Job = require('../models/Job');
    const jobsPosted = await Job.countDocuments({
      employer: subscription.employer,
      createdAt: { $gte: subscription.startDate }
    });

    let refundEligible = false;
    let refundAmount = 0;
    let refundType = 'none';

    if (within48Hours && !featuresUsed && jobsPosted === 0) {
      refundEligible = true;
      const TAX_RATE = 0.18;
      refundAmount = subscription.price + Math.round(subscription.price * TAX_RATE);
      refundType = 'full';
    } else {
      refundEligible = false;
      refundType = 'ineligible';
    }

    if (!refundEligible) {
      return res.status(400).json({
        message: 'Refund not eligible. Policy: Full refund only within 48 hours of purchase and if no plan features have been used.',
        details: {
          hoursSinceStart: Math.round(hoursSinceStart),
          within48Hours,
          featuresUsed,
          jobsPosted,
        }
      });
    }

    // Cancel the subscription
    subscription.status = 'cancelled';
    subscription.endDate = new Date();
    await subscription.save();

    // Mark related invoice as refunded
    await Invoice.updateMany(
      { subscription: subscription._id, status: 'paid' },
      { $set: { status: 'refunded' } }
    );

    // Find related payment
    const payment = await Payment.findOne({
      user: subscription.employer,
      planId: subscription.planType,
      status: 'success'
    }).sort({ createdAt: -1 });

    let gatewayRefundResult = null;

    if (payment) {
      payment.status = 'refunded';

      // Dispatch refund to Paytm Gateway API if payment has txnId
      if (payment.txnId) {
        try {
          const refId = `REF_${Date.now()}_${payment.orderId.slice(-6)}`;
          gatewayRefundResult = await applyPaytmRefund({
            orderId: payment.orderId,
            txnId: payment.txnId,
            refId,
            refundAmount,
          });
          payment.gatewayResponse = {
            ...payment.gatewayResponse,
            refundResponse: gatewayRefundResult
          };
          console.log(`📡 Paytm Refund API responded for order ${payment.orderId}:`, gatewayRefundResult?.body?.resultInfo);
        } catch (refundErr) {
          console.warn('⚠️ Paytm Gateway Refund API error (manual settlement may be required):', refundErr.message);
        }
      }

      await payment.save();
    }

    employer.subscription = null;
    await employer.save();

    const notificationService = require('../services/notificationService');
    await notificationService.createAndSend({
      userId: subscription.employer,
      userRole: 'employer',
      type: 'subscription_cancelled',
      title: 'Subscription Refunded',
      message: `Your ${subscription.planType} subscription has been refunded. ₹${refundAmount} will be credited to your original payment method.`,
      relatedId: subscription._id,
      relatedModel: 'Subscription',
      actionUrl: '/subscriptions'
    });

    res.status(200).json({
      message: 'Refund processed successfully',
      refundAmount,
      refundType,
      reason: reason || 'Admin processed refund',
      gatewayResponse: gatewayRefundResult?.body?.resultInfo || null,
      note: 'Amount will be credited to original payment method within 5-7 business days via Paytm.',
      subscription: {
        id: subscription._id,
        plan: subscription.planType,
        status: subscription.status,
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get a preview of the payment (including tax and any credits)
 */
const getPaymentPreview = async (req, res) => {
  try {
    const { planId } = req.query;
    const employerId = req.user._id;

    if (!planId) {
      return res.status(400).json({ message: 'Plan ID is required' });
    }

    const { calculatePlanPrice } = require('../services/subscriptionService');
    const pricing = await calculatePlanPrice(employerId, planId);

    res.status(200).json(pricing);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  createSubscription,
  getSubscriptionPlans,
  getCurrentSubscription,
  canPostJob,
  getInvoices,
  getInvoiceById,
  viewInvoicePdf,
  downloadInvoicePdf,
  getAdminInvoices,
  updateInvoiceStatus,
  sendPaymentReminder,
  purchaseWorklogAddon,
  processRefund,
  getPaymentPreview,
};
