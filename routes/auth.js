const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { SECRET, requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Login va parolni kiriting.' });
    }
    const admin = await db.get('SELECT * FROM admins WHERE username = ?', [username]);
    if (!admin || !admin.is_active) {
      return res.status(401).json({ error: 'Login yoki parol noto\'g\'ri.' });
    }
    const ok = bcrypt.compareSync(password, admin.password_hash);
    if (!ok) return res.status(401).json({ error: 'Login yoki parol noto\'g\'ri.' });

    const token = jwt.sign(
      { id: admin.id, username: admin.username, role: admin.role, full_name: admin.full_name },
      SECRET,
      { expiresIn: '7d' }
    );
    res.json({
      token,
      admin: { id: admin.id, username: admin.username, role: admin.role, full_name: admin.full_name }
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ admin: req.admin });
});

module.exports = router;
