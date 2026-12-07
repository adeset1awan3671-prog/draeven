const router = require('express').Router();
const c = require('../controllers/cartController');
const { requireAuth } = require('../middleware/auth');

router.use(requireAuth);
router.get('/', c.get);
router.post('/', c.add);
router.put('/:id', c.update);
router.delete('/:id', c.remove);

module.exports = router;