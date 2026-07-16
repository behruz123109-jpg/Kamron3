// Ishlatish: npm run set-webhook
// Bu skript Telegramga "endi botga tegishli barcha xabarlarni shu HTTPS manzilga yubor" deb aytadi.
// Faqat Vercel'ga (yoki boshqa HTTPS manzilga) joylashtirgandan KEYIN bir marta ishlatiladi.
require('dotenv').config();

const BOT_TOKEN = process.env.BOT_TOKEN;
const APP_URL = process.env.APP_URL;

if (!BOT_TOKEN) { console.error('❌ .env faylida BOT_TOKEN yo\'q.'); process.exit(1); }
if (!APP_URL || !APP_URL.startsWith('https://')) {
  console.error('❌ .env faylida APP_URL https:// bilan boshlanishi kerak (Vercel manzilingiz). Masalan: https://gold-mebel.vercel.app');
  process.exit(1);
}

const webhookUrl = `${APP_URL.replace(/\/$/, '')}/api/telegram-webhook`;

fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ url: webhookUrl }),
})
  .then(r => r.json())
  .then(data => {
    if (data.ok) {
      console.log('✅ Webhook muvaffaqiyatli o\'rnatildi:', webhookUrl);
    } else {
      console.error('❌ Xatolik:', data);
    }
  })
  .catch(err => console.error('❌ Tarmoq xatosi:', err.message));
