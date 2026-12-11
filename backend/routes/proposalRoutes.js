const express = require('express');

const {
  generateProposal,
  saveProposal,
  getProposals
} = require('../controllers/proposalController');

const { generateLimiter } = require('../middleware/rateLimit');

const router = express.Router();

router.post('/generate', generateLimiter, generateProposal);
router.post('/proposals', saveProposal);
router.get('/proposals', getProposals);

module.exports = router;