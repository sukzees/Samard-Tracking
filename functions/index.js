const crypto = require('node:crypto');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const geminiKey = defineSecret('GEMINI_API_KEY');
const botToken = defineSecret('TELEGRAM_BOT_TOKEN');
const region = 'asia-southeast1';
const allowedModels = new Set(['gemini-3.8-flash', 'gemini-3.5-flash-lite']);

function validEntry(value) {
  if (!value || !['income', 'expense'].includes(value.type)) return null;
  const amount = Number(value.amount);
  const name = String(value.name || '').trim().slice(0, 120);
  const date = String(value.date || '').trim();
  if (!name || !Number.isFinite(amount) || amount <= 0 || amount > 1e12) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return null;
  const currency = ['LAK', 'THB', 'USD'].includes(value.currency) ? value.currency : 'LAK';
  const paymentMethod = ['cash', 'bankTransfer'].includes(value.paymentMethod) ? value.paymentMethod : 'cash';
  return {
    type: value.type, name, amount, date, currency, paymentMethod,
    category: String(value.category || '').trim().slice(0, 80),
    notes: String(value.notes || '').trim().slice(0, 500),
  };
}

async function parseMessage(message, model) {
  const currentDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const prompt = `You assist a Lao/English finance tracker. Today is ${currentDate} in Asia/Bangkok. Read the user's message and return ONLY JSON with keys reply and entry. If it clearly asks to record one income or expense, entry must have type (income/expense), name, positive numeric amount, currency (LAK/THB/USD), date (YYYY-MM-DD), category, paymentMethod (cash/bankTransfer), notes. If any essential detail is missing, entry is null and reply asks a short clarifying question in the user's language. Never invent an amount or whether it is income/expense. For other questions, entry is null and reply answers briefly. User message: ${message}`;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey.value() },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('') || '';
  const parsed = JSON.parse(text);
  return { reply: String(parsed.reply || '').slice(0, 1000), entry: validEntry(parsed.entry) };
}

async function canUseGroup(uid, groupId) {
  if (groupId === uid) return true;
  const snap = await db.doc(`groups/${groupId}`).get();
  return snap.exists && (snap.data().members || []).includes(uid);
}

exports.assistantChat = onCall({ region, secrets: [geminiKey], maxInstances: 10 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const message = String(request.data?.message || '').trim();
  if (!message || message.length > 2000) throw new HttpsError('invalid-argument', 'Message must be 1–2000 characters.');
  const model = allowedModels.has(request.data?.model) ? request.data.model : 'gemini-3.5-flash-lite';
  try { return await parseMessage(message, model); }
  catch (error) { console.error(error); throw new HttpsError('unavailable', 'AI is temporarily unavailable.'); }
});

exports.createTelegramLink = onCall({ region, secrets: [botToken], maxInstances: 10 }, async request => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const uid = request.auth.uid;
  const groupId = String(request.data?.groupId || uid);
  if (!(await canUseGroup(uid, groupId))) throw new HttpsError('permission-denied', 'Invalid workspace.');
  const code = crypto.randomBytes(24).toString('base64url');
  const token = botToken.value();
  const botResponse = await fetch(`https://api.telegram.org/bot${token}/getMe`);
  const bot = await botResponse.json();
  if (!bot.ok || !bot.result?.username) throw new HttpsError('unavailable', 'Telegram bot is unavailable.');
  await db.doc(`telegramLinkCodes/${code}`).set({ uid, groupId, expiresAt: Date.now() + 10 * 60 * 1000 });
  return { url: `https://t.me/${bot.result.username}?start=${code}`, expiresInSeconds: 600 };
});

exports.telegramWebhook = onRequest({ region, secrets: [botToken, geminiKey], maxInstances: 10 }, async (req, res) => {
  const token = botToken.value();
  const expected = crypto.createHash('sha256').update(token).digest('hex');
  const received = String(req.get('X-Telegram-Bot-Api-Secret-Token') || '');
  if (received.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected))) {
    res.status(403).send('Forbidden'); return;
  }
  await processTelegramUpdate(req.body, token);
  res.status(200).send('OK');
});

async function processTelegramUpdate(update, token) {
  const message = update?.message;
  if (!message || message.chat?.type !== 'private' || !message.text) return;
  const chatId = String(message.chat.id);
  const reply = async text => {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  };
  try {
    if (message.text.startsWith('/start ')) {
      const code = message.text.slice(7).trim();
      const codeRef = db.doc(`telegramLinkCodes/${code}`);
      const codeSnap = await codeRef.get();
      if (!codeSnap.exists || codeSnap.data().expiresAt < Date.now()) { await reply('This link has expired. Create a new link in Samard Tracking Settings.'); return; }
      const { uid, groupId } = codeSnap.data();
      await db.runTransaction(async tx => {
        const fresh = await tx.get(codeRef);
        if (!fresh.exists) throw new Error('Link already used');
        tx.delete(codeRef);
        tx.set(db.doc(`telegramAccounts/${chatId}`), { uid, groupId, linkedAt: admin.firestore.FieldValue.serverTimestamp() });
      });
      await reply('Connected to Samard Tracking. Send an income or expense in Lao or English to record it.');
      return;
    }
    const account = await db.doc(`telegramAccounts/${chatId}`).get();
    if (!account.exists) { await reply('Connect your Telegram account in Samard Tracking Settings first.'); return; }
    const { uid, groupId } = account.data();
    if (!(await canUseGroup(uid, groupId))) { await reply('Workspace access changed. Reconnect in Settings.'); return; }
    const result = await parseMessage(message.text.slice(0, 2000), 'gemini-3.5-flash-lite');
    if (!result.entry) { await reply(result.reply || 'Please include type, amount and description.'); return; }
    const entry = result.entry;
    const collection = entry.type === 'income' ? 'incomes' : 'expenses';
    const docId = `tg_${chatId}_${message.message_id}`;
    await db.doc(`${collection}/${docId}`).create({
      ...entry, userId: uid, groupId, createdBy: 'Telegram assistant', source: 'telegram',
      createdAt: admin.firestore.FieldValue.serverTimestamp(), updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      attachmentUrl: null,
    });
    await db.collection('activities').add({
      groupId, userId: uid, userName: 'Telegram assistant', action: 'create',
      entityType: entry.type, entityId: docId, entityName: entry.name,
      oldValue: null, newValue: entry, timestamp: admin.firestore.FieldValue.serverTimestamp(),
    });
    await reply(`Saved ${entry.type}: ${entry.name} — ${entry.amount} ${entry.currency} (${entry.date}).`);
  } catch (error) {
    if (error.code === 6) return;
    console.error('Telegram webhook failed', error);
    await reply('Unable to save this entry. Please try again.').catch(console.error);
  }
}
