// Express ilovasining o'zi - bu fayl ham lokal serverda (server.js), ham
// Vercel serverless funksiyasida (api/index.js) baravar ishlatiladi.
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');
const { createBot, notifyAdminsNewOrder, notifyCustomerStatusChange } = require('./bot/bot');

const app = express();
app.use(cors());
app.use(express.json());

// Har bir so'rovdan oldin baza sxemasi tayyor ekanligiga ishonch hosil qilamiz
// (initPromise keshlangani uchun bu faqat "sovuq start"da haqiqiy ishlaydi)
app.use(async (req, res, next) => {
  try { await db.init(); next(); } catch (err) { res.status(500).json({ error: 'Baza xatosi: ' + err.message }); }
});

// ---- Statik frontendlar (lokal rejimda; Vercel'da bularni static hosting o'zi beradi) ----
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use('/webapp', express.static(path.join(__dirname, 'webapp')));
app.get('/', (req, res) => res.redirect('/admin'));

// ---- API route'lar ----
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/team', require('./routes/team'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/shop', require('./routes/shop'));

// ---- Telegram bot ----
const bot = createBot();
app.set('bot', bot);

if (bot) {
  const webhookPath = '/api/telegram-webhook';
  // Webhook uchun endpoint - Telegram shu manzilga POST qiladi (Vercel'da BOT_MODE=webhook)
  app.use(bot.webhookCallback(webhookPath));
}

// Mini App orqali berilgan buyurtma -> admin guruhga xabar
app.on('new_order', ({ order }) => { if (bot) notifyAdminsNewOrder(bot, order.id); });
// Admin panelda status o'zgarganda -> mijozga Telegram orqali xabar
app.on('order_status_changed', ({ order, customer }) => { if (bot) notifyCustomerStatusChange(bot, customer, order); });

module.exports = { app, bot };
