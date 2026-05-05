import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';

const STATUS_LABEL = {
  disconnected: { text: 'Desconectado',    color: '#ef4444' },
  connecting:   { text: 'Conectando...',   color: '#f59e0b' },
  restarting:   { text: 'Reiniciando...', color: '#f59e0b' },
  qr:           { text: 'Aguardando scan', color: '#f59e0b' },
  open:         { text: 'Conectado',       color: '#22c55e' },
  close:        { text: 'Desconectado',    color: '#ef4444' },
};

export default function WhatsApp() {
  const [status, setStatus]       = useState('disconnected');
  const [qr, setQr]               = useState(null);
  const [qrIsScreenshot, setQrIsScreenshot] = useState(false);
  const [loading, setLoading]     = useState(false);
  const connectingSecondsRef      = useRef(0);
  const [connectingTooLong, setConnectingTooLong] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const { data } = await api.get('/whatsapp/status');
      setStatus(data.status);
      setQr(data.qr || null);
      setQrIsScreenshot(!!data.isScreenshot);
    } catch { /* silencioso */ }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (status === 'connecting' || status === 'restarting' || status === 'qr') {
      connectingSecondsRef.current = 0;
      setConnectingTooLong(false);
      const t = setInterval(() => {
        connectingSecondsRef.current += 2;
        if (connectingSecondsRef.current >= 20 && status === 'connecting') {
          setConnectingTooLong(true);
        }
        fetchStatus();
      }, 2000);
      return () => clearInterval(t);
    } else {
      setConnectingTooLong(false);
    }
  }, [status, fetchStatus]);

  async function handleConnect() {
    setLoading(true);
    setQr(null);
    setConnectingTooLong(false);
    try {
      await api.post('/whatsapp/connect');
      setStatus('connecting');
    } catch (e) {
      alert('Erro ao conectar: ' + (e.response?.data?.error || e.message));
    } finally {
      setLoading(false);
    }
  }

  async function handleRestart() {
    setQr(null);
    setConnectingTooLong(false);
    try {
      await api.post('/whatsapp/restart');
      setStatus('restarting');
    } catch (e) {
      alert('Erro ao reiniciar: ' + (e.response?.data?.error || e.message));
    }
  }

  async function handleDisconnect() {
    if (!confirm('Desconectar o WhatsApp desta conta?')) return;
    await api.delete('/whatsapp/disconnect').catch(() => {});
    setStatus('disconnected');
    setQr(null);
  }

  const statusInfo = STATUS_LABEL[status] || STATUS_LABEL.disconnected;
  const isConnecting = status === 'connecting' || status === 'restarting';

  return (
    <div style={{ maxWidth: 520, margin: '40px auto', padding: '0 16px' }}>
      <h2 style={{ marginBottom: 8, fontSize: 22, fontWeight: 700 }}>Conexão WhatsApp</h2>
      <p style={{ color: '#64748b', fontSize: 14, marginBottom: 28 }}>
        Conecte seu número para começar a enviar campanhas.
      </p>

      {/* Status */}
      <div style={{
        display: 'inline-flex', alignItems: 'center', gap: 8,
        padding: '6px 14px', borderRadius: 999,
        background: statusInfo.color + '1a',
        color: statusInfo.color,
        fontWeight: 600, fontSize: 14, marginBottom: 24,
      }}>
        <span style={{
          width: 8, height: 8, borderRadius: '50%',
          background: statusInfo.color, display: 'inline-block',
          animation: isConnecting || status === 'qr' ? 'pulse 1.2s infinite' : 'none',
        }} />
        {statusInfo.text}
      </div>

      {/* Aviso de demora */}
      {connectingTooLong && (
        <div style={{
          padding: '12px 16px', background: '#fffbeb', border: '1px solid #fde68a',
          borderRadius: 10, marginBottom: 16, fontSize: 13, color: '#92400e',
        }}>
          ⚠️ Demorando mais que o esperado. Tente reiniciar a sessão.
          <br />
          <button
            onClick={handleRestart}
            style={{
              marginTop: 10, padding: '7px 14px', background: '#f59e0b', color: '#fff',
              border: 'none', borderRadius: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13,
            }}
          >
            🔄 Reiniciar
          </button>
        </div>
      )}

      {/* QR Code */}
      {qr && status === 'qr' && (
        <div style={{ textAlign: 'center', marginBottom: 28, padding: '24px 0' }}>
          <img
            src={qr}
            alt="QR Code WhatsApp"
            style={{ width: '100%', maxWidth: qrIsScreenshot ? 800 : 300, height: 'auto', borderRadius: 12 }}
          />
          <p style={{ color: '#374151', fontSize: 14, fontWeight: 600, marginTop: 16 }}>
            Escaneie com seu WhatsApp
          </p>
          <p style={{ color: '#64748b', fontSize: 13, marginTop: 4 }}>
            Abra o WhatsApp → Dispositivos conectados → Conectar dispositivo
          </p>
        </div>
      )}

      {/* Conectado */}
      {status === 'open' && (
        <div style={{
          padding: 16, background: '#f0fdf4', borderRadius: 10,
          color: '#166534', fontSize: 14, marginBottom: 24, border: '1px solid #bbf7d0',
        }}>
          ✅ WhatsApp conectado e pronto para envio de campanhas.
        </div>
      )}

      {/* Botões */}
      <div style={{ display: 'flex', gap: 12 }}>
        {status !== 'open' && !isConnecting && status !== 'qr' && (
          <button
            onClick={handleConnect}
            disabled={loading}
            style={{
              padding: '10px 24px', background: '#6366f1', color: '#fff',
              border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 15,
              opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? 'Iniciando...' : '📱 Conectar WhatsApp'}
          </button>
        )}

        {isConnecting && (
          <button disabled style={{
            padding: '10px 24px', background: '#6366f1', color: '#fff',
            border: 'none', borderRadius: 8, fontWeight: 600, fontSize: 15, opacity: 0.6, cursor: 'not-allowed',
          }}>
            Conectando...
          </button>
        )}

        {(status === 'open' || status === 'qr' || isConnecting) && (
          <button
            onClick={handleDisconnect}
            style={{
              padding: '10px 20px', background: '#fff', color: '#ef4444',
              border: '1.5px solid #ef4444', borderRadius: 8, cursor: 'pointer', fontWeight: 600,
            }}
          >
            Desconectar
          </button>
        )}
      </div>

      <style>{`
        @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
      `}</style>
    </div>
  );
}
