const express = require('express');
const shop = require('../lib/shopService');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { telegram_id, first_name, last_name, username } = req.body;
    if (!telegram_id) return res.status(400).json({ error: 'telegram_id majburiy.' });
    const c = await shop.getOrCreateCustomer({ telegram_id, first_name, last_name, username });
    if (c.is_blocked) return res.status(403).json({ error: 'Siz bloklangansiz.' });
    res.json({ customer: c });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/react', async (req, res) => {
  try {
    const { telegram_id, product_id, value } = req.body;
    if (!telegram_id || !product_id || ![1, -1].includes(Number(value))) {
      return res.status(400).json({ error: 'Noto\'g\'ri so\'rov.' });
    }
    const result = await shop.toggleReaction(telegram_id, product_id, Number(value));
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/cart', async (req, res) => {
  try { res.json(await shop.getCart(req.query.telegram_id)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/cart', async (req, res) => {
  try {
    const { telegram_id, product_id, qty } = req.body;
    if (!telegram_id || !product_id) return res.status(400).json({ error: 'Noto\'g\'ri so\'rov.' });
    await shop.setCartItem(telegram_id, product_id, qty);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/cart/:product_id', async (req, res) => {
  try {
    await shop.removeCartItem(req.query.telegram_id, req.params.product_id);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/checkout', async (req, res) => {
  try {
    const { telegram_id, name, phone, address, comment } = req.body;
    if (!telegram_id || !name || !phone) {
      return res.status(400).json({ error: 'Ism va telefon raqam majburiy.' });
    }
    const result = await shop.checkout({ telegram_id, name, phone, address, comment });
    req.app.emit('new_order', result); // bot.js admin guruhga xabar yuborishi uchun
    res.json({ order: result.order, items: result.items });
  } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
});

router.get('/orders', async (req, res) => {
  try { res.json(await shop.getCustomerOrders(req.query.telegram_id)); }
  catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
