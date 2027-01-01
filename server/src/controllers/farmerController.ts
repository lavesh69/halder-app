import { Request, Response, NextFunction } from 'express';
import { FarmerService } from '../services/farmerService';
import { KycService } from '../services/kycService';
import { Database } from '../db/database';
import { getParam } from '../utils/http';

export class FarmerController {
  static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const farmers = FarmerService.list();
      res.json({
        success: true,
        data: farmers,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      const isPrivileged = req.user?.role === 'admin' || req.user?.farmerProfileId === farmerId;
      const profile = FarmerService.getProfile(farmerId, isPrivileged);
      res.json({
        success: true,
        data: profile,
      });
    } catch (err) {
      next(err);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot edit another farmer\'s profile.' },
        });
      }

      const updated = FarmerService.update(farmerId, req.body);
      res.json({
        success: true,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getEarnings(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot access another farmer\'s earnings.' },
        });
      }

      const earnings = FarmerService.getEarnings(farmerId);
      res.json({
        success: true,
        data: earnings,
      });
    } catch (err) {
      next(err);
    }
  }

  static async updatePayoutSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot update payout settings for another farmer.' },
        });
      }

      const result = FarmerService.updatePayoutSettings(farmerId, req.body);
      res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async requestWithdrawal(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot request withdrawal for another farmer.' },
        });
      }

      const withdrawal = FarmerService.requestWithdrawal(farmerId, req.body);
      res.status(201).json({
        success: true,
        data: withdrawal,
      });
    } catch (err) {
      next(err);
    }
  }

  static async recordPayout(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot record payout for another farmer.' },
        });
      }

      const payout = FarmerService.recordPayout(farmerId, req.body);
      res.status(201).json({
        success: true,
        data: payout,
      });
    } catch (err) {
      next(err);
    }
  }

  static async submitKYC(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot submit KYC for another farmer.' },
        });
      }

      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const result = await KycService.submitKYC(farmerId, req.body, baseUrl);
      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getKYC(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      if (req.user!.role !== 'admin' && req.user!.farmerProfileId !== farmerId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Cannot access KYC for another farmer.' },
        });
      }

      const result = KycService.getKYCStatus(farmerId);
      res.json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getPrivateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const profile = FarmerService.getPrivateProfile(req.user!.id);
      res.json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  }

  static async getPublicProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const profile = FarmerService.getPublicProfile(getParam(req, 'id'));
      res.json({ success: true, data: profile });
    } catch (err) {
      next(err);
    }
  }

  static async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = FarmerService.updateFarmerProfile(req.user!.id, req.body);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async updateAvatar(req: Request, res: Response, next: NextFunction) {
    try {
      const { avatar } = req.body;
      const baseUrl = `${req.protocol}://${req.get('host')}`;
      const result = await FarmerService.updateFarmerAvatar(req.user!.id, avatar, baseUrl);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  static async removeAvatar(req: Request, res: Response, next: NextFunction) {
    try {
      const result = FarmerService.removeFarmerAvatar(req.user!.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  // --- FARM CROPS & HARVEST CALENDAR (MODULE 2) ---
  static async getCrops(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      const crops = Database.query(
        'SELECT * FROM farm_crops WHERE farmer_id = ? ORDER BY expected_harvest_date ASC',
        [farmerId]
      );
      res.json({ success: true, count: crops.length, data: crops });
    } catch (err) {
      next(err);
    }
  }

  static async addCrop(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');
      const farmer = Database.get<any>('SELECT * FROM farmer_profiles WHERE id = ?', [farmerId]);
      if (!farmer) {
        return res.status(404).json({ success: false, error: { message: 'Farmer profile not found' } });
      }
      if ((req as any).user.role !== 'admin' && farmer.user_id !== (req as any).user.id) {
        return res.status(403).json({ success: false, error: { message: "You are not authorized to modify another farmer's crops" } });
      }

      const crop_name = req.body.crop_name || req.body.cropName;
      const season = req.body.season || 'Kharif';
      const sowing_date = req.body.sowing_date || req.body.sowingDate;
      const expected_harvest_date = req.body.expected_harvest_date || req.body.expectedHarvestDate;
      const estimated_yield_kg = req.body.estimated_yield_kg || req.body.expectedYieldKg || 1000;
      const farming_method = req.body.farming_method || req.body.farmingMethod || 'Organic Certified';
      const certifications = req.body.certifications || req.body.notes || [];

      if (!crop_name || !season || !sowing_date || !expected_harvest_date) {
        return res.status(400).json({ success: false, error: { message: 'crop_name, season, sowing_date, and expected_harvest_date are required' } });
      }

      let normMethod = 'Traditional';
      const rawMethod = (farming_method || '').toLowerCase();
      if (rawMethod.includes('organic')) normMethod = 'Organic Certified';
      else if (rawMethod.includes('natural') || rawMethod.includes('zbnf')) normMethod = 'Natural/Zero Budget';
      else if (rawMethod.includes('hydro')) normMethod = 'Hydroponic';

      let normSeason = 'Rabi';
      const rawSeason = (season || '').toLowerCase();
      if (rawSeason.includes('kharif')) normSeason = 'Kharif';
      else if (rawSeason.includes('zaid')) normSeason = 'Zaid';
      else if (rawSeason.includes('year') || rawSeason.includes('annual')) normSeason = 'Year-round';
      else if (rawSeason.includes('rabi')) normSeason = 'Rabi';

      const id = 'crop-' + Date.now();
      const now = new Date().toISOString();

      Database.run(
        `INSERT INTO farm_crops (
          id, farmer_id, crop_name, season, sowing_date, expected_harvest_date,
          estimated_yield_kg, farming_method, certifications, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'growing', ?, ?)`,
        [
          id, farmerId, crop_name, normSeason, sowing_date, expected_harvest_date,
          Number(estimated_yield_kg) || 100, normMethod,
          typeof certifications === 'string' ? certifications : JSON.stringify(certifications || []),
          now, now
        ]
      );

      const created = Database.get('SELECT * FROM farm_crops WHERE id = ?', [id]);
      res.status(201).json({ success: true, message: 'Crop added to farm harvest calendar', data: created });
    } catch (err) {
      next(err);
    }
  }

  static async updateCrop(req: Request, res: Response, next: NextFunction) {
    try {
      const cropId = getParam(req, 'cropId');
      const crop = Database.get<any>('SELECT * FROM farm_crops WHERE id = ?', [cropId]);
      if (!crop) {
        return res.status(404).json({ success: false, error: { message: 'Crop not found in calendar' } });
      }
      const farmer = Database.get<any>('SELECT * FROM farmer_profiles WHERE id = ?', [crop.farmer_id]);
      if ((req as any).user.role !== 'admin' && farmer?.user_id !== (req as any).user.id) {
        return res.status(403).json({ success: false, error: { message: 'You are not authorized to modify this crop' } });
      }

      const { status, estimated_yield_kg, expected_harvest_date } = req.body;
      const now = new Date().toISOString();

      Database.run(
        `UPDATE farm_crops SET
          status = COALESCE(?, status),
          estimated_yield_kg = COALESCE(?, estimated_yield_kg),
          expected_harvest_date = COALESCE(?, expected_harvest_date),
          updated_at = ?
         WHERE id = ?`,
        [status ?? null, estimated_yield_kg ?? null, expected_harvest_date ?? null, now, cropId]
      );

      const updated = Database.get('SELECT * FROM farm_crops WHERE id = ?', [cropId]);
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async deleteCrop(req: Request, res: Response, next: NextFunction) {
    try {
      const cropId = getParam(req, 'cropId');
      const crop = Database.get<any>('SELECT * FROM farm_crops WHERE id = ?', [cropId]);
      if (!crop) {
        return res.status(404).json({ success: false, error: { message: 'Crop not found in calendar' } });
      }
      const farmer = Database.get<any>('SELECT * FROM farmer_profiles WHERE id = ?', [crop.farmer_id]);
      if ((req as any).user.role !== 'admin' && farmer?.user_id !== (req as any).user.id) {
        return res.status(403).json({ success: false, error: { message: 'You are not authorized to delete this crop' } });
      }

      Database.run('DELETE FROM farm_crops WHERE id = ?', [cropId]);
      res.json({ success: true, message: 'Crop removed from calendar' });
    } catch (err) {
      next(err);
    }
  }

  // --- FARMER BUSINESS INSIGHTS & ANALYTICS (MODULE 2) ---
  static async getBusinessInsights(req: Request, res: Response, next: NextFunction) {
    try {
      const farmerId = getParam(req, 'id');

      if (req.user?.role !== 'admin' && req.user?.farmerProfileId !== farmerId) {
        return res.status(403).json({ success: false, error: { message: 'Only the farmer can view these insights.' } });
      }

      const summary = Database.get<any>(`
        SELECT COUNT(*) AS total_orders_count,
               COUNT(CASE WHEN order_status = 'delivered' THEN 1 END) AS delivered_orders_count,
               COALESCE(SUM(CASE WHEN order_status = 'delivered' THEN subtotal ELSE 0 END), 0) AS total_sales_amount
        FROM orders WHERE farmer_id = ?
      `, [farmerId]);
      const month = Database.get<any>(`
        SELECT COALESCE(SUM(subtotal), 0) AS sales,
               CAST(strftime('%d', 'now') AS INTEGER) AS elapsed,
               CAST(strftime('%d', 'now', 'start of month', '+1 month', '-1 day') AS INTEGER) AS days
        FROM orders WHERE farmer_id = ? AND order_status = 'delivered'
          AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
      `, [farmerId]);
      const buyers = Database.get<any>(`
        SELECT COUNT(*) AS total_unique_customers,
               COUNT(CASE WHEN deliveries > 1 THEN 1 END) AS repeat_buyers_count
        FROM (SELECT customer_id, COUNT(*) AS deliveries FROM orders
              WHERE farmer_id = ? AND order_status = 'delivered' GROUP BY customer_id)
      `, [farmerId]);
      const topProducts = Database.query(`
        SELECT oi.product_name_snapshot AS product_name, oi.product_name_snapshot AS name,
               SUM(oi.quantity) AS total_qty_sold, SUM(oi.quantity) AS total_qty,
               SUM(oi.subtotal) AS total_revenue, COUNT(DISTINCT oi.order_id) AS order_count, p.image
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN products p ON oi.product_id = p.id
        WHERE o.farmer_id = ? AND o.order_status = 'delivered'
        GROUP BY oi.product_id, oi.product_name_snapshot
        ORDER BY total_revenue DESC LIMIT 5
      `, [farmerId]);

      // Customer reviews breakdown
      const reviews = Database.query(`
        SELECT r.*, u.name as customer_name, u.profile_image as customer_avatar
        FROM reviews r
        JOIN users u ON r.customer_id = u.id
        WHERE r.farmer_id = ?
        ORDER BY r.created_at DESC
        LIMIT 10
      `, [farmerId]);

      res.json({
        success: true,
        data: {
          monthlyProjection: { estimatedMonthEndSales: Math.round(month.sales * month.days / month.elapsed) },
          summary: { ...summary, ...buyers },
          repeatCustomerRate: buyers.total_unique_customers
            ? (100 * buyers.repeat_buyers_count / buyers.total_unique_customers).toFixed(1) + '%' : '0%',
          repeatCustomersCount: buyers.repeat_buyers_count,
          bestSellers: topProducts,
          bestSellingProducts: topProducts,
          recentReviews: reviews,
        }
      });
    } catch (err) {
      next(err);
    }
  }
}
