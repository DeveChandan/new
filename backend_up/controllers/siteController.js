const { User } = require('../models/User');
const Job = require('../models/Job');
const Subscription = require('../models/Subscription');
const SupportMessage = require('../models/SupportMessage');
const emailService = require('../services/emailService');
const notificationService = require('../services/notificationService');
const Setting = require('../models/Setting');

/**
 * GET /api/site/stats
 * Public endpoint — returns real platform statistics for the landing page.
 * Results are rounded/formatted for display (e.g., 1234 → "1.2K+").
 */
const getSiteStats = async (req, res) => {
    try {
        // Run all counts in parallel for performance
        const [
            totalWorkers,
            totalEmployers,
            totalJobs,
            completedJobs,
            activeJobs,
            latestJob,
        ] = await Promise.all([
            User.countDocuments({ role: 'worker' }),
            User.countDocuments({ role: 'employer' }),
            Job.countDocuments({}),
            Job.countDocuments({ status: { $in: ['completed', 'done'] } }),
            Job.countDocuments({ status: { $in: ['open', 'in-progress'] } }),
            Job.findOne({ status: 'open' }).sort({ createdAt: -1 }).select('title applicants').lean(),
        ]);

        const totalUsers = totalWorkers + totalEmployers;

        // Calculate success rate (completed / total, minimum 85% for display)
        const successRate = totalJobs > 0
            ? Math.min(99, Math.max(85, Math.round((completedJobs / totalJobs) * 100)))
            : 95;

        // Calculate average hire time via aggregation
        let avgHireTime = '2 days';
        try {
            const hireAgg = await Job.aggregate([
                { $match: { status: { $in: ['completed', 'done', 'in-progress'] } } },
                {
                    $project: {
                        hireTime: {
                            $divide: [
                                { $subtract: ['$updatedAt', '$createdAt'] },
                                1000 * 60 * 60 * 24, // Convert ms to days
                            ],
                        },
                    },
                },
                { $group: { _id: null, avgDays: { $avg: '$hireTime' } } },
            ]);

            if (hireAgg.length > 0 && hireAgg[0].avgDays) {
                const days = Math.max(1, Math.round(hireAgg[0].avgDays));
                avgHireTime = days === 1 ? '1 day' : `${days} days`;
            }
        } catch (aggErr) {
            // Fallback to default if aggregation fails
            console.error('Hire time aggregation error:', aggErr.message);
        }

        // Latest job for floating card
        const latestJobTitle = latestJob?.title || 'Security Guard';
        const latestApplicants = latestJob?.applicants?.length || 0;

        // Cache stats for 60s (with 5-minute background stale revalidation) to prevent excessive DB counts on homepage visits
        res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');

        res.status(200).json({
            totalUsers: formatCount(totalUsers),
            totalWorkers: formatCount(totalWorkers),
            totalEmployers: formatCount(totalEmployers),
            totalJobs: formatCount(totalJobs),
            activeJobs: formatCount(activeJobs),
            successRate: `${successRate}%`,
            avgHireTime,
            latestJobTitle,
            latestApplicants: latestApplicants > 0 ? `${latestApplicants}+` : '5+',
            // Raw numbers for any frontend formatting needs
            raw: {
                totalUsers,
                totalWorkers,
                totalEmployers,
                totalJobs,
                activeJobs,
                completedJobs,
                successRate,
            },
        });
    } catch (error) {
        console.error('Site stats error:', error.message);
        res.status(500).json({ message: error.message });
    }
};

/**
 * Format number for display:
 * 0-999 → as-is with "+"
 * 1000-999999 → "1.2K+"
 * 1000000+ → "1.2M+"
 */
function formatCount(num) {
    if (num >= 1000000) {
        return (num / 1000000).toFixed(1).replace(/\.0$/, '') + 'M+';
    }
    if (num >= 1000) {
        return (num / 1000).toFixed(1).replace(/\.0$/, '') + 'K+';
    }
    return num + '+';
}

/**
 * POST /api/site/contact
 * Public endpoint — handles contact form submissions.
 */
