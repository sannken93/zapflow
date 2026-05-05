const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const {
  connectInstance,
  getInstanceStatus,
  restartInstance,
  storeQR,
  disconnectInstance,
} = require('../services/whatsapp.service');

// Cada usuário usa seu próprio userId como nome de sessão no WAHA
function sessionName(userId) {
  return `user-${userId}`;
}

// POST /api/whatsapp/webhook — recebe eventos do WAHA (sem autenticação)
router.post('/webhook', async (req, res) => {
  try {
    const { event, payload, session } = req.body;
    console.log('[webhook] evento:', event, 'sessão:', session, JSON.stringify(payload)?.slice(0, 120));

    const qrString = payload?.qr || (event === 'qr' && payload?.qr);
    if (qrString && session) {
      storeQR(session, qrString);
    }
  } catch (e) {
    console.error('[webhook] erro:', e.message);
  }
  res.sendStatus(200);
});

// POST /api/whatsapp/connect
router.post('/connect', auth, async (req, res, next) => {
  try {
    connectInstance(sessionName(req.userId)).catch(console.error);
    res.json({ status: 'connecting' });
  } catch (err) {
    next(err);
  }
});

// POST /api/whatsapp/restart
router.post('/restart', auth, async (req, res, next) => {
  try {
    restartInstance(sessionName(req.userId)).catch(console.error);
    res.json({ status: 'restarting' });
  } catch (err) {
    next(err);
  }
});

// GET /api/whatsapp/status
router.get('/status', auth, async (req, res, next) => {
  try {
    const result = await getInstanceStatus(sessionName(req.userId));
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/whatsapp/send — uso interno pelo worker
router.post('/send', auth, async (req, res, next) => {
  try {
    const { phone, text } = req.body;
    const { sendTextMessage } = require('../services/whatsapp.service');
    await sendTextMessage({ sessionName: sessionName(req.userId), phone, text });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/whatsapp/disconnect
router.delete('/disconnect', auth, async (req, res, next) => {
  try {
    await disconnectInstance(sessionName(req.userId));
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
