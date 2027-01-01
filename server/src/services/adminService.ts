import { Database } from '../db/database';
import { AppError } from '../utils/errors';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { sanitizeText } from '../utils/sanitize';
import { logAuditEvent } from '../middleware/audit';
import { IdentityService } from './identityService';

const CATEGORY_CACHE_TTL_MS = 30000;
let cachedActiveCategories: any[] | null = null;
let categoriesExpiresAt = 0;

const PUBLIC_SETTING_KEYS = [
  'platformCommissionRate',
  'freeDeliveryThreshold',
  'standardDeliveryFee',
  'helplinePhone',
  'supportEmail',
  'emergencyAlert',
] as const;

export class AdminService {
  static getCachedActiveCategories() {
    const now = Date.now();
    if (cachedActiveCategories && now < categoriesExpiresAt) {
      return cachedActiveCategories;
    }
    const categories = Database.query('SELECT * FROM categories WHERE active = 1 ORDER BY name ASC');
    cachedActiveCategories = categories;
    categoriesExpiresAt = now + CATEGORY_CACHE_TTL_MS;
    return categories;
  }

  static invalidateCategoryCache() {
    cachedActiveCategories = null;
    categoriesExpiresAt = 0;
  }

  static listAllCategories() {
    return Database.query('SELECT * FROM categories ORDER BY name ASC');
  }

  static getPublicPlatformSettings() {
    const placeholders = PUBLIC_SETTING_KEYS.map(() => '?').join(', ');
    const rows = Database.query<{ key: string; value: string }>(
      `SELECT key, value FROM platform_settings WHERE key IN (${placeholders})`,
      [...PUBLIC_SETTING_KEYS]
    );
    const result: Record<string, string | number> = {};
    for (const row of rows) {
      if (
        row.key === 'platformCommissionRate' ||
        row.key === 'freeDeliveryThreshold' ||
        row.key === 'standardDeliveryFee'
      ) {
        const num = Number(row.value);
        if (!Number.isNaN(num)) {
          result[row.key] = num;
        }
      } else {
        result[row.key] = row.value;
      }
    }
    return result;
  }

  static getOverviewKPIs() {
    const totalUsers = Database.get<any>('SELECT COUNT(*) as count FROM users')?.count || 0;
    const activeFarmers = Database.get<any>("SELECT COUNT(*) as count FROM farmer_profiles WHERE verification_status = 'verified'")?.count || 0;
    const pendingFarmers = Database.get<any>("SELECT COUNT(*) as count FROM farmer_profiles WHERE verification_status = 'pending'")?.count || 0;
    const activeListings = Database.get<any>("SELECT COUNT(*) as count FROM products WHERE status = 'active'")?.count || 0;
    const totalOrders = Database.get<any>('SELECT COUNT(*) as count FROM orders')?.count || 0;
    const gmv = Database.get<any>('SELECT SUM(total_amount) as total FROM orders')?.total || 0;

    return {
      totalUsers,
      activeFarmers,
      pendingFarmers,
      activeListings,
      totalOrders,
      grossGMV: Number((gmv || 0).toFixed(2)),
    };
  }

