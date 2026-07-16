// Umumiy "do'kon" logikasi - ham Mini App (routes/shop.js), ham Telegram bot (bot/bot.js)
// shu funksiyalarni chaqiradi, shunda ikkalasi ham bir xil qoidalar bilan ishlaydi.
const db = require('../db');

async function getOrCreateCustomer({ telegram_id, first_name, last_name, username }) {
  let c = await db.get('SELECT * FROM customers WHERE telegram_id = ?', [String(telegram_id)]);
  if (!c) {
    const info = await db.run(
      'INSERT INTO customers (telegram_id, first_name, last_name, username) VALUES (?, ?, ?, ?)',
      [String(telegram_id), first_name || '', last_name || '', username || '']
    );
    c = await db.get('SELECT * FROM customers WHERE id = ?', [info.lastInsertRowid]);
  }
  return c;
}

async function toggleReaction(telegram_id, product_id, value) {
  const customer = await getOrCreateCustomer({ telegram_id });
  const existing = await db.get('SELECT * FROM reactions WHERE product_id=? AND customer_id=?', [product_id, customer.id]);
  if (existing && existing.value === Number(value)) {
    await db.run('DELETE FROM reactions WHERE id=?', [existing.id]);
  } else if (existing) {
    await db.run("UPDATE reactions SET value=?, created_at=datetime('now') WHERE id=?", [value, existing.id]);
  } else {
    await db.run('INSERT INTO reactions (product_id, customer_id, value) VALUES (?, ?, ?)', [product_id, customer.id, value]);
  }
  const likes = (await db.get('SELECT COUNT(*) c FROM reactions WHERE product_id=? AND value=1', [product_id])).c;
  const dislikes = (await db.get('SELECT COUNT(*) c FROM reactions WHERE product_id=? AND value=-1', [product_id])).c;
  return { likes: Number(likes), dislikes: Number(dislikes) };
}

async function getCart(telegram_id) {
  const customer = await db.get('SELECT * FROM customers WHERE telegram_id=?', [String(telegram_id)]);
  if (!customer) return [];
  return db.all(
    `SELECT ca.id as cart_id, ca.qty, p.* FROM carts ca JOIN products p ON p.id = ca.product_id WHERE ca.customer_id = ?`,
    [customer.id]
  );
}

async function setCartItem(telegram_id, product_id, qty) {
  const customer = await getOrCreateCustomer({ telegram_id });
  const q = Math.max(1, parseInt(qty) || 1);
  const existing = await db.get('SELECT * FROM carts WHERE customer_id=? AND product_id=?', [customer.id, product_id]);
  if (existing) await db.run('UPDATE carts SET qty=? WHERE id=?', [q, existing.id]);
  else await db.run('INSERT INTO carts (customer_id, product_id, qty) VALUES (?, ?, ?)', [customer.id, product_id, q]);
}

async function addToCart(telegram_id, product_id, qtyDelta = 1) {
  const customer = await getOrCreateCustomer({ telegram_id });
  const existing = await db.get('SELECT * FROM carts WHERE customer_id=? AND product_id=?', [customer.id, product_id]);
  if (existing) await db.run('UPDATE carts SET qty = qty + ? WHERE id=?', [qtyDelta, existing.id]);
  else await db.run('INSERT INTO carts (customer_id, product_id, qty) VALUES (?, ?, ?)', [customer.id, product_id, qtyDelta]);
}

async function removeCartItem(telegram_id, product_id) {
  const customer = await db.get('SELECT * FROM customers WHERE telegram_id=?', [String(telegram_id)]);
  if (!customer) return;
  await db.run('DELETE FROM carts WHERE customer_id=? AND product_id=?', [customer.id, product_id]);
}

async function getCartItemsWithProduct(customerId) {
  return db.all(
    `SELECT ca.qty, p.id as product_id, p.name, p.price FROM carts ca JOIN products p ON p.id = ca.product_id WHERE ca.customer_id = ?`,
    [customerId]
  );
}

// Buyurtma berish - tranzaksiya ichida (atomik)
async function checkout({ telegram_id, name, phone, address, comment }) {
  const customer = await getOrCreateCustomer({ telegram_id });
  const items = await getCartItemsWithProduct(customer.id);
  if (items.length === 0) {
    const err = new Error('Savatchangiz bo\'sh.');
    err.status = 400;
    throw err;
  }
  const total = items.reduce((s, it) => s + it.price * it.qty, 0);

  const tx = await db.client.transaction('write');
  let orderId;
  try {
    await tx.execute({ sql: 'UPDATE customers SET phone=?, address=? WHERE id=?', args: [phone, address || '', customer.id] });
    const orderRes = await tx.execute({
      sql: `INSERT INTO orders (customer_id, total, customer_name, customer_phone, customer_address, comment) VALUES (?, ?, ?, ?, ?, ?)`,
      args: [customer.id, total, name, phone, address || '', comment || '']
    });
    orderId = Number(orderRes.lastInsertRowid);
    for (const it of items) {
      await tx.execute({
        sql: 'INSERT INTO order_items (order_id, product_id, product_name, price, qty) VALUES (?, ?, ?, ?, ?)',
        args: [orderId, it.product_id, it.name, it.price, it.qty]
      });
    }
    await tx.execute({ sql: 'DELETE FROM carts WHERE customer_id=?', args: [customer.id] });
    await tx.commit();
  } catch (e) {
    await tx.rollback();
    throw e;
  }

  const order = await db.get('SELECT * FROM orders WHERE id=?', [orderId]);
  const orderItems = await db.all('SELECT * FROM order_items WHERE order_id=?', [orderId]);
  return { order, items: orderItems, customer };
}

async function getCustomerOrders(telegram_id) {
  const customer = await db.get('SELECT * FROM customers WHERE telegram_id=?', [String(telegram_id)]);
  if (!customer) return [];
  const orders = await db.all('SELECT * FROM orders WHERE customer_id=? ORDER BY created_at DESC', [customer.id]);
  return Promise.all(orders.map(async o => ({ ...o, items: await db.all('SELECT * FROM order_items WHERE order_id=?', [o.id]) })));
}

// ---- Bot suhbat holati (checkout: ism -> telefon -> manzil) bazada saqlanadi ----
async function getSession(telegram_id) {
  const row = await db.get('SELECT state FROM bot_sessions WHERE telegram_id=?', [String(telegram_id)]);
  return row ? JSON.parse(row.state) : null;
}
async function setSession(telegram_id, state) {
  await db.run(
    `INSERT INTO bot_sessions (telegram_id, state, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(telegram_id) DO UPDATE SET state=excluded.state, updated_at=datetime('now')`,
    [String(telegram_id), JSON.stringify(state)]
  );
}
async function clearSession(telegram_id) {
  await db.run('DELETE FROM bot_sessions WHERE telegram_id=?', [String(telegram_id)]);
}

module.exports = {
  getOrCreateCustomer, toggleReaction, getCart, setCartItem, addToCart, removeCartItem,
  checkout, getCustomerOrders, getSession, setSession, clearSession,
};
