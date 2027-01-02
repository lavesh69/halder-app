import { Database, missingPhone } from '../db/database';
import { CryptoUtil } from '../utils/crypto';
import { AppError } from '../utils/errors';
import { v4 as uuidv4 } from 'uuid';
import { sanitizeText } from '../utils/sanitize';
import { IdentityService } from './identityService';
import { logAuditEvent } from '../middleware/audit';

function withReviewRating(profile: any) {
  if (!profile) return null;
  const { review_average, ...fields } = profile;
  return { ...fields, rating: review_average ?? null };
}

export class AuthService {
  static async register(data: {
    username?: string;
    name: string;
    email: string;
    phone: string;
    password?: string;
    role: 'customer' | 'farmer' | 'admin';
    farmName?: string;
    location?: string;
  }) {
    if (data.role === 'admin') {
      throw AppError.forbidden('Administrative accounts cannot be registered via public API.', 'ADMIN_REGISTRATION_PROHIBITED');
    }

    const cleanEmail = data.email.toLowerCase().trim();
    const digits = (data.phone || '').replace(/\D/g, '');
    const userId = `user-${uuidv4()}`;
    if (data.phone?.trim() && !/^(?:91)?[0-9]{10}$/.test(digits)) {
      throw AppError.badRequest('Enter a 10-digit phone number.', 'INVALID_PHONE');
    }
    const cleanPhone = digits ? digits.slice(-10) : missingPhone(userId);

    // Unique Username Validation & Derivation
    let cleanUsername = (data.username || '').toLowerCase().trim().replace(/^@/, '');
    if (!cleanUsername) {
      const base = cleanEmail.split('@')[0].replace(/[^a-z0-9_.-]/g, '').slice(0, 20) || 'user';
      cleanUsername = base;
      let counter = 1;
      while (Database.get('SELECT id FROM users WHERE LOWER(username) = ?', [cleanUsername])) {
        cleanUsername = `${base}_${counter++}`;
      }
    } else {
      if (!/^[a-z0-9_.-]{3,30}$/.test(cleanUsername)) {
        throw AppError.badRequest(
          'Username must be 3-30 characters long and contain only letters, numbers, underscores, dots, or hyphens.',
          'INVALID_USERNAME'
        );
      }
      const existingUsername = Database.get('SELECT id FROM users WHERE LOWER(username) = ?', [cleanUsername]);
      if (existingUsername) {
        throw AppError.conflict('This username is already taken. Please choose another username.', 'USERNAME_ALREADY_TAKEN');
      }
    }

    const existingEmail = Database.get('SELECT id FROM users WHERE LOWER(email) = ?', [cleanEmail]);
    if (existingEmail) {
      throw AppError.conflict('An account with this email address already exists.', 'EMAIL_ALREADY_EXISTS');
    }

    const phone10 = digits.length >= 10 ? digits.slice(-10) : '';
    const phonePlus91 = phone10 ? `+91${phone10}` : '';
    const phoneSpaced = phone10 ? `+91 ${phone10.slice(0, 5)} ${phone10.slice(5)}` : '';
    const existingPhone = Database.get(
      'SELECT id FROM users WHERE phone = ? OR phone = ? OR phone = ?',
      [cleanPhone, phonePlus91 || cleanPhone, phoneSpaced || cleanPhone]
    );
    if (existingPhone) {
      throw AppError.conflict('An account with this phone number already exists.', 'PHONE_ALREADY_EXISTS');
    }

    const halderId = IdentityService.generateNextId(data.role);
    const passwordHash = data.password
      ? await CryptoUtil.hashPassword(data.password)
      : await CryptoUtil.hashPassword(CryptoUtil.generateRandomString(12));

    const now = new Date().toISOString();
    let farmerProfileId: string | null = null;

    Database.transaction(() => {
      Database.run(
        `INSERT INTO users (id, halder_id, username, name, email, phone, password_hash, role, profile_image, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [
          userId,
          halderId,
          cleanUsername,
          sanitizeText(data.name.trim()),
          cleanEmail,
          cleanPhone,
          passwordHash,
          data.role,
          '',
          now,
          now,
        ]
      );

      if (data.role === 'farmer') {
        farmerProfileId = `farmer-${uuidv4()}`;
        Database.run(
          `INSERT INTO farmer_profiles (id, user_id, farm_name, description, location, city, verification_status, rating, total_orders, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', 5.0, 0, ?, ?)`,
          [
            farmerProfileId,
            userId,
            sanitizeText(data.farmName || `${data.name}'s Farm`),
            '',
            sanitizeText(data.location || ''),
            '',
            now,
            now,
          ]
        );
      }

      if (data.role === 'customer') {
        const cartId = `cart-${uuidv4()}`;
        Database.run(
          `INSERT INTO carts (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)`,
          [cartId, userId, now, now]
        );

        const profId = `cust-prof-${uuidv4()}`;
        Database.run(
          `INSERT INTO customer_profiles (id, user_id, bio, avatar, created_at, updated_at)
           VALUES (?, ?, '', '', ?, ?)`,
          [profId, userId, now, now]
        );
      }
    });

    const token = CryptoUtil.generateToken({
      userId,
      role: data.role,
      email: cleanEmail,
    });

    const user = Database.get<any>(
      'SELECT id, halder_id, username, name, email, phone, role, profile_image, status, created_at FROM users WHERE id = ?',
      [userId]
    );

    const farmerProfile = farmerProfileId
      ? Database.get<any>('SELECT (SELECT AVG(rating) FROM reviews WHERE farmer_id = f.id) AS review_average, f.* FROM farmer_profiles f WHERE id = ?', [farmerProfileId])
      : null;

    return { user, farmerProfile: withReviewRating(farmerProfile), token };
  }

