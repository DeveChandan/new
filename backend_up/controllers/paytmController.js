const https = require('https');
const PaytmChecksum = require('paytmchecksum');
const Payment = require('../models/Payment');
const { activateSubscription, activateWorklogAddon, calculatePlanPrice } = require('../services/subscriptionService');
const { emitToUser } = require('../socket');
const { queryPaytmStatus, getPaytmConfig } = require('../utils/paytmUtils');

/**
 * Atomic Payment Fulfillment Processor
 * Idempotently marks a payment as success, emits WebSocket update, and activates subscription/addon.
 * Guarantees single execution even under concurrent webhook/callback/polling requests.
 */
const fulfillPaymentSuccess = async ({ orderId, txnId, bankTxnId, paymentMethod, gatewayResponse, source = 'callback' }) => {
    // 1. Fetch current payment
    const existingPayment = await Payment.findOne({ orderId });
    if (!existingPayment) {
        console.warn(`[Payment] Order ${orderId} not found in database.`);
        return { success: false, reason: 'order_not_found' };
    }

    if (existingPayment.status === 'success') {
        console.log(`[Payment] Order ${orderId} already successfully processed. Skipping duplicate (${source}).`);
        return { success: true, alreadyProcessed: true, payment: existingPayment };
    }

    // 2. Atomic findOneAndUpdate to guarantee single execution even under concurrent requests
    const payment = await Payment.findOneAndUpdate(
        { orderId, status: { $ne: 'success' } },
        {
            $set: {
                status: 'success',
                txnId: txnId || existingPayment.txnId,
                bankTxnId: bankTxnId || existingPayment.bankTxnId,
                paymentMethod: paymentMethod || existingPayment.paymentMethod,
                gatewayResponse: gatewayResponse || existingPayment.gatewayResponse
            }
        },
        { new: true }
    );

    if (!payment) {
        // Another concurrent request updated it to success in the interim
        console.log(`[Payment] Concurrent processing won by another worker for ${orderId}`);
        const current = await Payment.findOne({ orderId });
        return { success: true, alreadyProcessed: true, payment: current };
    }

    console.log(`✅ [Payment] Order ${orderId} atomically marked as SUCCESS via ${source}. Fulfilling access...`);

    // 3. Emit real-time WebSocket update to connected user
    try {
        emitToUser(payment.user.toString(), 'payment:status', {
            orderId: payment.orderId,
            status: 'success',
            txnId: payment.txnId
        });
    } catch (wsErr) {
        console.warn('[Payment] WebSocket status notification failed:', wsErr.message);
    }

    // 4. Decoupled async fulfillment: Activate plan or addon
    setImmediate(async () => {
        try {
            if (payment.planId === 'worklog_access') {
                await activateWorklogAddon(payment.user);
                console.log(`✅ Worklog Access activated asynchronously for user ${payment.user}`);
            } else if (payment.planId) {
                await activateSubscription(payment.user, payment.planId);
                console.log(`✅ Subscription activated asynchronously for user ${payment.user} - Plan: ${payment.planId}`);
            }
        } catch (activationErr) {
            console.error(`❌ Fulfillment error for user ${payment.user}, order ${orderId}:`, activationErr);
        }
    });

    return { success: true, alreadyProcessed: false, payment };
};

/**
 * Initiate Paytm Payment
 * @route POST /api/payments/paytm/initiate
 */
