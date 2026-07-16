const { Telegraf, Markup } = require('telegraf');
const db = require('../db');
const shop = require('../lib/shopService');
require('dotenv').config();

const APP_URL = process.env.APP_URL || 'http://localhost:3000';
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID;

function money(n) { return Number(n).toLocaleString('uz-UZ') + " so'm"; }

function mainMenuKeyboard() {
  return Markup.keyboard([
    ['🛍 Katalog', '🛒 Savatcham'],
    ['📦 Buyurtmalarim', '🏬 Do\'kon (Mini App)'],
    ['ℹ️ Biz haqimizda'],
  ]).resize();
}

async function categoriesInlineKeyboard() {
  const cats = await db.all('SELECT * FROM categories ORDER BY sort_order');
  const rows = cats.map(c => [Markup.button.callback(`${c.icon} ${c.name}`, `cat:${c.id}`)]);
  return Markup.inlineKeyboard(rows);
}

function productCardKeyboard(product, likes, dislikes) {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`👍 ${likes}`, `like:${product.id}`), Markup.button.callback(`👎 ${dislikes}`, `dislike:${product.id}`)],
    [Markup.button.callback('🛒 Savatchaga qo\'shish', `addcart:${product.id}`)],
    [Markup.button.callback('⬅️ Kategoriyalarga qaytish', 'back_categories')],
  ]);
}

function productCaption(p) {
  let text = `<b>${p.name}</b>\n\n`;
  if (p.description) text += `${p.description}\n\n`;
  text += `💰 <b>${money(p.price)}</b>`;
  if (p.old_price && p.old_price > p.price) text += `  <s>${money(p.old_price)}</s>`;
  text += `\n📦 Omborda: ${p.stock > 0 ? p.stock + ' dona' : 'tugagan'}`;
  return text;
}

