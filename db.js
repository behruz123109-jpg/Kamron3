const { createClient } = require('@libsql/client');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Lokal ishga tushirishda: fayl asosidagi SQLite (Turso talab qilinmaydi)
// Vercel yoki local muhitga moslashuvchan URL sozlamasi
const dbUrl = process.env.TURSO_DATABASE_URL;
const dbToken = process.env.TURSO_AUTH_TOKEN;

// Agar bulut parametrlari bo'lsa Turso'ga, bo'lmasa lokal SQLite fayliga ulanadi
const client = createClient({
  url: dbUrl ? dbUrl : 'file:./gold-mebel.db',
  authToken: dbToken ? dbToken : undefined,
});
// ---------- YORDAMCHI FUNKSIYALAR (better-sqlite3 uslubiga o'xshash, lekin async) ----------
async function run(sql, args = []) {
  const res = await client.execute({ sql, args });
  return { lastInsertRowid: Number(res.lastInsertRowid ?? 0), changes: res.rowsAffected };
}
async function get(sql, args = []) {
  const res = await client.execute({ sql, args });
  return res.rows[0] || null;
}
async function all(sql, args = []) {
  const res = await client.execute({ sql, args });
  return res.rows;
}
// Bir nechta so'rovni bitta tranzaksiyada (atomik) bajarish uchun
async function batch(statements) {
  return client.batch(statements.map(s => ({ sql: s.sql, args: s.args || [] })), 'write');
}

let initPromise = null;
async function init() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await client.execute(`CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('super_admin','admin','worker')),
      phone TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telegram_id TEXT UNIQUE NOT NULL,
      first_name TEXT, last_name TEXT, username TEXT,
      phone TEXT, address TEXT,
      is_blocked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL, icon TEXT DEFAULT '🛋️', sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      name TEXT NOT NULL, description TEXT,
      price REAL NOT NULL, old_price REAL,
      image TEXT, stock INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1, views INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      value INTEGER NOT NULL CHECK(value IN (1,-1)),
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(product_id, customer_id)
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      status TEXT NOT NULL DEFAULT 'yangi' CHECK(status IN ('yangi','tasdiqlandi','yetkazilmoqda','yakunlandi','bekor_qilindi')),
      total REAL NOT NULL DEFAULT 0,
      customer_name TEXT, customer_phone TEXT, customer_address TEXT, comment TEXT,
      assigned_worker_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL, price REAL NOT NULL, qty INTEGER NOT NULL
    )`);

    await client.execute(`CREATE TABLE IF NOT EXISTS carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      qty INTEGER NOT NULL DEFAULT 1,
      UNIQUE(customer_id, product_id)
    )`);

    // Bot suhbat holati (checkout jarayoni) - serverless muhitda xotirada saqlab bo'lmaydi
    await client.execute(`CREATE TABLE IF NOT EXISTS bot_sessions (
      telegram_id TEXT PRIMARY KEY,
      state TEXT NOT NULL,
      updated_at TEXT DEFAULT (datetime('now'))
    )`);

    const adminCount = (await get('SELECT COUNT(*) c FROM admins')).c;
    if (Number(adminCount) === 0) {
      const username = process.env.SUPER_ADMIN_USERNAME || 'admin';
      const password = process.env.SUPER_ADMIN_PASSWORD || 'admin123';
      const hash = bcrypt.hashSync(password, 10);
      await run(`INSERT INTO admins (full_name, username, password_hash, role) VALUES (?, ?, ?, 'super_admin')`,
        ['Bosh Admin', username, hash]);
      console.log(`✅ Bosh admin yaratildi -> login: ${username} / parol: ${password}`);
    }

    const catCount = (await get('SELECT COUNT(*) c FROM categories')).c;
    if (Number(catCount) === 0) {
      const defaults = [
        ['Divanlar', '🛋️', 1], ['Yotoq xonasi', '🛏️', 2], ['Oshxona mebeli', '🍽️', 3],
        ['Ofis mebeli', '🪑', 4], ['Bolalar mebeli', '🧸', 5],
      ];
      for (const [name, icon, sort] of defaults) {
        await run('INSERT INTO categories (name, icon, sort_order) VALUES (?, ?, ?)', [name, icon, sort]);
      }
    }
  })();
  return initPromise;
}

module.exports = { client, run, get, all, batch, init };
