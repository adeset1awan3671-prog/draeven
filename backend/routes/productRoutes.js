const router = require('express').Router();
const c = require('../controllers/productController');
const { requireAdmin } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.get('/', c.list);
router.get('/:id', c.get);
router.post('/', requireAdmin, upload.single('image'), c.create);
router.put('/:id', requireAdmin, upload.single('image'), c.update);
router.delete('/:id', requireAdmin, c.remove);

module.exports = router;