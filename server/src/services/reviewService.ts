import { Database } from '../db/database';
import { AppError } from '../utils/errors';
import { v4 as uuidv4 } from 'uuid';
import { sanitizeText } from '../utils/sanitize';

export class ReviewService {
  static create(data: {
    orderId?: string;
    farmerId?: string;
    customerId: string;
    rating: number;
    review: string;
  }) {
    if (data.rating < 1 || data.rating > 5) {
      throw AppError.badRequest('Rating must be between 1 and 5 stars.');
    }

    let farmerId = data.farmerId;
    const orderId = data.orderId || null;

    if (orderId) {
      const order = Database.get<any>('SELECT * FROM orders WHERE id = ?', [orderId]);
      if (!order) {
        throw AppError.notFound('Order not found');
      }

      if (order.customer_id !== data.customerId) {
        throw AppError.forbidden('You can only review orders that you have placed.');
      }

      if (order.order_status !== 'delivered') {
        throw AppError.badRequest(
          'You can only review an order after it has been delivered by the farmer.',
          'ORDER_NOT_DELIVERED'
        );
      }

      const existingReview = Database.get<any>('SELECT id FROM reviews WHERE order_id = ?', [orderId]);
      if (existingReview) {
        throw AppError.conflict('You have already submitted a review for this order.');
      }

      farmerId = order.farmer_id;
    }

    if (!farmerId) {
      throw AppError.badRequest('Farmer ID or Order ID required to submit review.');
    }

    const farmer = Database.get<any>('SELECT id, user_id FROM farmer_profiles WHERE id = ?', [farmerId]);
    if (!farmer) {
      throw AppError.notFound('Farmer profile not found.');
    }

    if (farmer.user_id === data.customerId) {
      throw AppError.badRequest('You cannot review your own seller profile.', 'SELF_REVIEW_NOT_ALLOWED');
    }

    if (!orderId) {
      const existingDirect = Database.get<any>(
        'SELECT id FROM reviews WHERE customer_id = ? AND farmer_id = ? AND order_id IS NULL',
        [data.customerId, farmerId]
      );
      if (existingDirect) {
        throw AppError.conflict('You have already submitted a direct review for this seller.');
      }
    }

    const reviewText = sanitizeText((data.review || '').trim());
    const reviewId = `rev-${uuidv4()}`;
    const now = new Date().toISOString();

    Database.transaction(() => {
      Database.run(
        `INSERT INTO reviews (id, order_id, customer_id, farmer_id, rating, review, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          reviewId,
          orderId,
          data.customerId,
          farmerId,
          data.rating,
          reviewText,
          now,
        ]
      );

      const reviews = Database.query<any>('SELECT rating FROM reviews WHERE farmer_id = ?', [farmerId]);
      if (reviews.length > 0) {
        const avg = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
        Database.run(
          'UPDATE farmer_profiles SET rating = ?, updated_at = ? WHERE id = ?',
          [Math.round(avg * 10) / 10, now, farmerId]
        );
      }
    });

    return Database.get<any>('SELECT * FROM reviews WHERE id = ?', [reviewId]) || { id: reviewId, rating: data.rating, review: data.review };
  }

  static getForFarmer(farmerId: string) {
    return Database.query<any>(
      `SELECT r.*, u.name as customer_name, u.profile_image as customer_avatar
       FROM reviews r
       JOIN users u ON r.customer_id = u.id
       WHERE r.farmer_id = ?
       ORDER BY r.created_at DESC`,
      [farmerId]
    );
  }
}
