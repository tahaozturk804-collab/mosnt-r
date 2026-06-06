const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function res(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}

async function hmac(key, msg) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(key),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig)));
}

// Gmail SMTP — Cloudflare Workers'ta fetch ile direkt SMTP olmaz.
// Bunun yerine Gmail'in REST API'sini (OAuth2 olmadan) kullanmak yerine
// Resend'i kullanıyoruz — ama mevcut Gmail hesabını Resend'e ekleyebilirsin.
// VEYA: aşağıdaki gibi doğrudan fetch ile çalışan bir SMTP proxy kullanılır.
// En basit ve kesin çözüm: Resend (ücretsiz, 100 mail/gün).
async function sendMail(env, to, code) {
  const html = `
    <div style="font-family:sans-serif;background:#0a0812;color:#e8e4ff;padding:48px 32px;border-radius:20px;max-width:480px;margin:auto">
      <div style="font-size:26px;font-weight:900;margin-bottom:24px">
        <span style="background:linear-gradient(135deg,#9333ea,#ff6a00);-webkit-background-clip:text;-webkit-text-fill-color:transparent">MONSTER</span>MC
      </div>
      <p style="color:#a09cc0;margin:0 0 20px">E-posta adresini doğrulamak için kodu gir:</p>
      <div style="background:#1a1728;border:1px solid rgba(147,51,234,0.4);border-radius:14px;padding:24px;text-align:center;font-size:42px;font-weight:900;letter-spacing:14px;color:#fff">
        ${code}
      </div>
      <p style="color:#6b688a;font-size:12px;margin-top:20px;line-height:1.6">
        10 dakika geçerlidir.<br>Bu maili sen istemediysen dikkate alma.
      </p>
    </div>`;

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${env.RESEND_API_KEY}`,
    },
    body: JSON.stringify({
      from: 'MonsterMC <onboarding@resend.dev>',
      to: [to],
      subject: 'MonsterMC — E-posta Doğrulama Kodu',
      html,
    }),
  });
  return r.status < 300;
}

export default {
  async fetch(request, env) {
    const url  = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });

    // ── OTP GÖNDER ────────────────────────────────────────────────────────────
    if (path === '/api/auth/send-code' && request.method === 'POST') {
      const { email } = await request.json().catch(() => ({}));
      if (!email) return res({ ok: false, error: 'E-posta gerekli.' }, 400);

      const code      = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = Date.now() + 10 * 60 * 1000;

      await env.OTP_KV.put(
        `otp:${email}`,
        JSON.stringify({ code, expiresAt, used: false }),
        { expirationTtl: 600 }
      );

      const sent = await sendMail(env, email, code);
      if (!sent) return res({ ok: false, error: 'Mail gönderilemedi.' }, 500);
      return res({ ok: true });
    }

    // ── OTP DOĞRULA ───────────────────────────────────────────────────────────
    if (path === '/api/auth/verify-code' && request.method === 'POST') {
      const { email, code } = await request.json().catch(() => ({}));

      let data;
      try {
        const raw = await env.OTP_KV.get(`otp:${email}`);
        if (!raw) return res({ ok: false, error: 'Kod bulunamadı veya süresi dolmuş.' }, 400);
        data = JSON.parse(raw);
      } catch {
        return res({ ok: false, error: 'Sunucu hatası.' }, 500);
      }

      if (data.used)                   return res({ ok: false, error: 'Kod zaten kullanıldı.' }, 400);
      if (Date.now() > data.expiresAt) return res({ ok: false, error: 'Kodun süresi dolmuş.' }, 400);
      if (data.code !== String(code))  return res({ ok: false, error: 'Kod hatalı.' }, 400);

      data.used = true;
      await env.OTP_KV.put(`otp:${email}`, JSON.stringify(data), { expirationTtl: 60 });
      return res({ ok: true });
    }

    // ── PAYTR CALLBACK ────────────────────────────────────────────────────────
    if (path === '/api/payment/paytr/callback' && request.method === 'POST') {
      const body   = await request.text();
      const params = new URLSearchParams(body);

      const merchantOid = params.get('merchant_oid') || '';
      const status      = params.get('status')       || '';
      const totalAmount = params.get('total_amount') || '0';
      const hash        = params.get('hash')         || '';

      const MERCHANT_KEY  = env.PAYTR_MERCHANT_KEY;
      const MERCHANT_SALT = env.PAYTR_MERCHANT_SALT;
      const expected = await hmac(MERCHANT_KEY + MERCHANT_SALT,
        merchantOid + MERCHANT_SALT + totalAmount + status);

      if (expected !== hash) return new Response('PAYTR_HASH_ERROR', { status: 400 });

      if (status === 'success') {
        const username = merchantOid.split('-')[0];
        const amount   = parseFloat(totalAmount) / 100;
        if (username && amount > 0) {
          const key = `paytr_credit:${username}`;
          let pending;
          try { pending = JSON.parse(await env.OTP_KV.get(key) || '{"total":0}'); }
          catch { pending = { total: 0 }; }
          pending.total = (pending.total || 0) + amount;
          pending.last  = Date.now();
          await env.OTP_KV.put(key, JSON.stringify(pending), { expirationTtl: 86400 });
        }
      }
      return new Response('OK', { status: 200 });
    }

    // ── PAYTR KREDİ SYNC ──────────────────────────────────────────────────────
    if (path === '/api/payment/paytr/sync' && request.method === 'POST') {
      const { username } = await request.json().catch(() => ({}));
      if (!username) return res({ ok: true, amount: 0 });
      const key = `paytr_credit:${username}`;
      let raw;
      try { raw = await env.OTP_KV.get(key); } catch { raw = null; }
      if (!raw) return res({ ok: true, amount: 0 });
      const data   = JSON.parse(raw);
      const amount = data.total || 0;
      if (amount > 0) {
        await env.OTP_KV.delete(key);
        return res({ ok: true, amount });
      }
      return res({ ok: true, amount: 0 });
    }

    return res({ ok: false, error: 'Not found.' }, 404);
  }}