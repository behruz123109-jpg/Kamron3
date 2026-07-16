const express = require('express');
const multer = require('multer');
const { put } = require('@vercel/blob');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Vercel'da doimiy disk yo'q -> faylni xotirada ushlab, Vercel Blob'ga yuklaymiz
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) return cb(new Error('Faqat rasm fayllari qabul qilinadi'));
    cb(null, true);
  }
});

async function uploadImageIfAny(req) {
  if (!req.file) return req.body.image_url || null;
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('Rasm yuklash sozlanmagan (BLOB_READ_WRITE_TOKEN yo\'q). Buning o\'rniga "Rasm URL" maydonidan foydalaning.');
  }
  const filename = `products/p_${Date.now()}_${Math.round(Math.random() * 1e6)}_${req.file.originalname}`;
  const blob = await put(filename, req.file.buffer, { access: 'public', contentType: req.file.mimetype, token: process.env.BLOB_READ_WRITE_TOKEN });
  return blob.url;
}

// ================= KATEGORIYALAR =================
router.get('/categories', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM categories ORDER BY sort_order, id');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/categories', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    const { name, icon, sort_order } = req.body;
    if (!name) return res.status(400).json({ error: 'Kategoriya nomini kiriting.' });
    const info = await db.run('INSERT INTO categories (name, icon, sort_order) VALUES (?, ?, ?)', [name, icon || '🪑', sort_order || 0]);
    res.json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/categories/:id', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    const { name, icon, sort_order } = req.body;
    await db.run('UPDATE categories SET name=?, icon=?, sort_order=? WHERE id=?', [name, icon, sort_order || 0, req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/categories/:id', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    await db.run('DELETE FROM categories WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// ================= MAHSULOTLAR =================
router.get('/products', async (req, res) => {
  try {
    const { category_id, search } = req.query;
    let sql = `SELECT p.*, c.name as category_name,
        (SELECT COUNT(*) FROM reactions r WHERE r.product_id = p.id AND r.value = 1) as likes,
        (SELECT COUNT(*) FROM reactions r WHERE r.product_id = p.id AND r.value = -1) as dislikes
        FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE 1=1`;
    const params = [];
    if (req.query.all !== '1') sql += ' AND p.is_active = 1';
    if (category_id) { sql += ' AND p.category_id = ?'; params.push(category_id); }
    if (search) { sql += ' AND p.name LIKE ?'; params.push(`%${search}%`); }
    sql += ' ORDER BY p.created_at DESC';
    const rows = await db.all(sql, params);
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/products/:id', async (req, res) => {
  try {
    const row = await db.get(`SELECT p.*, c.name as category_name,
        (SELECT COUNT(*) FROM reactions r WHERE r.product_id = p.id AND r.value = 1) as likes,
        (SELECT COUNT(*) FROM reactions r WHERE r.product_id = p.id AND r.value = -1) as dislikes
        FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?`, [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Mahsulot topilmadi.' });
    res.json(row);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/products', requireAuth, requireRole('super_admin', 'admin'), upload.single('image'), async (req, res) => {
  try {
    const { name, description, price, old_price, category_id, stock } = req.body;
    if (!name || !price) return res.status(400).json({ error: 'Nomi va narxi majburiy.' });
    const image = await uploadImageIfAny(req);
    const info = await db.run(`INSERT INTO products (name, description, price, old_price, category_id, stock, image)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, description || '', price, old_price || null, category_id || null, stock || 0, image]);
    res.json({ id: info.lastInsertRowid });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.put('/products/:id', requireAuth, requireRole('super_admin', 'admin'), upload.single('image'), async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM products WHERE id=?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Mahsulot topilmadi.' });
    const { name, description, price, old_price, category_id, stock, is_active } = req.body;
    const uploaded = await uploadImageIfAny(req);
    const image = uploaded || existing.image;
    await db.run(`UPDATE products SET name=?, description=?, price=?, old_price=?, category_id=?, stock=?, image=?, is_active=?
        WHERE id=?`, [
      name ?? existing.name,
      description ?? existing.description,
      price ?? existing.price,
      old_price ?? existing.old_price,
      category_id ?? existing.category_id,
      stock ?? existing.stock,
      image,
      is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
      req.params.id
    ]);
    res.json({ ok: true });
  } catch (err) { res.status(400).json({ error: err.message }); }
});

router.delete('/products/:id', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    await db.run('DELETE FROM products WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
