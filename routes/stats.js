const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.get('/dashboard', requireAuth, async (req, res) => {
  try {
    const totalOrders = (await db.get('SELECT COUNT(*) c FROM orders')).c;
    const totalRevenue = (await db.get("SELECT COALESCE(SUM(total),0) s FROM orders WHERE status = 'yakunlandi'")).s;
    const newOrders = (await db.get("SELECT COUNT(*) c FROM orders WHERE status = 'yangi'")).c;
    const totalCustomers = (await db.get('SELECT COUNT(*) c FROM customers')).c;
    const totalProducts = (await db.get('SELECT COUNT(*) c FROM products WHERE is_active = 1')).c;

    const topProducts = await db.all(`
      SELECT p.id, p.name, p.image,
        COALESCE(SUM(oi.qty),0) as sold,
        (SELECT COUNT(*) FROM reactions r WHERE r.product_id = p.id AND r.value = 1) as likes,
        (SELECT COUNT(*) FROM reactions r WHERE r.product_id = p.id AND r.value = -1) as dislikes
      FROM products p
      LEFT JOIN order_items oi ON oi.product_id = p.id
      GROUP BY p.id ORDER BY sold DESC LIMIT 5
    `);

    const ordersByStatus = await db.all(`SELECT status, COUNT(*) c FROM orders GROUP BY status`);

    const last7days = await db.all(`
      SELECT date(created_at) as day, COUNT(*) as orders, COALESCE(SUM(total),0) as revenue
      FROM orders WHERE created_at >= date('now','-6 days')
      GROUP BY day ORDER BY day
    `);

    res.json({
      totalOrders: Number(totalOrders), totalRevenue: Number(totalRevenue), newOrders: Number(newOrders),
      totalCustomers: Number(totalCustomers), totalProducts: Number(totalProducts),
      topProducts, ordersByStatus, last7days
    });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