exports.initiateWithPaytm = async (req, res) => {
    try {
        const { orderId, email, phone, planId, platform } = req.body;
        let { amount } = req.body;
        // Security: always bind payment initiation to the authenticated user, ignoring client-supplied customerId
        const customerId = req.user._id.toString();
        const trimmedOrderId = typeof orderId === 'string' ? orderId.trim() : '';

        if (!trimmedOrderId || !/^[A-Za-z0-9_-]{4,50}$/.test(trimmedOrderId) || !planId) {
            return res.status(400).json({ success: false, message: 'Invalid or missing orderId or planId' });
        }

        const existingOrder = await Payment.findOne({ orderId: trimmedOrderId }).select('user status');
        if (existingOrder) {
            if (existingOrder.user.toString() !== customerId) {
                return res.status(403).json({ success: false, message: 'Order ID belongs to another account' });
            }
            if (existingOrder.status === 'success') {
                return res.status(409).json({ success: false, message: 'Order ID has already been fulfilled' });
            }
        }

        // --- Server-side Dynamic Price Recalculation ---
        const pricing = await calculatePlanPrice(customerId, planId);
        const calculatedAmount = pricing.totalAmount;

        if (amount && Math.abs(parseFloat(amount) - calculatedAmount) > 1) {
            console.warn(`🚨 Price Manipulation Attempt! User ${customerId} requested ${amount} for ${planId}, server calculated ${calculatedAmount}.`);
        }

        amount = calculatedAmount;

        const { mid: MID, mkey: MKEY, website: WEBSITE } = getPaytmConfig();

        if (!MKEY || MKEY === 'YOUR_KEY_HERE') {
            console.error('❌ Paytm Error: PAYTM_MERCHANT_KEY is not configured in .env');
            return res.status(500).json({
                success: false,
                message: 'Paytm configuration error: PAYTM_MERCHANT_KEY is missing. Please check server .env.'
            });
        }

        const paytmParams = {};
        paytmParams.body = {
            requestType: "Payment",
            mid: MID,
            websiteName: WEBSITE,
            orderId: trimmedOrderId,
            callbackUrl: (process.env.PAYTM_CALLBACK_URL && process.env.PAYTM_CALLBACK_URL.trim().endsWith('=')
                ? process.env.PAYTM_CALLBACK_URL.trim() + trimmedOrderId
                : (process.env.PAYTM_CALLBACK_URL ? process.env.PAYTM_CALLBACK_URL.trim() + `?ORDER_ID=${encodeURIComponent(trimmedOrderId)}` : "")),
            txnAmount: {
                value: parseFloat(amount).toFixed(2),
                currency: "INR",
            },
            userInfo: {
                custId: customerId,
                mobile: phone ? phone.toString().trim() : "",
                email: email ? email.toString().trim() : "",
            },
        };

        paytmParams.body.channelId = platform === 'web' ? 'WEB' : (process.env.PAYTM_CHANNEL_ID || "WAP").trim();
        paytmParams.body.industryTypeId = (process.env.PAYTM_INDUSTRY_TYPE_ID || "Retail").trim();

        if (!paytmParams.body.userInfo.mobile) delete paytmParams.body.userInfo.mobile;
        if (!paytmParams.body.userInfo.email) delete paytmParams.body.userInfo.email;

        // Generate checksum
        let checksum;
        try {
            const bodyString = JSON.stringify(paytmParams.body);
            checksum = await PaytmChecksum.generateSignature(bodyString, MKEY);
        } catch (checksumError) {
            console.error('Checksum Generation Error:', checksumError);
            return res.status(500).json({ success: false, message: 'Failed to generate payment signature' });
        }

        paytmParams.head = { signature: checksum };
        const post_data = JSON.stringify(paytmParams);

        const options = {
            hostname: WEBSITE === 'WEBSTAGING' ? 'securestage.paytmpayments.com' : 'secure.paytmpayments.com',
            port: 443,
            path: `/theia/api/v1/initiateTransaction?mid=${encodeURIComponent(MID)}&orderId=${encodeURIComponent(trimmedOrderId)}`,
            method: 'POST',
            timeout: 10000,
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(post_data),
                'User-Agent': 'Node/22'
            }
        };

        let response = "";
        let responded = false;
        const post_req = https.request(options, (post_res) => {
            post_res.on('data', (chunk) => { response += chunk; });
            post_res.on('end', async () => {
                if (responded) return;
                let resData;
                try {
                    resData = JSON.parse(response);
                } catch (parseError) {
                    responded = true;
                    console.error('Paytm Response Parse Error:', parseError.message);
                    return res.status(502).json({ success: false, message: 'Invalid response from Paytm' });
                }

                if (resData.body && resData.body.resultInfo && resData.body.resultInfo.resultStatus === 'S') {
                    // Create pending payment record in DB
                    try {
                        await Payment.findOneAndUpdate(
                            { orderId: trimmedOrderId, user: customerId, status: { $ne: 'success' } },
                            {
                                user: customerId,
                                orderId: trimmedOrderId,
                                amount: parseFloat(amount),
                                planId: planId,
                                platform: platform || 'mobile',
                                status: 'pending'
                            },
                            { upsert: true, new: true }
                        );
                    } catch (dbError) {
                        console.error('Database Error creating payment record:', dbError);
                    }

                    responded = true;
                    res.status(200).json({
                        success: true,
                        txnToken: resData.body.txnToken,
                        orderId: paytmParams.body.orderId,
                        mid: MID,
                        host: WEBSITE === 'WEBSTAGING' ? 'securestage.paytmpayments.com' : 'secure.paytmpayments.com'
                    });
                } else {
                    responded = true;
                    console.error('Paytm Initiation Failed:', resData.body?.resultInfo);
                    res.status(502).json({
                        success: false,
                        message: 'Paytm initiation failed'
                    });
                }
            });
        });

        post_req.setTimeout(10000, () => {
            post_req.destroy(new Error('Paytm request timed out'));
        });

        post_req.on('error', (e) => {
            if (responded) return;
            responded = true;
            console.error('Paytm Request Error:', e.message);
            res.status(504).json({ success: false, message: 'Failed to connect to Paytm' });
        });

        post_req.write(post_data);
        post_req.end();

    } catch (error) {
        console.error('Paytm Initiate Error:', error);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: 'Internal server error' });
        }
    }
};

