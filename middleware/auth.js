const jwt = require('jsonwebtoken');
require('dotenv').config();

const SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token topilmadi. Qayta login qiling.' });
  try {
    const payload = jwt.verify(token, SECRET);
    req.admin = payload; // { id, username, role, full_name }
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Token yaroqsiz yoki muddati tugagan.' });
  }
}

// roles: massiv, masalan requireRole('super_admin', 'admin')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      return res.status(403).json({ error: 'Bu amal uchun huquqingiz yetarli emas.' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole, SECRET };
