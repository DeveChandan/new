const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { corsOptions } = require('../middleware/security');
const { User } = require('../models/User');

let io;

// Store online users
const onlineUsers = new Map(); // userId -> socketId
const userSockets = new Map(); // socketId -> userId
// Rate limiting store for socket events
const rateLimits = new Map(); // socketId -> { count, lastReset }

const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute
const MAX_EVENTS_PER_WINDOW = 120; // 120 events per minute

const isConversationMember = async (conversationId, userId) => {
  if (!conversationId || !mongoose.Types.ObjectId.isValid(conversationId)) return false;
  const Conversation = require('../models/Conversation');
  const exists = await Conversation.exists({ _id: conversationId, members: userId });
  return Boolean(exists);
};

const initSocket = (httpServer) => {
  io = require('socket.io')(httpServer, {
    path: '/api/socket.io',
    cors: corsOptions,
  });

  // Socket authentication middleware
  io.use(async (socket, next) => {
    // Implement Event Rate Limiting per socket
    socket.use((packet, nextPacket) => {
      const now = Date.now();
      let limit = rateLimits.get(socket.id);

      if (!limit || now - limit.lastReset > RATE_LIMIT_WINDOW_MS) {
        limit = { count: 0, lastReset: now };
      }

      limit.count++;
      rateLimits.set(socket.id, limit);

      if (limit.count > MAX_EVENTS_PER_WINDOW) {
        console.warn(`🚀 Socket Rate Limit Exceeded for socket ${socket.id}`);
        return nextPacket(new Error('Rate limit exceeded. Please slow down.'));
      }
      nextPacket();
    });

    try {
      let token = socket.handshake.auth.token;

      // If no token in auth object, try to get it from cookies
      if (!token && socket.request.headers.cookie) {
        const cookie = require('cookie');
        const cookies = cookie.parse(socket.request.headers.cookie);
        token = cookies.access_token;
      }

      if (!token) {
        console.log('⚠️  Socket connection without token');
        // Allow connection but mark as unauthenticated
        socket.userId = null;
        return next();
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      const user = await User.findById(decoded.id).select('role isActive accountStatus passwordChangedAt');
      if (!user || user.isActive === false || user.accountStatus === 'suspended' || user.accountStatus === 'deactivated') {
        socket.userId = null;
        return next();
      }
      if (user.passwordChangedAt && decoded.iat) {
        const changedTs = Math.floor(user.passwordChangedAt.getTime() / 1000);
        if (decoded.iat < changedTs) {
          socket.userId = null;
          return next();
        }
      }

      socket.userId = user._id.toString();
      socket.userRole = user.role;
      next();
    } catch (error) {
      console.log('⚠️  Socket authentication error:', error.message);
      socket.userId = null;
      next();
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    console.log(`✅ Socket connected: ${socket.id}${userId ? ` (User: ${userId})` : ' (Unauthenticated)'}`);

    if (userId) {
      // Store user connection
      onlineUsers.set(userId, socket.id);
      userSockets.set(socket.id, userId);

      // Join user's personal room
      socket.join(`user:${userId}`);

      // Broadcast user online status
      socket.broadcast.emit('user:online', { userId });
    }

    // Join a conversation — verify user is a member first
    socket.on('joinConversation', async (conversationId) => {
      if (!userId) {
        return socket.emit('error', { message: 'Authentication required to join conversation' });
      }
      try {
        const Conversation = require('../models/Conversation');
        const conversation = await Conversation.findById(conversationId).select('members');
        if (!conversation) {
          return socket.emit('error', { message: 'Conversation not found' });
        }
        const isMember = conversation.members.some((m) => m.toString() === userId);
        if (!isMember) {
          return socket.emit('error', { message: 'Not authorized to join this conversation' });
        }
        socket.join(conversationId);
        console.log(`💬 User ${userId} joined conversation: ${conversationId}`);
      } catch (err) {
        console.error('joinConversation error:', err);
        socket.emit('error', { message: 'Failed to join conversation' });
      }
    });

    // Leave a conversation
    socket.on('leaveConversation', (conversationId) => {
      socket.leave(conversationId);
      console.log(`👋 User left conversation: ${conversationId}`);
    });

    // Join a job room — verify user is employer or assigned worker
    socket.on('joinJobRoom', async (jobId) => {
      if (!userId) {
        return socket.emit('error', { message: 'Authentication required to join job room' });
      }
      try {
        const Job = require('../models/Job');
        const job = await Job.findById(jobId).select('employer workers');
        if (!job) {
          return socket.emit('error', { message: 'Job not found' });
        }
        const isEmployer = job.employer.toString() === userId;
        const isWorker = job.workers && job.workers.some((w) => w.workerId && w.workerId.toString() === userId);
        if (!isEmployer && !isWorker) {
          return socket.emit('error', { message: 'Not authorized to join this job room' });
        }
        socket.join(`job:${jobId}`);
        console.log(`👷 User ${userId} joined job room: job:${jobId}`);
      } catch (err) {
        console.error('joinJobRoom error:', err);
        socket.emit('error', { message: 'Failed to join job room' });
      }
    });

    // Leave a job room
    socket.on('leaveJobRoom', (jobId) => {
      socket.leave(`job:${jobId}`);
      console.log(`👋 User left job room: job:${jobId}`);
    });

    // Send message (legacy support - secured)
    socket.on('sendMessage', async ({ conversationId, text }) => {
      if (!userId) {
        return socket.emit('error', { message: 'Authentication required to send messages' });
      }
      try {
        const Conversation = require('../models/Conversation');
        const conversation = await Conversation.findById(conversationId).select('members');
        if (!conversation || !conversation.members.some(m => m.toString() === userId)) {
          return socket.emit('error', { message: 'Not authorized for this conversation' });
        }
        io.to(conversationId).emit('receiveMessage', { conversationId, sender: userId, text });
      } catch (err) {
        console.error('Socket sendMessage error:', err);
      }
    });

    // Notifications (legacy support - restricted to server-side dispatch)
    socket.on('sendNotification', () => {
      socket.emit('error', { message: 'Direct client-side notification dispatch is disabled for security' });
    });

    // Join a user-specific room — only allow joining own personal room
    socket.on('joinUserRoom', (userRoomId) => {
      if (!userId || userRoomId !== userId) {
        return socket.emit('error', { message: 'Not authorized to join this room' });
      }
      // User is already auto-joined to user:${userId} on connection; this is a no-op for safety
      console.log(`🔐 User ${userId} confirmed in their personal room`);
    });

    // Typing indicators — require authentication and conversation membership
    socket.on('typing:start', async ({ conversationId, receiverId } = {}) => {
      if (!userId || !(await isConversationMember(conversationId, userId))) return;
      socket.to(conversationId).emit('typing:start', {
        conversationId,
        userId,
      });

      if (receiverId && mongoose.Types.ObjectId.isValid(receiverId)) {
        io.to(`user:${receiverId}`).emit('typing:start', {
          conversationId,
          userId,
        });
      }
    });

    socket.on('typing:stop', async ({ conversationId, receiverId } = {}) => {
      if (!userId || !(await isConversationMember(conversationId, userId))) return;
      socket.to(conversationId).emit('typing:stop', {
        conversationId,
        userId,
      });

      if (receiverId && mongoose.Types.ObjectId.isValid(receiverId)) {
        io.to(`user:${receiverId}`).emit('typing:stop', {
          conversationId,
          userId,
        });
      }
    });

    // Legacy typing events
    socket.on('typing', async ({ conversationId } = {}) => {
      if (!userId || !(await isConversationMember(conversationId, userId))) return;
      socket.to(conversationId).emit('userTyping', { userId });
    });

    socket.on('stopTyping', async ({ conversationId } = {}) => {
      if (!userId || !(await isConversationMember(conversationId, userId))) return;
      socket.to(conversationId).emit('userStoppedTyping', { userId });
    });

    // Message status updates — require auth, valid IDs, conversation membership, and non-self sender
    socket.on('message:read', async ({ messageId, conversationId, senderId } = {}) => {
      if (!userId || !mongoose.Types.ObjectId.isValid(messageId) || !mongoose.Types.ObjectId.isValid(conversationId)) {
        return;
      }
      try {
        if (!(await isConversationMember(conversationId, userId))) return;
        const Message = require('../models/Message');
        const message = await Message.findOneAndUpdate(
          { _id: messageId, conversationId, sender: { $ne: userId } },
          { status: 'read' },
          { new: true }
        );
        if (!message) return;

        const messageBody = {
          messageId: message._id.toString(),
          conversationId: conversationId.toString(),
          readBy: userId.toString(),
          clientMessageId: message.clientMessageId
        };

        const resolvedSenderId = message.sender?.toString() || senderId?.toString();
        if (resolvedSenderId) {
          io.to(`user:${resolvedSenderId}`).emit('message:read', messageBody);
        }
        io.to(conversationId.toString()).emit('message:read', messageBody);
        io.to(conversationId.toString()).emit('messageRead', { messageId: message._id.toString() });
      } catch (error) {
        console.error('Error updating message read status via socket:', error);
      }
    });

    socket.on('message:delivered', async ({ messageId, conversationId } = {}) => {
      if (!userId || !mongoose.Types.ObjectId.isValid(messageId) || !mongoose.Types.ObjectId.isValid(conversationId)) {
        return;
      }
      try {
        if (!(await isConversationMember(conversationId, userId))) return;
        const Message = require('../models/Message');
        // Only update if current status is 'sent' and caller is not the sender
        const message = await Message.findOneAndUpdate(
          { _id: messageId, conversationId, sender: { $ne: userId }, status: 'sent' },
          { status: 'delivered' },
          { new: true }
        );

        if (message) {
          const senderId = message.sender.toString();
          const msgId = message._id.toString();
          const convId = conversationId.toString();
          const messageBody = { messageId: msgId, conversationId: convId, clientMessageId: message.clientMessageId };
          const personalRoom = `user:${senderId}`;

          io.to(convId).emit('message:delivered', messageBody);
          io.to(convId).emit('messageDelivered', { messageId: msgId });
          io.to(personalRoom).emit('message:delivered', messageBody);
          io.to(personalRoom).emit('messageDelivered', { messageId: msgId });
        }
      } catch (error) {
        console.error('Error updating message delivered status via socket:', error);
      }
    });

    // Legacy message status events
    socket.on('markMessageDelivered', async ({ conversationId, messageId } = {}) => {
      if (!userId || !mongoose.Types.ObjectId.isValid(messageId) || !mongoose.Types.ObjectId.isValid(conversationId)) {
        return;
      }
      try {
        if (!(await isConversationMember(conversationId, userId))) return;
        const Message = require('../models/Message');
        const updated = await Message.findOneAndUpdate(
          { _id: messageId, conversationId, sender: { $ne: userId }, status: 'sent' },
          { status: 'delivered' }
        );
        if (updated) {
          socket.to(conversationId).emit('messageDelivered', { messageId });
        }
      } catch (error) {
        console.error('Error in legacy delivered event:', error);
      }
    });

    socket.on('markMessageRead', async ({ conversationId, messageId } = {}) => {
      if (!userId || !mongoose.Types.ObjectId.isValid(messageId) || !mongoose.Types.ObjectId.isValid(conversationId)) {
        return;
      }
      try {
        if (!(await isConversationMember(conversationId, userId))) return;
        const Message = require('../models/Message');
        const updated = await Message.findOneAndUpdate(
          { _id: messageId, conversationId, sender: { $ne: userId } },
          { status: 'read' }
        );
        if (updated) {
          socket.to(conversationId).emit('messageRead', { messageId });
        }
      } catch (error) {
        console.error('Error in legacy read event:', error);
      }
    });

    // Notification read
    socket.on('notification:read', ({ notificationId } = {}) => {
      if (!userId) return;
      console.log(`📬 Notification ${notificationId} read by ${userId}`);
    });

    // Get online status for specific users
    socket.on('users:getOnlineStatus', ({ userIds } = {}, callback) => {
      if (!userId || !Array.isArray(userIds)) {
        if (typeof callback === 'function') callback({});
        return;
      }
      const onlineStatus = {};
      userIds.slice(0, 100).forEach(id => {
        if (typeof id === 'string') {
          onlineStatus[id] = onlineUsers.has(id);
        }
      });
      if (typeof callback === 'function') callback(onlineStatus);
    });

    // Handle user going offline
    socket.on('disconnect', () => {
      console.log(`❌ Socket disconnected: ${socket.id}${userId ? ` (User: ${userId})` : ''}`);
      rateLimits.delete(socket.id);

      if (userId) {
        onlineUsers.delete(userId);
        userSockets.delete(socket.id);

        // Broadcast user offline status
        socket.broadcast.emit('user:offline', { userId });
      }
    });
  });

  console.log('🚀 Socket.IO initialized');
};

const getIo = () => {
  if (!io) {
    throw new Error('Socket.io not initialized!');
  }
  return io;
};

// Helper functions
const emitToUser = (userId, event, data) => {
  if (!io) return false;
  const socketId = onlineUsers.get(userId);
  if (socketId) {
    io.to(`user:${userId}`).emit(event, data);
    return true;
  }
  return false;
};

const emitToUsers = (userIds, event, data) => {
  if (!io) return;
  userIds.forEach(userId => {
    io.to(`user:${userId}`).emit(event, data);
  });
};

const isUserOnline = (userId) => {
  return onlineUsers.has(userId);
};

const getOnlineUsers = () => {
  return Array.from(onlineUsers.keys());
};

const emitNotification = (userId, notification) => {
  if (!io) return false;
  io.to(`user:${userId}`).emit('notification:new', notification);
  return true;
};

const emitMessage = (userId, message) => {
  if (!io) return false;
  io.to(`user:${userId}`).emit('message:new', message);
  return true;
};

const emitConversationUpdate = (userId, conversation) => {
  if (!io) return false;
  io.to(`user:${userId}`).emit('conversation:update', conversation);
  return true;
};

module.exports = {
  initSocket,
  getIo,
  emitToUser,
  emitToUsers,
  isUserOnline,
  getOnlineUsers,
  emitNotification,
  emitMessage,
  emitConversationUpdate,
};
