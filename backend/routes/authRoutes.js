const router = require('express').Router();
const c = require('../controllers/authController');
const limiter = require('../middleware/rateLimiter');

router.post('/register', limiter, c.register);
router.post('/login', limiter, c.login);
router.post('/logout', c.logout);
router.get('/me', c.me);
router.put('/profile', c.updateProfile);

module.exports = router;