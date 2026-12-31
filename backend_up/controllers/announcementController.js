const Announcement = require('../models/Announcement');
const { User } = require('../models/User');
const { getIo } = require('../socket');
const notificationService = require('../services/notificationService');
const { logActivity } = require('../services/activityService');

/**
 * GET /api/announcements/active
 * Public / client endpoint to fetch active announcements & maintenance alerts
 */
const getActiveAnnouncements = async (req, res) => {
    try {
        const platform = (req.query.platform || 'all').toLowerCase();
        const role = (req.query.role || req.user?.role || 'all').toLowerCase();
        const now = new Date();

        const query = {
            isActive: true,
            startDate: { $lte: now },
            $or: [
                { endDate: { $exists: false } },
                { endDate: null },
                { endDate: { $gte: now } }
            ]
        };

        if (platform !== 'all') {
            query.platform = { $in: ['all', platform] };
        }

        if (role !== 'all') {
            query.targetAudience = { $in: ['all', role] };
        }

        const announcements = await Announcement.find(query)
            .sort({ createdAt: -1 })
            .limit(10)
            .lean();

        res.status(200).json({
            success: true,
            count: announcements.length,
            announcements
        });
    } catch (error) {
        console.error('[AnnouncementController] Error fetching active announcements:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * GET /api/announcements/admin
 * Admin endpoint to list all past & active announcements
 */
const getAllAnnouncements = async (req, res) => {
    try {
        const page = parseInt(req.query.page, 10) || 1;
        const pageSize = parseInt(req.query.pageSize, 10) || 20;
        const skip = (page - 1) * pageSize;

        const [announcements, total] = await Promise.all([
            Announcement.find()
                .populate('createdBy', 'name email role')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(pageSize)
                .lean(),
            Announcement.countDocuments()
        ]);

        res.status(200).json({
            success: true,
            announcements,
            total,
            page,
            pages: Math.ceil(total / pageSize)
        });
    } catch (error) {
        console.error('[AnnouncementController] Error fetching all announcements:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * POST /api/announcements/admin
 * Admin endpoint to create and broadcast a new service alert or maintenance notification
 */
const createAnnouncement = async (req, res) => {
    try {
        const {
            title,
            message,
            type = 'info',
            targetAudience = 'all',
            platform = 'all',
            isDismissible = true,
            actionUrl,
            actionLabel = 'Learn More',
            startDate,
            endDate,
            showBanner = true,
            sendInApp,
            sendPush = false
        } = req.body;

        const shouldShowBanner = Boolean(showBanner);
        const shouldSendInApp = sendInApp !== undefined ? Boolean(sendInApp) : Boolean(sendPush);
        const shouldSendPush = Boolean(sendPush);

        if (!title || !message) {
            return res.status(400).json({ success: false, message: 'Title and message are required' });
        }

        if (!shouldShowBanner && !shouldSendInApp && !shouldSendPush) {
            return res.status(400).json({ success: false, message: 'Select at least one delivery option (Banner, In-App, or Mobile Push)' });
        }

        const announcement = await Announcement.create({
            title,
            message,
            type,
            targetAudience,
            platform,
            isActive: shouldShowBanner,
            isDismissible,
            actionUrl,
            actionLabel,
            startDate: startDate ? new Date(startDate) : new Date(),
            endDate: endDate ? new Date(endDate) : undefined,
            sendPush: shouldSendPush,
            createdBy: req.user._id
        });

        // 1. Broadcast real-time banner event via Socket.IO only if banner is enabled
        if (shouldShowBanner) {
            try {
                const io = getIo();
                io.emit('announcement:active', announcement);
            } catch (socketErr) {
                console.warn('[AnnouncementController] Socket broadcast error:', socketErr.message);
            }
        }

        // 2. Dispatch In-App and/or Mobile Push notifications to target users in batches
        let totalRecipients = 0;
        let inAppSent = 0;
        let pushSent = 0;

        if (shouldSendInApp || shouldSendPush) {
            const userQuery = {};
            if (targetAudience !== 'all') {
                userQuery.role = targetAudience;
            }

            const recipients = await User.find(userQuery).select('_id role email mobile');
            totalRecipients = recipients.length;

            const batchSize = 30;
            for (let i = 0; i < recipients.length; i += batchSize) {
                const batch = recipients.slice(i, i + batchSize);
                await Promise.allSettled(batch.map(async (u) => {
                    try {
                        const notifPayload = {
                            userId: u._id,
                            userRole: u.role,
                            type: 'system',
                            title,
                            message,
                            actionUrl: actionUrl || null
                        };

                        let savedNotif = notifPayload;
                        if (shouldSendInApp) {
                            savedNotif = await notificationService.createNotification(notifPayload);
                            notificationService.sendNotification(u._id, savedNotif);
                            inAppSent++;
                        }

                        if (shouldSendPush) {
                            await notificationService.sendPushNotification(u._id, savedNotif);
                            pushSent++;
                        }
                    } catch (e) {
                        // ignore individual failures
                    }
                }));
            }

            announcement.pushDeliveryStats = {
                totalRecipients,
                inAppSent,
                pushSent
            };
            await announcement.save();
        }

        // 3. Log admin activity
        logActivity({
            user: req.user._id,
            userName: req.user.name,
            role: 'admin',
            action: 'BROADCAST_ANNOUNCEMENT_CREATED',
            category: 'system',
            description: `Admin created broadcast announcement: "${title}" (${type})`,
            metadata: {
                announcementId: announcement._id,
                type,
                targetAudience,
                platform,
                sendPush,
                totalRecipients
            },
            req
        });

        res.status(201).json({
            success: true,
            message: 'Announcement broadcasted successfully',
            announcement
        });
    } catch (error) {
        console.error('[AnnouncementController] Error creating announcement:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * PUT /api/announcements/admin/:id
 * Admin endpoint to update an announcement
 */
const updateAnnouncement = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, message, type, targetAudience, platform, isActive, isDismissible, actionUrl, actionLabel, startDate, endDate } = req.body || {};
        const updates = {};
        if (title !== undefined) updates.title = title;
        if (message !== undefined) updates.message = message;
        if (type !== undefined) updates.type = type;
        if (targetAudience !== undefined) updates.targetAudience = targetAudience;
        if (platform !== undefined) updates.platform = platform;
        if (isActive !== undefined) updates.isActive = isActive;
        if (isDismissible !== undefined) updates.isDismissible = isDismissible;
        if (actionUrl !== undefined) updates.actionUrl = actionUrl;
        if (actionLabel !== undefined) updates.actionLabel = actionLabel;
        if (startDate !== undefined) updates.startDate = startDate;
        if (endDate !== undefined) updates.endDate = endDate;

        const announcement = await Announcement.findByIdAndUpdate(id, updates, { new: true, runValidators: true });

        if (!announcement) {
            return res.status(404).json({ success: false, message: 'Announcement not found' });
        }

        // Re-broadcast updated announcement via Socket.io
        try {
            const io = getIo();
            io.emit('announcement:active', announcement);
        } catch (socketErr) {
            // ignore
        }

        res.status(200).json({
            success: true,
            message: 'Announcement updated successfully',
            announcement
        });
    } catch (error) {
        console.error('[AnnouncementController] Error updating announcement:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * PATCH /api/announcements/admin/:id/toggle
 * Admin endpoint to toggle active status on/off
 */
const toggleAnnouncementStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const announcement = await Announcement.findById(id);

        if (!announcement) {
            return res.status(404).json({ success: false, message: 'Announcement not found' });
        }

        announcement.isActive = !announcement.isActive;
        await announcement.save();

        try {
            const io = getIo();
            io.emit('announcement:active', announcement);
        } catch (socketErr) {
            // ignore
        }

        res.status(200).json({
            success: true,
            message: `Announcement ${announcement.isActive ? 'activated' : 'deactivated'} successfully`,
            announcement
        });
    } catch (error) {
        console.error('[AnnouncementController] Error toggling announcement:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * DELETE /api/announcements/admin/:id
 * Admin endpoint to delete an announcement
 */
const deleteAnnouncement = async (req, res) => {
    try {
        const { id } = req.params;
        const announcement = await Announcement.findByIdAndDelete(id);

        if (!announcement) {
            return res.status(404).json({ success: false, message: 'Announcement not found' });
        }

        res.status(200).json({
            success: true,
            message: 'Announcement deleted successfully'
        });
    } catch (error) {
        console.error('[AnnouncementController] Error deleting announcement:', error);
        res.status(500).json({ success: false, message: error.message });
    }
};

module.exports = {
    getActiveAnnouncements,
    getAllAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    toggleAnnouncementStatus,
    deleteAnnouncement
};
