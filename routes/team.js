const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    const rows = await db.all('SELECT id, full_name, username, role, phone, is_active, created_at FROM admins ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const { full_name, username, password, role, phone } = req.body;
    if (!full_name || !username || !password || !role) {
      return res.status(400).json({ error: 'Barcha maydonlarni to\'ldiring.' });
    }
    if (!['admin', 'worker', 'super_admin'].includes(role)) {
      return res.status(400).json({ error: 'Noto\'g\'ri rol.' });
    }
    const existing = await db.get('SELECT id FROM admins WHERE username=?', [username]);
    if (existing) return res.status(400).json({ error: 'Bu login band.' });
    const hash = bcrypt.hashSync(password, 10);
    const info = await db.run('INSERT INTO admins (full_name, username, password_hash, role, phone) VALUES (?, ?, ?, ?, ?)',
      [full_name, username, hash, role, phone || '']);
    res.json({ id: info.lastInsertRowid });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    const { full_name, role, phone, is_active, password } = req.body;
    const existing = await db.get('SELECT * FROM admins WHERE id=?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Topilmadi.' });
    await db.run('UPDATE admins SET full_name=?, role=?, phone=?, is_active=? WHERE id=?', [
      full_name ?? existing.full_name, role ?? existing.role, phone ?? existing.phone,
      is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active, req.params.id
    ]);
    if (password) {
      await db.run('UPDATE admins SET password_hash=? WHERE id=?', [bcrypt.hashSync(password, 10), req.params.id]);
    }
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', requireAuth, requireRole('super_admin'), async (req, res) => {
  try {
    if (Number(req.params.id) === req.admin.id) return res.status(400).json({ error: 'O\'zingizni o\'chira olmaysiz.' });
    await db.run('DELETE FROM admins WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/workers/list', requireAuth, requireRole('super_admin', 'admin'), async (req, res) => {
  try {
    const rows = await db.all('SELECT id, full_name, username FROM admins WHERE role=\'worker\' AND is_active=1');
    res.json(rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
