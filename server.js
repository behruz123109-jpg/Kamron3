// Faqat LOKAL rivojlantirish uchun (Vercel bu faylni ishlatmaydi - u api/index.js dan foydalanadi).
require('dotenv').config();
const { app, bot } = require('./app');
const db = require('./db');

const PORT = process.env.PORT || 3000;

(async () => {
  await db.init();

  app.listen(PORT, () => {
    console.log(`✅ Gold Mebel server ishlamoqda: http://localhost:${PORT}`);
    console.log(`   Admin panel:  http://localhost:${PORT}/admin`);
    console.log(`   Mini App:     http://localhost:${PORT}/webapp`);
  });

  // Lokalda bot polling (getUpdates) rejimida ishlaydi - eng oson usul.
  // MUHIM: agar avval Vercel uchun webhook o'rnatilgan bo'lsa, polling ishlamaydi.
  // Kerak bo'lsa: npm run delete-webhook
  if (bot) {
    bot.launch();
    console.log('🤖 Telegram bot (polling rejimida) ishga tushdi.');
    process.once('SIGINT', () => bot.stop('SIGINT'));
    process.once('SIGTERM', () => bot.stop('SIGTERM'));
  }
})();