/**
 * Handle Paytm Server-to-Server (S2S) Webhook
 * @route POST /api/payments/paytm/webhook
 */
exports.handlePaytmWebhook = async (req, res) => {
    try {
        const paytmParams = { ...req.body };
        const checksum = paytmParams.CHECKSUMHASH;
        delete paytmParams.CHECKSUMHASH;

        const { mkey: MKEY } = getPaytmConfig();
        if (!MKEY) {
            console.error('❌ Paytm Webhook Error: PAYTM_MERCHANT_KEY not configured');
            return res.status(500).json({ success: false, message: 'Server configuration error' });
        }

        const isVerifySignature = checksum && PaytmChecksum.verifySignature(paytmParams, MKEY, checksum);
        if (!isVerifySignature) {
            console.warn('🚨 Paytm Webhook: Invalid signature received for order:', paytmParams.ORDERID);
            return res.status(400).json({ success: false, message: 'Signature verification failed' });
        }

        const orderId = paytmParams.ORDERID;
        const resultStatus = paytmParams.STATUS;
        const txnId = paytmParams.TXNID;

        const payment = await Payment.findOne({ orderId });
        if (!payment) {
            console.warn(`[Paytm Webhook] Webhook received for unknown order: ${orderId}`);
            return res.status(404).json({ success: false, message: 'Order not found' });
        }

        if (resultStatus === 'TXN_SUCCESS') {
            // Verify amount
            if (parseFloat(paytmParams.TXNAMOUNT) !== payment.amount) {
                console.error(`🚨 Paytm Webhook Amount Mismatch for order ${orderId}: Stored ${payment.amount}, received ${paytmParams.TXNAMOUNT}`);
                await Payment.findOneAndUpdate(
                    { orderId },
                    { $set: { status: 'failure', gatewayResponse: { ...paytmParams, errorReason: 'Amount Validation Failed' } } }
                );
                emitToUser(payment.user.toString(), 'payment:status', { orderId, status: 'failed', error: 'Amount validation failed' });
                return res.status(400).json({ success: false, message: 'Amount mismatch' });
            }

            await fulfillPaymentSuccess({
                orderId,
                txnId,
                bankTxnId: paytmParams.BANKTXNID,
                paymentMethod: paytmParams.PAYMENTMODE,
                gatewayResponse: paytmParams,
                source: 's2s_webhook'
            });

            return res.status(200).json({ status: 'SUCCESS', message: 'Webhook processed successfully' });
        } else {
            if (payment.status !== 'success') {
                await Payment.findOneAndUpdate(
                    { orderId, status: { $ne: 'success' } },
                    { $set: { status: 'failure', gatewayResponse: paytmParams } }
                );
                emitToUser(payment.user.toString(), 'payment:status', { orderId, status: 'failed' });
            }
            return res.status(200).json({ status: 'FAILED', message: 'Payment failure acknowledged' });
        }
    } catch (error) {
        console.error('❌ Paytm Webhook Error:', error);
        return res.status(500).json({ success: false, message: 'Internal server error processing webhook' });
    }
};