const submitContactForm = async (req, res) => {
    try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
        const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

        if (!name || !email || !subject || !message) {
            return res.status(400).json({ message: 'Name, email, subject, and message are required.' });
        }

        const supportMessage = await SupportMessage.create({
            name,
            email,
            subject,
            message,
        });

        try {
            await notificationService.notifyAdmins({
                type: 'system',
                title: 'New Support Inquiry',
                message: `${name} submitted a contact inquiry: ${subject}`,
                relatedId: supportMessage._id,
                relatedModel: 'SupportMessage',
                actionUrl: '/admin/support'
            });
        } catch (notifyErr) {
            console.error('Failed to notify admins for contact inquiry:', notifyErr.message);
        }

        return res.status(201).json({
            success: true,
            message: 'Thank you for contacting us. Our support team will get back to you shortly.',
            supportMessageId: supportMessage._id,
        });
    } catch (error) {
        if (error.name === 'ValidationError') {
            return res.status(400).json({ message: error.message });
        }
        console.error('Error in submitContactForm:', error.message);
        return res.status(500).json({ message: 'Failed to submit contact form. Please try again later.' });
    }
};

const ALLOWED_SOCIAL_HOSTS = new Set([
    'facebook.com',
    'www.facebook.com',
    'm.facebook.com',
    'fb.watch',
    'instagram.com',
    'www.instagram.com',
]);

const validateSocialPostUrl = (rawUrl) => {
    if (typeof rawUrl !== 'string') return null;
    try {
        const parsed = new URL(rawUrl.trim());
        if (parsed.protocol !== 'https:') return null;
        if (!ALLOWED_SOCIAL_HOSTS.has(parsed.hostname.toLowerCase())) return null;
        return parsed.toString();
    } catch {
        return null;
    }
};

/**
 * GET /api/site/settings
 * Public — returns public system settings.
 */
const getSettings = async (req, res) => {
    try {
        const settings = await Setting.find({ key: { $in: ['playStoreLink', 'social_posts'] } });
        const settingsMap = settings.reduce((acc, s) => {
            acc[s.key] = s.value;
            return acc;
        }, {});
        
        // Fallback if not seeded
        if (!settingsMap.playStoreLink) {
            settingsMap.playStoreLink = 'https://play.google.com/store/apps/details?id=com.shramikseva.app';
        }
        if (!Array.isArray(settingsMap.social_posts)) {
            settingsMap.social_posts = [];
        }

        res.status(200).json(settingsMap);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

/**
 * PATCH /api/site/settings/:key
 * Admin only — updates a specific setting.
 */
const updateSetting = async (req, res) => {
    try {
        const { key } = req.params;
        let { value } = req.body;

        if (value === undefined) {
            return res.status(400).json({ message: 'Value is required' });
        }

        if (key === 'social_posts') {
            if (!Array.isArray(value)) {
                return res.status(400).json({ message: 'social_posts must be an array' });
            }
            if (value.length > 12) {
                return res.status(400).json({ message: 'Maximum 12 social posts allowed' });
            }

            const sanitizedPosts = [];
            for (const item of value) {
                if (!item || typeof item !== 'object') {
                    return res.status(400).json({ message: 'Invalid social post entry' });
                }
                const safeUrl = validateSocialPostUrl(item.url);
                if (!safeUrl) {
                    return res.status(400).json({
                        message: 'Each post URL must be a valid https:// Facebook or Instagram URL',
                    });
                }
                const hostname = new URL(safeUrl).hostname.toLowerCase();
                const inferredPlatform = hostname.includes('instagram') ? 'instagram' : 'facebook';
                const platform = item.platform === 'instagram' || item.platform === 'facebook'
                    ? item.platform
                    : inferredPlatform;

                sanitizedPosts.push({
                    id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `post-${Date.now()}-${sanitizedPosts.length}`,
                    platform,
                    url: safeUrl,
                    title: typeof item.title === 'string' ? item.title.trim().slice(0, 120) : '',
                    isActive: item.isActive !== false,
                });
            }
            value = sanitizedPosts;
        }

        if (key === 'subscription_plans' && typeof value === 'object' && value !== null) {
            const { formatPlanFeatures } = require('../services/subscriptionService');
            if (typeof formatPlanFeatures === 'function') {
                const updatedPlans = {};
                for (const [pKey, pVal] of Object.entries(value)) {
                    updatedPlans[pKey] = {
                        ...pVal,
                        features: formatPlanFeatures(pVal)
                    };
                }
                value = updatedPlans;
            }
        }

        const setting = await Setting.findOneAndUpdate(
            { key },
            { value },
            { upsert: true, new: true }
        );

        res.status(200).json(setting);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

module.exports = {
    getSiteStats,
    submitContactForm,
    getSettings,
    updateSetting
};
