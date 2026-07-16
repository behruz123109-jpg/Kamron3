// Vercel serverless funksiyasi - barcha /api/* so'rovlar shu yerga keladi.
const serverless = require('serverless-http');
const { app } = require('../app');

module.exports = serverless(app);