/**
 * Handle Paytm Browser Callback (Form POST redirection)
 * @route POST /api/payments/paytm/callback
 */
exports.handlePaytmCallback = async (req, res) => {
    try {
        const paytmParams = { ...req.body };
        const checksum = paytmParams.CHECKSUMHASH;
        delete paytmParams.CHECKSUMHASH;

        const { mkey: MKEY } = getPaytmConfig();
        const isVerifySignature = checksum && PaytmChecksum.verifySignature(paytmParams, MKEY, checksum);

        let status = 'failure';
        let orderId = paytmParams.ORDERID;
        let txnId = paytmParams.TXNID;

        const payment = await Payment.findOne({ orderId: orderId });

        if (isVerifySignature) {
            const resultStatus = paytmParams.STATUS;

            if (resultStatus === 'TXN_SUCCESS') {
                if (payment && parseFloat(paytmParams.TXNAMOUNT) !== payment.amount) {
                    console.error(`🚨 Payment Amount Mismatch for order ${orderId}: Expected ${payment.amount}, got ${paytmParams.TXNAMOUNT}.`);
                    payment.status = 'failure';
                    payment.gatewayResponse = { ...paytmParams, errorReason: 'Amount Validation Failed' };
                    await payment.save();
                    status = 'failed';
                    emitToUser(payment.user.toString(), 'payment:status', { orderId, status: 'failed', error: 'Amount validation failed' });
                } else {
                    status = 'success';
                    await fulfillPaymentSuccess({
                        orderId,
                        txnId,
                        bankTxnId: paytmParams.BANKTXNID,
                        paymentMethod: paytmParams.PAYMENTMODE,
                        gatewayResponse: paytmParams,
                        source: 'browser_callback'
                    });
                }
            } else {
                status = 'failed';
                if (payment && payment.status !== 'success') {
                    payment.status = 'failure';
                    payment.gatewayResponse = paytmParams;
                    await payment.save();
                    emitToUser(payment.user.toString(), 'payment:status', { orderId, status: 'failed' });
                }
            }
        }

        const safeOrderId = typeof orderId === 'string' ? orderId.replace(/[^A-Za-z0-9_-]/g, '') : '';
        const safeTxnId = typeof txnId === 'string' ? txnId.replace(/[^A-Za-z0-9_-]/g, '') : '';
        const escapeHtml = (str) => String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;');

        // Determine Redirect URL based on platform
        let redirectUrl;
        let extractedLocale = 'en';
        if (safeOrderId && safeOrderId.startsWith('SS-') && safeOrderId.includes('-WEB-')) {
            const parts = safeOrderId.split('-');
            if (parts.length >= 2) {
                const potentialLocale = parts[1].toLowerCase();
                if (['en', 'hi', 'bn', 'te', 'ta', 'mr', 'gu', 'kn', 'ml', 'pa', 'or', 'as'].includes(potentialLocale)) {
                    extractedLocale = potentialLocale;
                }
            }
        }

        if (payment && payment.platform === 'web') {
            const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');
            redirectUrl = `${frontendUrl}/${extractedLocale}/subscriptions/status?status=${encodeURIComponent(status)}&orderId=${encodeURIComponent(safeOrderId)}&txnId=${encodeURIComponent(safeTxnId)}&plan=${encodeURIComponent(payment.planId || '')}`;
        } else {
            // Mobile App Deep Link
            redirectUrl = `shramiksevaapp://payment-status?status=${encodeURIComponent(status)}&orderId=${encodeURIComponent(safeOrderId)}&txnId=${encodeURIComponent(safeTxnId)}`;
        }

        const safeHref = escapeHtml(redirectUrl);
        const safeJsRedirect = JSON.stringify(redirectUrl).replace(/</g, '\\u003c');

        res.send(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>Payment Status</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <style>
                        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; background-color: #f5f5f5; }
                        .card { background: white; padding: 2rem; border-radius: 1rem; box-shadow: 0 4px 6px rgba(0,0,0,0.1); text-align: center; max-width: 90%; }
                        h1 { color: ${status === 'success' ? '#4CAF50' : '#F44336'}; margin-bottom: 1rem; }
                        p { color: #666; margin-bottom: 2rem; }
                        .btn { display: inline-block; background: #2196F3; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; font-weight: bold; }
                    </style>
                </head>
                <body>
                    <div class="card">
                        <h1>Payment ${status === 'success' ? 'Successful' : 'Failed'}</h1>
                        <p>Redirecting you back to Shramik Seva...</p>
                        <a href="${safeHref}" class="btn">Return Now</a>
                    </div>
                    <script>
                        setTimeout(function() {
                            window.location.href = ${safeJsRedirect};
                        }, 800);
                    </script>
                </body>
            </html>
        `);

    } catch (error) {
        console.error('Callback Error:', error);
        res.status(500).send('<h1>Something went wrong processing the callback</h1>');
    }
};

/**
 * Render Paytm Payment Form (for WebBrowser handoff)
 */
exports.renderPaytmForm = async (req, res) => {
    try {
        const { txnToken, orderId, mid } = req.query;

        if (!txnToken || !orderId || !mid) {
            return res.status(400).send('<h1>Invalid Payment Parameters</h1>');
        }

        const escapeHtml = (str) => String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#x27;')
            .replace(/\//g, '&#x2F;');

        const safeTxnToken = escapeHtml(txnToken);
        const safeOrderId = escapeHtml(orderId);
        const safeMid = escapeHtml(mid);

        const { website: WEBSITE } = getPaytmConfig();
        const host = WEBSITE === 'WEBSTAGING' ? 'securestage.paytmpayments.com' : 'secure.paytmpayments.com';

        res.send(`
            <!DOCTYPE html>
            <html>
                <head>
                    <title>Processing Payment...</title>
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <style>
                        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; display: flex; justify-content: center; align-items: center; height: 100vh; margin: 0; background-color: #f5f5f5; }
                        .container { background: white; padding: 2.5rem; border-radius: 1.5rem; box-shadow: 0 10px 25px rgba(0,0,0,0.1); text-align: center; max-width: 450px; width: 90%; }
                        h1 { color: #1A1A2E; margin-bottom: 1rem; font-size: 1.5rem; font-weight: 700; }
                        p { color: #64748B; margin-bottom: 2rem; line-height: 1.5; }
                        .loader { border: 4px solid #f3f3f3; border-top: 4px solid #2196F3; border-radius: 50%; width: 48px; height: 48px; animation: spin 1s linear infinite; margin: 0 auto 24px; }
                        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                        .btn { display: inline-block; background: #2196F3; color: white; padding: 14px 28px; text-decoration: none; border-radius: 10px; font-weight: 600; border: none; cursor: pointer; transition: background 0.2s; width: 100%; }
                        .btn:hover { background: #1976D2; }
                        .secondary-text { margin-top: 1.5rem; color: #94A3B8; font-size: 0.875rem; }
                    </style>
                </head>
                <body>
                    <div class="container">
                        <div class="loader"></div>
                        <h1>Processing Payment</h1>
                        <p>We are securely redirecting you to the payment gateway. <strong>Please do not refresh or close this page.</strong></p>
                        
                        <form id="paytmForm" method="post" action="https://${host}/theia/api/v1/showPaymentPage?mid=${safeMid}&orderId=${safeOrderId}" name="paytmForm">
                            <input type="hidden" name="mid" value="${safeMid}">
                            <input type="hidden" name="orderId" value="${safeOrderId}">
                            <input type="hidden" name="txnToken" value="${safeTxnToken}">
                            <noscript>
                                <button type="submit" class="btn">Continue to Payment</button>
                            </noscript>
                        </form>
                        
                        <div id="manual-redirect" style="display: none; margin-top: 20px;">
                           <p style="font-size: 14px; color: #E53935; margin-bottom: 10px;">If you are not redirected automatically, click below.</p>
                           <button type="button" class="btn" onclick="document.getElementById('paytmForm').submit()">Click here to continue</button>
                        </div>

                        <div class="secondary-text">Secured by Shramik Seva</div>
                    </div>

                    <script type="text/javascript">
                        setTimeout(function() {
                            try {
                                document.getElementById('paytmForm').submit();
                            } catch (e) {
                                console.error("Auto-submit failed:", e);
                                document.getElementById('manual-redirect').style.display = 'block';
                            }
                        }, 500);

                        setTimeout(function() {
                            document.getElementById('manual-redirect').style.display = 'block';
                        }, 4000);
                    </script>
                </body>
            </html>
        `);
    } catch (error) {
        console.error('Render Form Error:', error);
        res.status(500).send('<h1>Server Error</h1>');
    }
};

/**
 * Query & Verify Payment Status (Fallback Polling Endpoint)
 * @route GET /api/payments/paytm/status/:orderId
 */
exports.getPaymentStatus = async (req, res) => {
    try {
        const orderId = req.params.orderId;
        let payment = await Payment.findOne({ orderId: orderId });

        if (!payment) {
            return res.status(404).json({ success: false, message: 'Payment not found' });
        }

        const isOwner = payment.user && payment.user.toString() === req.user._id.toString();
        if (!isOwner && req.user.role !== 'admin') {
            return res.status(404).json({ success: false, message: 'Payment not found' });
        }

        // If the transaction is pending in our database, actively query Paytm status API
        if (payment.status === 'pending') {
            try {
                const resData = await queryPaytmStatus(payment.orderId);
                const body = resData.body;

                if (body && body.resultInfo && body.resultInfo.resultStatus === 'TXN_SUCCESS') {
                    if (parseFloat(body.txnAmount) === payment.amount) {
                        await fulfillPaymentSuccess({
                            orderId: payment.orderId,
                            txnId: body.txnId,
                            bankTxnId: body.bankTxnId,
                            paymentMethod: body.paymentMode,
                            gatewayResponse: body,
                            source: 'client_status_poll'
                        });
                        payment = await Payment.findOne({ orderId });
                    }
                } else if (body && body.resultInfo && (body.resultInfo.resultStatus === 'TXN_FAILURE' || body.resultInfo.resultStatus === 'RESP_FAILURE')) {
                    payment.status = 'failure';
                    payment.gatewayResponse = body;
                    await payment.save();
                }
            } catch (err) {
                console.error(`Proactive API status check failed for order ${orderId}:`, err.message);
            }
        }

        res.status(200).json({
            success: true,
            status: payment.status,
            txnId: payment.txnId,
            planId: payment.planId,
            amount: payment.amount
        });
    } catch (error) {
        console.error('Error fetching payment status:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

module.exports = {
    ...exports,
    fulfillPaymentSuccess
};