function createBot() {
  if (!process.env.BOT_TOKEN) {
    console.warn('⚠️  BOT_TOKEN .env faylida topilmadi. Bot ishga tushmaydi.');
    return null;
  }
  const bot = new Telegraf(process.env.BOT_TOKEN);

  bot.start(async (ctx) => {
    await shop.getOrCreateCustomer(ctx.from);
    ctx.reply(
      `Assalomu alaykum, ${ctx.from.first_name || 'mehmon'}! 👋\n\n<b>Gold Mebel</b> rasmiy botiga xush kelibsiz.\n` +
      `Bu yerda siz eng sifatli mebellarni ko'rib, buyurtma berishingiz mumkin.`,
      { parse_mode: 'HTML', ...mainMenuKeyboard() }
    );
  });

  bot.hears('🛍 Katalog', async (ctx) => ctx.reply('Kategoriyani tanlang 👇', await categoriesInlineKeyboard()));

  bot.hears('🏬 Do\'kon (Mini App)', (ctx) => {
    ctx.reply(
      'Mini App orqali qulayroq xarid qiling — barcha mahsulotlar, savatcha va buyurtma bir joyda! 🛍',
      Markup.inlineKeyboard([Markup.button.webApp('🏬 Do\'konni ochish', `${APP_URL}/webapp/?tg=1`)])
    );
  });

  bot.hears('ℹ️ Biz haqimizda', (ctx) => {
    ctx.reply(
      `<b>Gold Mebel</b> — ustalar tomonidan qo'lda tayyorlangan sifatli mebellar do'koni.\n\n` +
      `📍 Manzil: Toshkent sh.\n📞 Aloqa: +998 90 000 00 00\n🕐 Ish vaqti: 9:00 - 20:00`,
      { parse_mode: 'HTML' }
    );
  });

  bot.hears('📦 Buyurtmalarim', async (ctx) => {
    const orders = (await shop.getCustomerOrders(ctx.from.id)).slice(0, 10);
    if (orders.length === 0) return ctx.reply('Sizda hali buyurtmalar yo\'q.');
    const statusEmoji = { yangi: '🆕', tasdiqlandi: '✅', yetkazilmoqda: '🚚', yakunlandi: '🎉', bekor_qilindi: '❌' };
    let text = '<b>Sizning buyurtmalaringiz:</b>\n\n';
    orders.forEach(o => { text += `${statusEmoji[o.status] || ''} Buyurtma #${o.id} — ${money(o.total)} — <i>${o.status.replace('_', ' ')}</i>\n`; });
    ctx.reply(text, { parse_mode: 'HTML' });
  });

  bot.hears('🛒 Savatcham', (ctx) => showCart(ctx));

  bot.action(/^cat:(\d+)$/, async (ctx) => {
    const catId = ctx.match[1];
    const products = await db.all('SELECT * FROM products WHERE category_id=? AND is_active=1', [catId]);
    await ctx.answerCbQuery();
    if (products.length === 0) return ctx.reply('Bu kategoriyada hozircha mahsulot yo\'q.');
    const rows = products.map(p => [Markup.button.callback(`${p.name} — ${money(p.price)}`, `prod:${p.id}`)]);
    rows.push([Markup.button.callback('⬅️ Orqaga', 'back_categories')]);
    ctx.reply('Mahsulotni tanlang 👇', Markup.inlineKeyboard(rows));
  });

  bot.action('back_categories', async (ctx) => {
    await ctx.answerCbQuery();
    ctx.reply('Kategoriyani tanlang 👇', await categoriesInlineKeyboard());
  });

  bot.action(/^prod:(\d+)$/, async (ctx) => {
    const id = ctx.match[1];
    const p = await db.get('SELECT * FROM products WHERE id=?', [id]);
    await ctx.answerCbQuery();
    if (!p) return ctx.reply('Mahsulot topilmadi.');
    db.run('UPDATE products SET views = views + 1 WHERE id=?', [id]).catch(() => {});
    const likes = Number((await db.get('SELECT COUNT(*) c FROM reactions WHERE product_id=? AND value=1', [id])).c);
    const dislikes = Number((await db.get('SELECT COUNT(*) c FROM reactions WHERE product_id=? AND value=-1', [id])).c);
    const caption = productCaption(p);
    const kb = productCardKeyboard(p, likes, dislikes);
    if (p.image) {
      await ctx.replyWithPhoto(p.image, { caption, parse_mode: 'HTML', ...kb }).catch(() => ctx.reply(caption, { parse_mode: 'HTML', ...kb }));
    } else {
      ctx.reply(caption, { parse_mode: 'HTML', ...kb });
    }
  });

  bot.action(/^like:(\d+)$/, (ctx) => handleReaction(ctx, 1));
  bot.action(/^dislike:(\d+)$/, (ctx) => handleReaction(ctx, -1));

  async function handleReaction(ctx, value) {
    const productId = ctx.match[1];
    const { likes, dislikes } = await shop.toggleReaction(ctx.from.id, productId, value);
    const p = await db.get('SELECT * FROM products WHERE id=?', [productId]);
    await ctx.answerCbQuery(value === 1 ? '👍 Layk qo\'shildi' : '👎 Fikr qabul qilindi');
    try { await ctx.editMessageReplyMarkup(productCardKeyboard(p, likes, dislikes).reply_markup); } catch (e) {}
  }

  bot.action(/^addcart:(\d+)$/, async (ctx) => {
    await shop.addToCart(ctx.from.id, ctx.match[1], 1);
    await ctx.answerCbQuery('🛒 Savatchaga qo\'shildi!');
  });

  async function showCart(ctx) {
    const customer = await shop.getOrCreateCustomer(ctx.from);
    const items = await db.all(`SELECT ca.*, p.name, p.price FROM carts ca JOIN products p ON p.id=ca.product_id WHERE ca.customer_id=?`, [customer.id]);
    if (items.length === 0) return ctx.reply('Savatchangiz bo\'sh. Katalogdan mahsulot tanlang 🛍');
    let text = '<b>🛒 Savatchangiz:</b>\n\n';
    let total = 0;
    const rows = [];
    items.forEach(it => {
      const sum = it.price * it.qty;
      total += sum;
      text += `• ${it.name} — ${it.qty} x ${money(it.price)} = ${money(sum)}\n`;
      rows.push([Markup.button.callback(`❌ O'chirish: ${it.name}`, `cartdel:${it.product_id}`)]);
    });
    text += `\n<b>Jami: ${money(total)}</b>`;
    rows.push([Markup.button.callback('✅ Buyurtma berish', 'checkout_start')]);
    ctx.reply(text, { parse_mode: 'HTML', ...Markup.inlineKeyboard(rows) });
  }

  bot.action(/^cartdel:(\d+)$/, async (ctx) => {
    await shop.removeCartItem(ctx.from.id, ctx.match[1]);
    await ctx.answerCbQuery('O\'chirildi');
    showCart(ctx);
  });

  bot.action('checkout_start', async (ctx) => {
    await ctx.answerCbQuery();
    await shop.setSession(ctx.from.id, { step: 'name' });
    ctx.reply('Buyurtmani rasmiylashtiramiz.\n\nIsmingizni kiriting:', Markup.removeKeyboard());
  });

  bot.on('contact', async (ctx) => {
    const state = await shop.getSession(ctx.from.id);
    if (!state || state.step !== 'phone') return;
    state.phone = ctx.message.contact.phone_number;
    state.step = 'address';
    await shop.setSession(ctx.from.id, state);
    ctx.reply('Yetkazib berish manzilini kiriting (shahar, tuman, ko\'cha):', Markup.removeKeyboard());
  });

  bot.on('text', async (ctx, next) => {
    const state = await shop.getSession(ctx.from.id);
    if (!state) return next();

    if (state.step === 'name') {
      state.name = ctx.message.text;
      state.step = 'phone';
      await shop.setSession(ctx.from.id, state);
      return ctx.reply('Telefon raqamingizni yuboring:', Markup.keyboard([Markup.button.contactRequest('📞 Raqamni yuborish')]).resize().oneTime());
    }
    if (state.step === 'phone') {
      state.phone = ctx.message.text;
      state.step = 'address';
      await shop.setSession(ctx.from.id, state);
      return ctx.reply('Yetkazib berish manzilini kiriting (shahar, tuman, ko\'cha):', Markup.removeKeyboard());
    }
    if (state.step === 'address') {
      state.address = ctx.message.text;
      await finalizeOrder(ctx, state);
      await shop.clearSession(ctx.from.id);
      return;
    }
    return next();
  });

  async function finalizeOrder(ctx, state) {
    try {
      const result = await shop.checkout({ telegram_id: ctx.from.id, name: state.name, phone: state.phone, address: state.address });
      ctx.reply(
        `✅ Buyurtmangiz qabul qilindi!\n\nBuyurtma raqami: #${result.order.id}\nJami summa: ${money(result.order.total)}\n\n` +
        `Tez orada operatorlarimiz siz bilan bog'lanadi.`,
        mainMenuKeyboard()
      );
      notifyAdminsNewOrder(bot, result.order.id);
    } catch (err) {
      ctx.reply(err.message === 'Savatchangiz bo\'sh.' ? 'Savatchangiz bo\'sh.' : 'Xatolik yuz berdi, qaytadan urinib ko\'ring.', mainMenuKeyboard());
    }
  }

  bot.catch((err, ctx) => {
    console.error('Bot xatosi:', err);
    ctx.reply('Kechirasiz, xatolik yuz berdi. Qaytadan urinib ko\'ring.').catch(() => {});
  });

  return bot;
}