  static listUsers(search?: string) {
    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      return Database.query<any>(
        `SELECT id, halder_id, name, email, phone, role, status, created_at
         FROM users
         WHERE LOWER(halder_id) LIKE ? OR LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR phone LIKE ?
         ORDER BY created_at DESC`,
        [q, q, q, q]
      );
    }
    return Database.query<any>('SELECT id, halder_id, name, email, phone, role, status, created_at FROM users ORDER BY created_at DESC');
  }

  static toggleUserStatus(userId: string, adminId: string) {
    const user = Database.get<any>('SELECT id, status, role FROM users WHERE id = ?', [userId]);
    if (!user) throw AppError.notFound('User not found');
    if (user.role === 'admin') throw AppError.forbidden('Superadmin account status cannot be altered.');

    const newStatus = user.status === 'active' ? 'suspended' : 'active';
    Database.run('UPDATE users SET status = ?, updated_at = ? WHERE id = ?', [
      newStatus,
      new Date().toISOString(),
      userId,
    ]);

    logAuditEvent(adminId, 'admin', `USER_${newStatus.toUpperCase()}`, 'users', userId, { previousStatus: user.status, newStatus });
    return { id: userId, status: newStatus };
  }

  static changeUserRole(userId: string, newRole: 'customer' | 'farmer' | 'admin', adminId: string) {
    const user = Database.get<any>('SELECT id, role, name FROM users WHERE id = ?', [userId]);
    if (!user) throw AppError.notFound('User not found');
    if (user.id === adminId && newRole !== 'admin') {
      throw AppError.forbidden('You cannot demote your own admin account.');
    }

    const now = new Date().toISOString();
    Database.transaction(() => {
      Database.run('UPDATE users SET role = ?, updated_at = ? WHERE id = ?', [newRole, now, userId]);
      if (newRole === 'farmer') {
        const fp = Database.get<any>('SELECT id FROM farmer_profiles WHERE user_id = ?', [userId]);
        if (!fp) {
          Database.run(
            `INSERT INTO farmer_profiles (id, user_id, farm_name, description, location, city, verification_status, rating, total_orders, created_at, updated_at)
             VALUES (?, ?, ?, '', 'Dehradun, Uttarakhand', 'Dehradun', 'pending', 5.0, 0, ?, ?)`,
            [`farmer-${uuidv4()}`, userId, `${user.name}'s Farm`, now, now]
          );
        }
      }
    });

    logAuditEvent(adminId, 'admin', 'USER_ROLE_CHANGED', 'users', userId, { previousRole: user.role, newRole });
    return Database.get<any>('SELECT id, halder_id, name, email, phone, role, status, created_at FROM users WHERE id = ?', [userId]);
  }

  static deleteUser(userId: string, adminId: string) {
    const user = Database.get<any>('SELECT id, role, email FROM users WHERE id = ?', [userId]);
    if (!user) throw AppError.notFound('User not found');
    if (user.id === adminId) throw AppError.forbidden('You cannot delete your own active admin account.');
    if (user.role === 'admin') throw AppError.forbidden('Administrator accounts cannot be deleted from this panel.');

    Database.run('DELETE FROM users WHERE id = ?', [userId]);
    logAuditEvent(adminId, 'admin', 'USER_DELETED', 'users', userId, { email: user.email, role: user.role });
    return { id: userId, deleted: true };
  }

  static async createUser(
    data: { name: string; email: string; phone: string; role: 'customer' | 'farmer' | 'admin'; password?: string },
    adminId: string
  ) {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanPhone = data.phone.trim();
    const existing = Database.get<any>('SELECT id FROM users WHERE LOWER(email) = ? OR phone = ?', [cleanEmail, cleanPhone]);
    if (existing) {
      throw AppError.conflict('A user with this email or phone already exists.');
    }

    const userId = `user-${uuidv4()}`;
    const halderId = IdentityService.generateNextId(data.role);
    const usernameBase = cleanEmail.split('@')[0].replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || 'user';
    let username = usernameBase;
    let counter = 1;
    while (Database.get<any>('SELECT id FROM users WHERE LOWER(username) = ?', [username])) {
      username = `${usernameBase}_${counter++}`;
    }

    const tempPassword = data.password && data.password.length >= 6 ? data.password : `Halder@${uuidv4().slice(0, 8)}`;
    const passwordHash = await bcrypt.hash(tempPassword, 10);
    const now = new Date().toISOString();

    Database.transaction(() => {
      Database.run(
        `INSERT INTO users (id, halder_id, username, name, email, phone, password_hash, role, profile_image, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'active', ?, ?)`,
        [userId, halderId, username, sanitizeText(data.name.trim()), cleanEmail, cleanPhone, passwordHash, data.role, now, now]
      );

      if (data.role === 'farmer') {
        Database.run(
          `INSERT INTO farmer_profiles (id, user_id, farm_name, description, location, city, verification_status, rating, total_orders, created_at, updated_at)
           VALUES (?, ?, ?, '', 'Dehradun, Uttarakhand', 'Dehradun', 'pending', 5.0, 0, ?, ?)`,
          [`farmer-${uuidv4()}`, userId, `${sanitizeText(data.name.trim())}'s Farm`, now, now]
        );
      } else if (data.role === 'customer') {
        Database.run(
          `INSERT INTO customer_profiles (id, user_id, bio, avatar, created_at, updated_at) VALUES (?, ?, '', '', ?, ?)`,
          [`cust-prof-${uuidv4()}`, userId, now, now]
        );
      }
    });

    logAuditEvent(adminId, 'admin', 'USER_CREATED', 'users', userId, { role: data.role, email: cleanEmail });
    return Database.get<any>('SELECT id, halder_id, name, email, phone, role, status, created_at FROM users WHERE id = ?', [userId]);
  }

  static verifyFarmer(farmerId: string, status: 'verified' | 'rejected', adminId: string) {
    const farmer = Database.get<any>('SELECT * FROM farmer_profiles WHERE id = ?', [farmerId]);
    if (!farmer) throw AppError.notFound('Farmer not found');

    Database.run('UPDATE farmer_profiles SET verification_status = ?, updated_at = ? WHERE id = ?', [
      status,
      new Date().toISOString(),
      farmerId,
    ]);

    logAuditEvent(adminId, 'admin', `FARMER_VERIFICATION_${status.toUpperCase()}`, 'farmer_profiles', farmerId, { status });
    return { id: farmerId, verificationStatus: status };
  }

  static addCategory(name: string, emoji = '🌱', image = '') {
    const slugBase = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
    const existingSlug = Database.get<any>('SELECT id FROM categories WHERE slug = ?', [slugBase]);
    const slug = existingSlug ? `${slugBase}-${Date.now().toString().slice(-4)}` : slugBase;
    const id = `cat-${uuidv4()}`;
    const now = new Date().toISOString();

    Database.run(
      'INSERT INTO categories (id, name, slug, emoji, image, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
      [
        id,
        sanitizeText(name),
        slug,
        emoji || '🌱',
        image || 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=400&auto=format&fit=crop&q=80',
        now,
      ]
    );

    this.invalidateCategoryCache();
    return Database.get<any>('SELECT * FROM categories WHERE id = ?', [id]);
  }

  static toggleCategoryActive(categoryId: string, adminId: string) {
    const category = Database.get<any>('SELECT * FROM categories WHERE id = ?', [categoryId]);
    if (!category) throw AppError.notFound('Category not found');

    const newActive = category.active ? 0 : 1;
    Database.run('UPDATE categories SET active = ? WHERE id = ?', [newActive, categoryId]);
    this.invalidateCategoryCache();

    logAuditEvent(adminId, 'admin', newActive ? 'CATEGORY_ACTIVATED' : 'CATEGORY_HIDDEN', 'categories', categoryId, {
      name: category.name,
      active: Boolean(newActive),
    });

    return Database.get<any>('SELECT * FROM categories WHERE id = ?', [categoryId]);
  }

  static deleteCategory(categoryId: string, adminId: string) {
    const category = Database.get<any>('SELECT * FROM categories WHERE id = ?', [categoryId]);
    if (!category) throw AppError.notFound('Category not found');

    Database.run('DELETE FROM categories WHERE id = ?', [categoryId]);
    this.invalidateCategoryCache();

    logAuditEvent(adminId, 'admin', 'CATEGORY_DELETED', 'categories', categoryId, { name: category.name });
    return { id: categoryId, deleted: true };
  }

  static listAuditLogs() {
    return Database.query<any>('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100');
  }

  static purgeTestAccounts() {
    Database.run(`DELETE FROM banned_devices WHERE device_id LIKE 'test-%'`);

    const testPatterns = [
      'Storage Test Farmer%',
      'Live Kisan Test%',
      '%test%@test.com',
      '%test_chat%',
      '%farmer_test_%',
      'buyer_test_%',
    ];

    let totalDeleted = 0;
    for (const pattern of testPatterns) {
      Database.run(
        `DELETE FROM farmer_profiles WHERE user_id IN (SELECT id FROM users WHERE (name LIKE ? OR email LIKE ?) AND id NOT IN ('user-admin-1', 'user-cust-1', 'user-farm-1', 'user-farm-2', 'user-farm-3', 'user-del-1'))`,
        [pattern, pattern]
      );
      const res = Database.run(
        `DELETE FROM users WHERE (name LIKE ? OR email LIKE ?) AND id NOT IN ('user-admin-1', 'user-cust-1', 'user-farm-1', 'user-farm-2', 'user-farm-3', 'user-del-1')`,
        [pattern, pattern]
      );
      totalDeleted += Number(res.changes);
    }

    const res2 = Database.run(
      `DELETE FROM users WHERE email LIKE '%@test.com' AND id NOT IN ('user-admin-1', 'user-cust-1', 'user-farm-1', 'user-farm-2', 'user-farm-3', 'user-del-1')`
    );
    totalDeleted += Number(res2.changes);

    return { purgedCount: totalDeleted };
  }
}
