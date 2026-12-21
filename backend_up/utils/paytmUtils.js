const https = require('https');
const PaytmChecksum = require('paytmchecksum');

/**
 * Get dynamic Paytm configuration from live process.env
 */
const getPaytmConfig = () => {
    return {
        mid: (process.env.PAYTM_MID || '').trim(),
        mkey: (process.env.PAYTM_MERCHANT_KEY || '').trim(),
        website: (process.env.PAYTM_WEBSITE || 'WEBSTAGING').trim()
    };
};

// Helper function to extract exact raw body string from Paytm JSON response
const extractRawBody = (jsonString) => {
    const match = jsonString.match(/"body"\s*:\s*\{/);
    if (!match) return null;

    const startIdx = match.index + match[0].indexOf('{');
    let braceCount = 1;
    let inString = false;
    let escaped = false;

    for (let i = startIdx + 1; i < jsonString.length; i++) {
        const char = jsonString[i];

        if (escaped) {
            escaped = false;
            continue;
        }

        if (char === '\\') {
            escaped = true;
            continue;
        }

        if (char === '"') {
            inString = !inString;
            continue;
        }

        if (!inString) {
            if (char === '{') {
                braceCount++;
            } else if (char === '}') {
                braceCount--;
                if (braceCount === 0) {
                    return jsonString.substring(startIdx, i + 1);
                }
            }
        }
    }
    return null;
};

// Helper function to query Paytm Status API
const queryPaytmStatus = async (orderId) => {
    const { mid, mkey, website } = getPaytmConfig();

    if (!mid || mid === 'YOUR_MID_HERE') {
        throw new Error('PAYTM_MID is not configured.');
    }
    if (!mkey || mkey === 'YOUR_KEY_HERE') {
        throw new Error('PAYTM_MERCHANT_KEY is not configured.');
    }

    const paytmParams = {
        body: {
            mid: mid,
            orderId: orderId.toString().trim()
        }
    };

    const bodyString = JSON.stringify(paytmParams.body);
    const checksum = await PaytmChecksum.generateSignature(bodyString, mkey);
    paytmParams.head = { signature: checksum };

    const post_data = JSON.stringify(paytmParams);
    const options = {
        hostname: website === 'WEBSTAGING' ? 'securestage.paytmpayments.com' : 'secure.paytmpayments.com',
        port: 443,
        path: `/v3/order/status?mid=${mid}`,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(post_data),
            'User-Agent': 'Node/22'
        }
    };

    return new Promise((resolve, reject) => {
        let response = "";
        let settled = false;
        const fail = (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        };

        const post_req = https.request({ ...options, timeout: 10000 }, (post_res) => {
            post_res.on('data', (chunk) => { response += chunk; });
            post_res.on('end', () => {
                if (settled) return;
                try {
                    const resData = JSON.parse(response);
                    
                    // Security Signature Check
                    if (!resData.head || !resData.head.signature) {
                        return fail(new Error("Missing Paytm security signature in response head"));
                    }

                    // Capture the exact, un-parsed raw chunk string for body straight out of the HTTP stream
                    const rawBodyString = extractRawBody(response);
                    if (!rawBodyString) {
                        return fail(new Error("Failed to extract raw body string from Paytm response"));
                    }

                    const isSignatureValid = PaytmChecksum.verifySignature(rawBodyString, mkey, resData.head.signature);
                    
                    if (!isSignatureValid) {
                        return fail(new Error("Paytm response signature verification failed. Possible payload tampering."));
                    }

                    settled = true;
                    resolve(resData);
                } catch (parseError) {
                    fail(new Error(`Failed to parse Paytm status response: ${parseError.message}`));
                }
            });
        });

        post_req.setTimeout(10000, () => {
            post_req.destroy(new Error('Paytm status request timed out'));
        });

        post_req.on('error', (e) => {
            fail(e);
        });

        post_req.write(post_data);
        post_req.end();
    });
};

/**
 * Apply for Paytm Refund via S2S API
 */
const applyPaytmRefund = async ({ orderId, txnId, refId, refundAmount }) => {
    const { mid, mkey, website } = getPaytmConfig();

    if (!mid || mid === 'YOUR_MID_HERE' || !mkey || mkey === 'YOUR_KEY_HERE') {
        throw new Error('Paytm credentials not configured for refund.');
    }

    const paytmParams = {
        body: {
            mid,
            txnType: 'REFUND',
            orderId: orderId.toString().trim(),
            txnId: txnId.toString().trim(),
            refId: refId.toString().trim(),
            refundAmount: parseFloat(refundAmount).toFixed(2),
        }
    };

    const bodyString = JSON.stringify(paytmParams.body);
    const checksum = await PaytmChecksum.generateSignature(bodyString, mkey);
    paytmParams.head = { signature: checksum };

    const post_data = JSON.stringify(paytmParams);
    const options = {
        hostname: website === 'WEBSTAGING' ? 'securestage.paytmpayments.com' : 'secure.paytmpayments.com',
        port: 443,
        path: '/refund/apply',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(post_data),
            'User-Agent': 'Node/22'
        }
    };

    return new Promise((resolve, reject) => {
        let response = '';
        let settled = false;
        const fail = (err) => {
            if (!settled) {
                settled = true;
                reject(err);
            }
        };

        const post_req = https.request({ ...options, timeout: 10000 }, (post_res) => {
            post_res.on('data', (chunk) => { response += chunk; });
            post_res.on('end', () => {
                if (settled) return;
                try {
                    const resData = JSON.parse(response);
                    settled = true;
                    resolve(resData);
                } catch (err) {
                    fail(new Error(`Paytm refund parse error: ${err.message}`));
                }
            });
        });

        post_req.setTimeout(10000, () => {
            post_req.destroy(new Error('Paytm refund request timed out'));
        });

        post_req.on('error', (e) => fail(e));
        post_req.write(post_data);
        post_req.end();
    });
};

module.exports = { getPaytmConfig, extractRawBody, queryPaytmStatus, applyPaytmRefund };
