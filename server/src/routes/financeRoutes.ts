import { Router } from 'express';
import { FinanceController } from '../controllers/financeController';
import { authenticateUser } from '../middleware/auth';
import { requireRole } from '../middleware/rbac';

const router = Router();

router.use(authenticateUser);

router.get('/dashboard', requireRole('admin'), FinanceController.getDashboard);
router.get('/farmer-earnings/:farmerId', FinanceController.getFarmerEarnings);
router.post('/withdraw', FinanceController.requestWithdrawal);
router.get('/transactions', requireRole('admin'), FinanceController.getTransactions);
router.get('/settings', requireRole('admin'), FinanceController.getSettings);
router.put('/settings', requireRole('admin'), FinanceController.updateSettings);
router.patch('/settings', requireRole('admin'), FinanceController.updateSettings);
router.get('/export', requireRole('admin'), FinanceController.exportCsv);

export default router;
