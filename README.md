# 🪑 Gold Mebel — Vercel uchun onlayn do'kon

Admin panel + Telegram bot + Telegram Mini App — barchasi **Vercel serverless** arxitekturasiga moslashtirilgan:

| Qism | Texnologiya |
|---|---|
| Server | Express, Vercel serverless funksiya (`api/index.js`) sifatida |
| Baza | [Turso](https://turso.tech) (libSQL — SQLite bilan bir xil sintaksis, bulutda) |
| Rasm yuklash | [Vercel Blob](https://vercel.com/docs/storage/vercel-blob) |
| Bot | Telegraf, **webhook** rejimida (polling emas) |
| Bot suhbat holati | Bazada saqlanadi (`bot_sessions` jadvali) — chunki serverless funksiya xotirani saqlab qolmaydi |

## 🗂 Tuzilma

```
gold-mebel/
├── api/index.js       # Vercel serverless kirish nuqtasi (barcha /api/* shu yerga)
├── app.js               # Express ilovaning o'zi (server.js va api/index.js baravar ishlatadi)
├── server.js             # Faqat LOKAL test uchun (polling rejimi, npm start)
├── db.js                  # Turso/libSQL ulanishi va sxema
├── lib/shopService.js      # Bot va Mini App baravar ishlatadigan umumiy savdo logikasi
├── bot/bot.js                # Telegram bot
├── routes/                    # API endpointlar
├── admin/                      # Admin panel (statik HTML/CSS/JS)
├── webapp/                      # Telegram Mini App (statik HTML/CSS/JS)
├── scripts/set-webhook.js        # Webhook o'rnatish skripti
├── scripts/delete-webhook.js      # Webhook o'chirish (lokal polling uchun)
└── vercel.json                     # Vercel marshrutlash sozlamasi
```

## 🚀 O'rnatish — qadamma-qadam

### 1-qadam: Turso baza yaratish (bepul)

1. [turso.tech](https://turso.tech) da ro'yxatdan o'ting yoki CLI o'rnating:
   ```bash
   curl -sSfL https://get.tur.so/install.sh | bash
   turso auth login
   ```
2. Baza yarating:
   ```bash
   turso db create gold-mebel
   turso db show gold-mebel --url        # TURSO_DATABASE_URL shu
   turso db tokens create gold-mebel      # TURSO_AUTH_TOKEN shu
   ```
   (Yoki CLI o'rniga [turso.tech](https://turso.tech) veb-saytida "Create Database" tugmasi orqali ham yaratsa bo'ladi.)

### 2-qadam: Telegram bot yaratish

1. [@BotFather](https://t.me/BotFather) ga `/newbot` yuboring, tokenni saqlab qo'ying (`BOT_TOKEN`)
2. Ixtiyoriy: admin xabarlari uchun Telegram guruh yarating, botni qo'shing, guruh ID sini oling (`ADMIN_CHAT_ID`) — [@getidsbot](https://t.me/getidsbot) yordam beradi

### 3-qadam: Loyihani GitHub'ga yuklash va Vercel'ga ulash

```bash
git init
git add .
git commit -m "Gold Mebel"
git remote add origin <sizning-repo-manzilingiz>
git push -u origin main
```

So'ng [vercel.com](https://vercel.com) → **New Project** → GitHub repongizni tanlang → **Deploy**.

### 4-qadam: Environment Variables (Vercel loyihasi sozlamalarida)

Vercel dashboard → loyihangiz → **Settings → Environment Variables** bo'limiga qo'shing:

| Nomi | Qiymati |
|---|---|
| `JWT_SECRET` | uzun tasodifiy matn |
| `SUPER_ADMIN_USERNAME` | masalan `admin` |
| `SUPER_ADMIN_PASSWORD` | kuchli parol |
| `BOT_TOKEN` | @BotFather dan olingan token |
| `ADMIN_CHAT_ID` | admin guruh ID (ixtiyoriy) |
| `APP_URL` | `https://loyihangiz.vercel.app` (Vercel bergan domen) |
| `TURSO_DATABASE_URL` | 1-qadamdagi qiymat |
| `TURSO_AUTH_TOKEN` | 1-qadamdagi qiymat |

Qo'shgandan so'ng **Redeploy** qiling (o'zgarishlar darhol kuchga kirmaydi).

### 5-qadam: Vercel Blob ulash (rasm yuklash uchun)

Vercel dashboard → loyihangiz → **Storage** → **Create Database** → **Blob** ni tanlang → loyihaga ulang.
Ulangandan so'ng `BLOB_READ_WRITE_TOKEN` o'zgaruvchisi **avtomatik** qo'shiladi — qo'lda kiritish shart emas.

> Agar Blob ulanmagan bo'lsa, mahsulot qo'shishda fayl yuklash o'rniga "Rasm URL" maydonidan (tashqi rasm havolasi) foydalanishingiz mumkin — bu ham ishlaydi.

### 6-qadam: Telegram webhookni o'rnatish

Bu — botni Vercel manzilingizga "ulaydigan" yagona qadam. O'z kompyuteringizda:

```bash
npm install
cp .env.example .env
```
`.env` faylida `BOT_TOKEN` va `APP_URL` (Vercel domeningiz, `https://...`) ni to'ldiring, so'ng:

```bash
npm run set-webhook
```

Muvaffaqiyatli bo'lsa: `✅ Webhook muvaffaqiyatli o'rnatildi`. Botga Telegramda `/start` yozib tekshiring.

## 💻 Lokal rivojlantirish (development)

Lokalda ishlaganda bot **polling** rejimida ishlaydi (webhook shart emas), baza esa `./gold-mebel.db` faylida saqlanadi (Turso shart emas):

```bash
npm install
cp .env.example .env      # BOT_TOKEN ni to'ldiring, TURSO_* ni bo'sh qoldiring
npm run delete-webhook     # agar avval Vercel uchun webhook o'rnatilgan bo'lsa
npm start
```

- Admin panel: `http://localhost:3000/admin`
- Mini App: `http://localhost:3000/webapp` (Telegram Mini App HTTPS talab qiladi — botdagi tugma orqali emas, to'g'ridan-to'g'ri brauzerda ochib ko'rasiz; TG foydalanuvchisi bo'lmagani uchun "demo" mijoz sifatida ishlaydi)

## 👥 Rollar

| Rol | Huquqlari |
|---|---|
| **Bosh admin** (super_admin) | Hammasi, jumladan Jamoa (admin/ishchi qo'shish) |
| **Admin** | Mahsulot, kategoriya, buyurtmalar (hammasi), ishchiga biriktirish |
| **Ishchi** | Faqat o'ziga biriktirilgan buyurtmalarni ko'rish/holatini yangilash |

Yangi a'zo qo'shish: Admin panel → **Jamoa** → **+ A'zo qo'shish** (faqat bosh admin ko'radi).

## 🔄 Ishlash mantig'i

1. Mijoz botga `/start` yozadi yoki Mini App'ni ochadi → avtomatik ro'yxatdan o'tadi
2. Katalogni ko'radi, 👍/👎 bosadi, savatchaga qo'shadi (bot va Mini App bitta savatchani ishlatadi)
3. Buyurtma beradi → admin guruhga avtomatik xabar boradi
4. Admin panelda operator buyurtmani ishchiga biriktiradi, holatini yangilaydi
5. Har bir holat o'zgarishida mijozga Telegram orqali avtomatik xabar boradi

## ❗ Muammolarni hal qilish

- **Bot javob bermayapti (Vercel'da)** → `npm run set-webhook` ishlatilganini va `APP_URL` to'g'ri ekanini tekshiring. Vercel dashboard → loyihangiz → **Logs** bo'limidan xatolikni ko'rishingiz mumkin.
- **"Serverless Function crashed"** → odatda `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` noto'g'ri yoki kiritilmagan. Environment Variables to'g'riligini tekshirib, qayta **Redeploy** qiling.
- **Rasm yuklanmayapti** → Blob ulanganini tekshiring (5-qadam) yoki "Rasm URL" maydonidan foydalaning.
- **Mini App ochilmayapti** → `APP_URL` aynan Vercel HTTPS domeningiz bo'lishi kerak (localhost emas).
- **Lokalda bot ishlamayapti** → avval `npm run delete-webhook` ishlating (webhook bilan polling bir vaqtda ishlay olmaydi).
