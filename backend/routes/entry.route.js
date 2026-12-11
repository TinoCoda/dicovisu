import express from 'express';
import { verifyJWT } from '../middleware/verifyJWT.js';
import { getEntries, getEntry, addEntry, addSense, updateSense, updateEntry, deleteSense, getEntryStatistics } from '../controllers/entry.controller.js';

const router = express.Router();

// Public reads (same policy as /api/words)
router.get('/', getEntries);
router.get('/statistics', getEntryStatistics); // before /:id
router.get('/:id', getEntry);

// Protected writes
router.post('/', verifyJWT, addEntry);
router.post('/:id/senses', verifyJWT, addSense);
router.put('/:id/senses/:senseId', verifyJWT, updateSense);
router.put('/:id', verifyJWT, updateEntry);
router.delete('/:id/senses/:senseId', verifyJWT, deleteSense);

export default router;
