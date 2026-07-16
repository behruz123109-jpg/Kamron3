// Ishlatish: npm run delete-webhook
// Lokal kompyuteringizda botni "polling" rejimida (npm start) ishlatishdan oldin,
// avval Telegram webhook'ni o'chirib qo'yish kerak (aks holda ikkalasi bir vaqtda ishlamaydi).
require('dotenv').config();

const BOT_TOKEN = process.env.BOT_TOKEN;
if (!BOT_TOKEN) { console.error('❌ .env faylida BOT_TOKEN yo\'q.'); process.exit(1); }

fetch(`https://api.telegram.org/bot${BOT_TOKEN}/deleteWebhook`, { method: 'POST' })
  .then(r => r.json())
  .then(data => {
    if (data.ok) console.log('✅ Webhook o\'chirildi. Endi lokalda "npm start" bilan polling rejimida ishlatishingiz mumkin.');
    else console.error('❌ Xatolik:', data);
  })
  .catch(err => console.error('❌ Tarmoq xatosi:', err.message));
