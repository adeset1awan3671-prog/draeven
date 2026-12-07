const router = require('express').Router();
const c = require('../controllers/orderController');
const { requireAuth, requireAdmin } = require('../middleware/auth');

router.post('/', requireAuth, c.checkout);         // checkout
router.get('/my', requireAuth, c.myOrders);        // riwayat customer
router.get('/', requireAdmin, c.allOrders);        // semua pesanan
router.patch('/:id/status', requireAdmin, c.updateStatus);

module.exports = router;