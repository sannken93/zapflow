const axios = require('axios');

const WAHA_URL = process.env.WAHA_URL || 'http://localhost:3000';
const WAHA_KEY = process.env.WAHA_API_KEY || 'zapflow123';

// QR codes por sessão armazenados em memória
const qrCache = {};

function waha(sessionName) {
  return axios.create({
    baseURL: WAHA_URL,
    headers: { 'X-Api-Key': WAHA_KEY, 'Content-Type': 'application/json' },
    timeout: 20000,
  });
}

function storeQR(sessionName, qrString) {
  qrCache[sessionName] = qrString;
  console.log(`[waha] QR recebido para sessão ${sessionName}`);
}

function clearQR(sessionName) {
  delete qrCache[sessionName];
}

async function getSessionStatus(sessionName) {
  try {
    const { data } = await waha(sessionName).get(`/api/sessions/${sessionName}`);
    return data.status;
  } catch (e) {
    if (e.response?.status === 404) return 'NOT_FOUND';
    throw e;
  }
}

async function forceRestartSession(sessionName) {
  console.log(`[waha] Reiniciando sessão ${sessionName}...`);
  clearQR(sessionName);
  try { await waha(sessionName).post(`/api/sessions/${sessionName}/stop`); } catch { /* ignora */ }
  await new Promise(r => setTimeout(r, 1500));
  try { await waha(sessionName).delete(`/api/sessions/${sessionName}`); } catch { /* ignora */ }
  await new Promise(r => setTimeout(r, 1000));
  try { await waha(sessionName).post('/api/sessions', { name: sessionName }); } catch { /* ignora */ }
  await new Promise(r => setTimeout(r, 1500));
  console.log(`[waha] Sessão ${sessionName} recriada.`);
}

async function ensureStarted(sessionName) {
  const status = await getSessionStatus(sessionName);
  if (status === 'WORKING') return;
  if (status === 'NOT_FOUND' || status === 'STOPPED') {
    if (status === 'NOT_FOUND') {
      await waha(sessionName).post('/api/sessions', { name: sessionName });
      await new Promise(r => setTimeout(r, 1000));
    }
    await waha(sessionName).post(`/api/sessions/${sessionName}/start`).catch(() => {});
  }
  if (status === 'FAILED') {
    await forceRestartSession(sessionName);
  }
}

async function connectInstance(sessionName) {
  await ensureStarted(sessionName);
}

async function getInstanceStatus(sessionName) {
  const status = await getSessionStatus(sessionName);

  if (status === 'WORKING') {
    clearQR(sessionName);
    return { status: 'open', qr: null };
  }

  if (status === 'SCAN_QR_CODE') {
    if (qrCache[sessionName]) {
      try {
        const QRCode = require('qrcode');
        const qrImage = await QRCode.toDataURL(qrCache[sessionName], {
          width: 400,
          margin: 2,
          color: { dark: '#000000', light: '#ffffff' },
        });
        return { status: 'qr', qr: qrImage };
      } catch { /* cai no fallback */ }
    }
    try {
      const { data } = await waha(sessionName).get(`/api/screenshot?session=${sessionName}`, { responseType: 'arraybuffer' });
      const qr = 'data:image/png;base64,' + Buffer.from(data).toString('base64');
      return { status: 'qr', qr, isScreenshot: true };
    } catch {
      return { status: 'qr', qr: null };
    }
  }

  if (status === 'STARTING') return { status: 'connecting', qr: null };
  return { status: 'disconnected', qr: null };
}

async function restartInstance(sessionName) {
  await forceRestartSession(sessionName);
}

async function sendTextMessage({ sessionName, phone, text }) {
  const number = phone.replace(/\D/g, '');
  const { data: check } = await waha(sessionName).get(`/api/contacts/check-exists?phone=${number}&session=${sessionName}`);
  if (!check.numberExists) throw new Error(`Número ${phone} não encontrado no WhatsApp`);
  const chatId = check.chatId;
  console.log(`[waha] Enviando para ${chatId} (sessão ${sessionName})`);
  const { data } = await waha(sessionName).post('/api/sendText', { session: sessionName, chatId, text });
  console.log(`[waha] Resposta:`, JSON.stringify(data));
  return { success: true };
}

async function disconnectInstance(sessionName) {
  try { await waha(sessionName).post(`/api/sessions/${sessionName}/stop`); } catch { /* ignora */ }
}

module.exports = {
  connectInstance,
  getInstanceStatus,
  restartInstance,
  storeQR,
  sendTextMessage,
  disconnectInstance,
};