  static async login(usernameOrEmail: string, password?: string, _requestedRole?: 'customer' | 'farmer' | 'admin') {
    if (!password || !password.trim()) {
      throw AppError.badRequest('Password is required to sign in.', 'PASSWORD_REQUIRED');
    }

    const rawInput = usernameOrEmail.trim();
    const cleanInput = rawInput.replace(/^@/, '').toLowerCase();
    const digitsOnly = rawInput.replace(/\D/g, '');
    const phone10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : '';
    const phoneWithSpaces = phone10 ? `+91 ${phone10.slice(0, 5)} ${phone10.slice(5)}` : '';
    const phonePlus91 = phone10 ? `+91${phone10}` : '';

    const user = Database.get<any>(
      `SELECT * FROM users 
       WHERE LOWER(username) = ? 
          OR LOWER(email) = ? 
          OR phone = ? 
          OR REPLACE(phone, ' ', '') = ?
          OR (? != '' AND phone = ?)
          OR (? != '' AND REPLACE(phone, ' ', '') = ?)
          OR (? != '' AND (phone LIKE '%' || ? OR REPLACE(phone, ' ', '') LIKE '%' || ?))`,
      [
        cleanInput,
        cleanInput,
        rawInput,
        rawInput.replace(/\s+/g, ''),
        phoneWithSpaces, phoneWithSpaces,
        phonePlus91, phonePlus91,
        phone10, phone10, phone10,
      ]
    );

    if (!user) {
      throw AppError.unauthorized('Invalid username, email, phone number, or password.', 'INVALID_CREDENTIALS');
    }

    if (user.status === 'suspended') {
      throw AppError.forbidden('Your account is currently suspended. Please contact admin.', 'ACCOUNT_SUSPENDED');
    }

    if (!user.password_hash || user.password_hash === 'GOOGLE_OAUTH_ACCOUNT' || user.password_hash === 'OTP_VERIFIED') {
      throw AppError.unauthorized('Please sign in with Google or reset your password to set one.', 'INVALID_CREDENTIALS');
    }

    if (process.env.NODE_ENV === 'production' && user.role === 'admin' && password === 'HalderAdmin@2026!') {
      throw AppError.forbidden('Rotate the legacy administrator password before login.', 'ADMIN_RESET_REQUIRED');
    }
    const isMatch = await CryptoUtil.comparePassword(password, user.password_hash);
    if (!isMatch) {
      throw AppError.unauthorized('Invalid username, email, phone number, or password.', 'INVALID_CREDENTIALS');
    }

    const token = CryptoUtil.generateToken({
      userId: user.id,
      role: user.role,
      email: user.email,
    });

    const { password_hash: _password_hash, ...safeUser } = user;

    let farmerProfile = null;
    if (user.role === 'farmer') {
      farmerProfile = Database.get<any>(
        'SELECT (SELECT AVG(rating) FROM reviews WHERE farmer_id = f.id) AS review_average, f.* FROM farmer_profiles f WHERE user_id = ?',
        [user.id]
      );
    }

    return { user: safeUser, farmerProfile: withReviewRating(farmerProfile), token };
  }

  static async getMe(userId: string) {
    const user = Database.get<any>(
      'SELECT id, halder_id, username, name, email, phone, role, profile_image, status, created_at FROM users WHERE id = ?',
      [userId]
    );

    if (!user) throw AppError.notFound('User not found');

    let farmerProfile = null;
    if (user.role === 'farmer') {
      farmerProfile = Database.get<any>('SELECT (SELECT AVG(rating) FROM reviews WHERE farmer_id = f.id) AS review_average, f.* FROM farmer_profiles f WHERE user_id = ?', [user.id]);
    }

    user.farmerProfileId = farmerProfile?.id ?? Database.get<{ id: string }>(
      'SELECT id FROM farmer_profiles WHERE user_id = ?', [user.id]
    )?.id;
    return { user, farmerProfile: withReviewRating(farmerProfile) };
  }

