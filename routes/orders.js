const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const { status } = req.query;
    let sql = `SELECT o.*, c.telegram_id, c.username as customer_username, a.full_name as worker_name
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        LEFT JOIN admins a ON a.id = o.assigned_worker_id
        WHERE 1=1`;
    const params = [];
    if (req.admin.role === 'worker') { sql += ' AND o.assigned_worker_id = ?'; params.push(req.admin.id); }
    if (status) { sql += ' AND o.status = ?'; params.push(status); }
    sql += ' ORDER BY o.created_at DESC';
    const orders = await db.all(sql, params);
    const withItems = await Promise.all(orders.map(async o => ({ ...o, items: await db.all('SELECT * FROM order_items WHERE order_id=?', [o.id]) })));
    res.json(withItems);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const o = await db.get(`SELECT o.*, c.telegram_id, c.username as customer_username, a.full_name as worker_name
        FROM orders o JOIN customers c ON c.id=o.customer_id LEFT JOIN admins a ON a.id=o.assigned_worker_id
        WHERE o.id=?`, [req.params.id]);
    if (!o) return res.status(404).json({ error: 'Buyurtma topilmadi.' });
    o.items = await db.all('SELECT * FROM order_items WHERE order_id=?', [req.params.id]);
    res.json(o);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

const ALLOWED_STATUS = ['yangi', 'tasdiqlandi', 'yetkazilmoqda', 'yakunlandi', 'bekor_qilindi'];

router.put('/:id/status', requireAuth, async (req, res) => {
  try {
    const { status } = req.body;
    if (!ALLOWED_STATUS.includes(status)) return res.status(400).json({ error: 'Noto\'g\'ri status.' });
    const order = await db.get('SELECT * FROM orders WHERE id=?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Buyurtma topilmadi.' });
    if (req.admin.role === 'worker' && order.assigned_worker_id !== req.admin.id) {
      return res.status(403).json({ error: 'Bu buyurtma sizga biriktirilmagan.' });
    }
    await db.run('UPDATE orders SET status=?, updated_at=datetime(\'now\') WHERE id=?', [status, req.params.id]);
    const updated = await db.get('SELECT * FROM orders WHERE id=?', [req.params.id]);
    const customer = await db.get('SELECT * FROM customers WHERE id=?', [order.customer_id]);
    req.app.emit('order_status_changed', { order: updated, customer });
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id/assign', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    const { worker_id } = req.body;
    const order = await db.get('SELECT * FROM orders WHERE id=?', [req.params.id]);
    if (!order) return res.status(404).json({ error: 'Buyurtma topilmadi.' });
    await db.run('UPDATE orders SET assigned_worker_id=?, updated_at=datetime(\'now\') WHERE id=?', [worker_id || null, req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