async function notifyAdminsNewOrder(bot, orderId) {
  if (!ADMIN_CHAT_ID) return;
  const order = await db.get('SELECT * FROM orders WHERE id=?', [orderId]);
  const items = await db.all('SELECT * FROM order_items WHERE order_id=?', [orderId]);
  let text = `🆕 <b>Yangi buyurtma #${order.id}</b>\n\n`;
  text += `👤 ${order.customer_name}\n📞 ${order.customer_phone}\n📍 ${order.customer_address || '-'}\n\n`;
  items.forEach(it => { text += `• ${it.product_name} x${it.qty} — ${money(it.price * it.qty)}\n`; });
  text += `\n<b>Jami: ${money(order.total)}</b>`;
  bot.telegram.sendMessage(ADMIN_CHAT_ID, text, { parse_mode: 'HTML' }).catch(e => console.error('Admin xabar yuborilmadi:', e.message));
}

function notifyCustomerStatusChange(bot, customer, order) {
  const statusText = { yangi: 'Yangi', tasdiqlandi: '✅ Tasdiqlandi', yetkazilmoqda: '🚚 Yetkazilmoqda', yakunlandi: '🎉 Yakunlandi', bekor_qilindi: '❌ Bekor qilindi' };
  bot.telegram.sendMessage(customer.telegram_id, `Buyurtma #${order.id} holati o'zgardi: <b>${statusText[order.status] || order.status}</b>`, { parse_mode: 'HTML' })
    .catch(e => console.error('Mijozga xabar yuborilmadi:', e.message));
}

module.exports = { createBot, notifyAdminsNewOrder, notifyCustomerStatusChange };