  static async changePassword(userId: string, currentPass: string, newPass: string) {
    if (!currentPass || !newPass) {
      throw AppError.badRequest('Current password and new password are required');
    }

    if (newPass.length < 8) {
      throw AppError.badRequest('New password must be at least 8 characters long');
    }

    const user = Database.get<any>('SELECT id, password_hash, role FROM users WHERE id = ?', [userId]);
    if (!user) throw AppError.notFound('User not found');

    const isValid = await CryptoUtil.comparePassword(currentPass, user.password_hash);
    if (!isValid) {
      throw AppError.unauthorized('Current password is incorrect');
    }

    const newHash = await CryptoUtil.hashPassword(newPass);
    const now = new Date().toISOString();

    Database.run(
      'UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?',
      [newHash, now, userId]
    );

    logAuditEvent(userId, user.role, 'PASSWORD_CHANGED', 'users', userId);

    return { message: 'Password updated successfully' };
  }

  static async deleteAccount(userId: string, passwordConfirm?: string) {
    const user = Database.get<any>('SELECT id, password_hash, role FROM users WHERE id = ?', [userId]);
    if (!user) throw AppError.notFound('User not found');

    if (!passwordConfirm || !passwordConfirm.trim()) {
      throw AppError.badRequest('Password confirmation is required to delete your account.');
    }

    const isValid = await CryptoUtil.comparePassword(passwordConfirm, user.password_hash);
    if (!isValid) {
      throw AppError.unauthorized('Incorrect password. Account deletion aborted.');
    }

    const randomDeadHash = await CryptoUtil.hashPassword(CryptoUtil.generateRandomString(32));
    const now = new Date().toISOString();

    Database.transaction(() => {
      // 1. Clear cart
      const cart = Database.get<any>('SELECT id FROM carts WHERE user_id = ?', [userId]);
      if (cart) {
        Database.run('DELETE FROM cart_items WHERE cart_id = ?', [cart.id]);
        Database.run('DELETE FROM carts WHERE id = ?', [cart.id]);
      }
      // 2. Clear notifications, device tokens, favorites, addresses, saved searches, auth identities
      Database.run('DELETE FROM notifications WHERE user_id = ?', [userId]);
      Database.run('DELETE FROM device_tokens WHERE user_id = ?', [userId]);
      Database.run('DELETE FROM favorites WHERE user_id = ?', [userId]);
      Database.run('DELETE FROM customer_addresses WHERE customer_id = ?', [userId]);
      Database.run('DELETE FROM saved_searches WHERE user_id = ?', [userId]);
      Database.run('DELETE FROM auth_identities WHERE user_id = ?', [userId]);
      // 3. Scrub customer profile
      Database.run('DELETE FROM customer_profiles WHERE user_id = ?', [userId]);
      // 4. Scrub sensitive farmer profile data & hide active listings
      const farmerProfile = Database.get<any>('SELECT id FROM farmer_profiles WHERE user_id = ?', [userId]);
      if (farmerProfile) {
        Database.run(
          `UPDATE farmer_profiles SET
            farm_name = 'Deleted Farm',
            description = '',
            location = '',
            avatar = '',
            cover_image = '',
            bank_account_name = '',
            bank_account_number = '',
            bank_ifsc = '',
            bank_name = '',
            upi_id = '',
            kyc_document_type = '',
            kyc_document_number = '',
            kyc_document_url = '',
            kyc_submitted_at = NULL,
            kyc_reviewed_at = NULL,
            kyc_rejection_reason = '',
            specialty_crops = '[]',
            organic_certification_body = '',
            water_source = '',
            verification_status = 'rejected',
            updated_at = ?
           WHERE id = ?`,
          [now, farmerProfile.id]
        );
        Database.run(
          `UPDATE products SET status = 'unavailable', show_phone_number = 0, updated_at = ? WHERE farmer_id = ?`,
          [now, farmerProfile.id]
        );
      }
      // 5. Scrub and permanently deactivate user record
      Database.run(
        `UPDATE users SET
          name = 'Deleted Account',
          username = 'deleted_' || id,
          email = 'deleted_' || id || '@halder.local',
          phone = 'deleted_' || id,
          password_hash = ?,
          status = 'suspended',
          profile_image = '',
          updated_at = ?
         WHERE id = ?`,
        [randomDeadHash, now, userId]
      );
    });

    logAuditEvent(userId, user.role, 'ACCOUNT_DELETED', 'users', userId);

    return { message: 'Account and personal data permanently purged.' };
  }
}
