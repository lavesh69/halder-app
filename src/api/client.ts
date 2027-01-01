/**
 * HALDER Production API Client
 * Connects frontend UI to backend REST endpoints (/api/v1/...) with JWT auth and seamless error handling.
 */
import { getDeviceSecurityProfile } from '../utils/deviceFingerprint';

export function getApiBaseUrl(): string {
  const viteApiUrl = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_API_URL;
  if (viteApiUrl) {
    return viteApiUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const origin = window.location.origin || '';
    const hostname = window.location.hostname || '';
    const port = window.location.port || '';

    // Check for native Capacitor / mobile app WebView (capacitor://, ionic://, or localhost with port 80/no port)
    const isCapacitor =
      Boolean((window as any).Capacitor?.isNativePlatform?.()) ||
      origin.startsWith('capacitor://') ||
      origin.startsWith('ionic://') ||
      (hostname === 'localhost' && (!port || port === '80' || port === '443'));

    if (isCapacitor) {
      return 'https://halder-app.vercel.app/api/v1';
    }

    // Hosted production or preview website
    if (origin && !hostname.includes('localhost') && !hostname.includes('127.0.0.1')) {
      return `${origin}/api/v1`;
    }
  }
  // Local development fallback
  return 'http://localhost:5000/api/v1';
}

const BASE_URL = getApiBaseUrl();

export class ApiClient {
  static getToken(): string | null {
    return localStorage.getItem('halder-auth-token');
  }

  static hasToken(): boolean {
    return !!this.getToken();
  }

  static setToken(token: string) {
    localStorage.setItem('halder-auth-token', token);
  }

  static clearToken() {
    localStorage.removeItem('halder-auth-token');
  }

  static async request<T = any>(
    endpoint: string,
    options: {
      method?: string;
      body?: any;
      params?: Record<string, any>;
      headers?: Record<string, string>;
      preserveEnvelope?: boolean;
    } = {}
  ): Promise<T> {
    let url = `${getApiBaseUrl()}${endpoint}`;
    if (options.params) {
      const query = new URLSearchParams();
      for (const [k, v] of Object.entries(options.params)) {
        if (v !== undefined && v !== null && v !== '') {
          query.append(k, String(v));
        }
      }
      const qs = query.toString();
      if (qs) url += `?${qs}`;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    try {
      const devProfile = await getDeviceSecurityProfile();
      if (devProfile) {
        headers['X-Device-Id'] = devProfile.deviceId;
        headers['X-Device-Fingerprint'] = devProfile.fingerprint;
        headers['X-Device-Model'] = devProfile.model;
        headers['X-Device-Platform'] = devProfile.platform;
      }
    } catch {}

    const token = this.getToken();
    const hadToken = Boolean(token);
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });

    let data: any;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = { success: false, error: { message: 'Invalid response format from server' } };
      }
    } else {
      const text = await response.text().catch(() => '');
      data = {
        success: response.ok,
        error: { message: response.ok ? text : `Server Error (${response.status}): Service temporarily unavailable` },
      };
    }

    const isAuthEndpoint =
      endpoint.startsWith('/auth/login') ||
      endpoint.startsWith('/auth/register') ||
      endpoint.startsWith('/auth/google') ||
      endpoint.startsWith('/auth/logout');

    if (response.status === 401 && hadToken && !isAuthEndpoint) {
      this.clearToken();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('halder:auth-expired'));
      }
    }

    if (response.status === 403 && data?.error?.code === 'DEVICE_PERMANENTLY_BANNED') {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('halder:device-banned', { detail: data?.error }));
      }
    }

    if (!response.ok || data?.success === false) {
      let rawMsg = data?.error?.message || `Request failed with status ${response.status}`;
      if (rawMsg.includes('User account no longer exists')) {
        rawMsg = 'Your session has expired. Please sign in again.';
      }
      throw new Error(rawMsg);
    }

    return options.preserveEnvelope ? data : (data?.data !== undefined ? data.data : data);
  }

  // Auth APIs
  static login(
    identifierOrData: string | { usernameOrEmail?: string; emailOrPhone?: string; username?: string; password?: string; role?: string },
    password?: string,
    role?: string
  ) {
    const payload =
      typeof identifierOrData === 'object' && identifierOrData !== null
        ? identifierOrData
        : { usernameOrEmail: identifierOrData, emailOrPhone: identifierOrData, phone: identifierOrData, identifier: identifierOrData, password, role };
    return this.request('/auth/login', {
      method: 'POST',
      body: payload,
    });
  }

  static register(data: any) {
    return this.request('/auth/register', {
      method: 'POST',
      body: data,
    });
  }

  static async loginWithGoogle(idToken: string, role?: string) {
    const res = await this.request<any>('/auth/google', {
      method: 'POST',
      body: { idToken, role },
    });
    if (res?.token) {
      this.setToken(res.token);
    }
    return res;
  }

  static getMe() {
    return this.request('/auth/me');
  }

  // Products APIs
  static getProducts(params?: any) {
    return this.request('/products', { params });
  }

  static getProductById(id: string) {
    return this.request(`/products/${id}`);
  }

  static createProduct(data: any) {
    return this.request('/products', {
      method: 'POST',
      body: data,
    });
  }

  static updateProduct(id: string, data: any) {
    return this.request(`/products/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  static deleteProduct(id: string) {
    return this.request(`/products/${id}`, {
      method: 'DELETE',
    });
  }

  // Orders APIs
  static getOrders(params?: any) {
    return this.request('/orders', { params });
  }

  static getOrderById(id: string) {
    return this.request(`/orders/${id}`);
  }

  static createOrder(data: any) {
    return this.request('/orders', {
      method: 'POST',
      body: data,
    });
  }

  static updateOrderStatus(id: string, status: string) {
    return this.request(`/orders/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
  }

  // Cart APIs
  static getCart() {
    return this.request('/cart');
  }

  static addToCart(productId: string, quantity: number) {
    return this.request('/cart/items', {
      method: 'POST',
      body: { productId, quantity },
    });
  }

  static updateCartItem(productId: string, quantity: number) {
    return this.request('/cart/items', {
      method: 'PATCH',
      body: { productId, quantity },
    });
  }

  static removeCartItem(productId: string) {
    return this.request(`/cart/items/${productId}`, {
      method: 'DELETE',
    });
  }

  // Farmers APIs
  static getFarmers() {
    return this.request('/farmers');
  }

  static getFarmerProfile(id: string) {
    return this.request(`/farmers/${id}`);
  }

  // Admin APIs
  static getAdminKPIs() {
    return this.request('/admin/overview');
  }

  static getAdminUsers() {
    return this.request('/admin/users');
  }

  static toggleUserStatus(userId: string) {
    return this.request(`/admin/users/${userId}/toggle-status`, {
      method: 'PATCH',
    });
  }

  static changeUserRole(userId: string, role: 'customer' | 'farmer' | 'admin') {
    return this.request(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: { role },
    });
  }

  static deleteAdminUser(userId: string) {
    return this.request(`/admin/users/${userId}`, {
      method: 'DELETE',
    });
  }

  static createAdminUser(data: { name: string; email: string; phone: string; role: 'customer' | 'farmer' | 'admin'; password?: string }) {
    return this.request('/admin/users', {
      method: 'POST',
      body: data,
    });
  }

  static verifyFarmer(farmerId: string, status: 'verified' | 'rejected') {
    return this.request(`/admin/farmers/${farmerId}/verify`, {
      method: 'PATCH',
      body: { status },
    });
  }

  // Permanent Hardware Device Ban Management
  static banDevice(params: { userId?: string; deviceId?: string; fingerprint?: string; reason: string; notes?: string }) {
    return this.request('/admin/devices/ban', {
      method: 'POST',
      body: params,
    });
  }

  static getBannedDevices() {
    return this.request('/admin/devices/banned');
  }

  static unbanDevice(banId: string) {
    return this.request(`/admin/devices/unban/${banId}`, {
      method: 'POST',
    });
  }

  static purgeTestAccounts() {
    return this.request('/admin/purge-test-accounts', {
      method: 'POST',
    });
  }

  static adminGetPendingKYC() {
    return this.request('/admin/kyc/pending');
  }

  static adminReviewKYC(farmerId: string, decision: 'verified' | 'rejected', reason?: string) {
    return this.request(`/admin/farmers/${farmerId}/kyc`, {
      method: 'PATCH',
      body: { decision, reason },
    });
  }

  static getCategories() {
    return this.request<any[]>('/categories');
  }

  static getPublicSettings() {
    return this.request<Record<string, string | number>>('/settings/public');
  }

  static getAdminCategories() {
    return this.request<any[]>('/admin/categories');
  }

  static addCategory(name: string, emoji?: string, image?: string) {
    return this.request('/admin/categories', {
      method: 'POST',
      body: { name, emoji, image },
    });
  }

  static toggleCategoryActive(categoryId: string) {
    return this.request(`/admin/categories/${categoryId}/toggle`, {
      method: 'PATCH',
    });
  }

  static deleteCategory(categoryId: string) {
    return this.request(`/admin/categories/${categoryId}`, {
      method: 'DELETE',
    });
  }

  static getKillSwitch() {
    return this.request('/admin/kill-switch');
  }

  static toggleKillSwitch(feature: string, enabled: boolean) {
    return this.request('/admin/kill-switch', {
      method: 'PATCH',
      body: { feature, enabled },
    });
  }

  static getAuditLogs() {
    return this.request('/admin/audit-logs');
  }

  // Notifications APIs
  static getNotifications() {
    return this.request('/notifications');
  }

  static markNotificationRead(id: string) {
    return this.request(`/notifications/${id}/read`, {
      method: 'PATCH',
    });
  }

  static markAllNotificationsRead() {
    return this.request('/notifications/mark-all-read', {
      method: 'POST',
    });
  }

  static deleteNotification(id: string) {
    return this.request(`/notifications/${id}`, {
      method: 'DELETE',
    });
  }

  static registerDeviceToken(token: string, platform: 'web' | 'android' | 'ios' = 'web', deviceName?: string) {
    return this.request('/notifications/device-token', {
      method: 'POST',
      body: { token, platform, deviceName },
    });
  }

  static sendTestPush(title?: string, message?: string) {
    return this.request('/notifications/test-push', {
      method: 'POST',
      body: { title, message },
    });
  }

  // Payments & Payouts APIs
  // PhonePe Payment Gateway APIs
  static initiatePhonePePayment(data: {
    amount: number;
    orderId?: string;
    customerMobile?: string;
    redirectUrl?: string;
  }) {
    return this.request('/payments/phonepe/initiate', {
      method: 'POST',
      body: data,
    });
  }

  static getPhonePeStatus(merchantTransactionId: string) {
    return this.request(`/payments/phonepe/status/${merchantTransactionId}`);
  }

  // Paytm Payment Gateway APIs
  static initiatePaytmPayment(data: {
    amount: number;
    orderId?: string;
    customerMobile?: string;
  }) {
    return this.request('/payments/paytm/initiate', {
      method: 'POST',
      body: data,
    });
  }

  static getPaytmStatus(orderId: string) {
    return this.request(`/payments/paytm/status/${orderId}`);
  }

  // Google Pay APIs
  static initiateGPayPayment(data: {
    amount: number;
    orderId?: string;
    customerMobile?: string;
    customerName?: string;
    farmerUpiId?: string;
    farmerName?: string;
  }) {
    return this.request('/payments/gpay/initiate', {
      method: 'POST',
      body: data,
    });
  }

  static verifyGPayPayment(data: { orderId: string; txnRef?: string }) {
    return this.request('/payments/gpay/verify', {
      method: 'POST',
      body: data,
    });
  }

  static getFarmerPayouts(farmerId?: string) {
    return this.request('/payments/payouts', {
      params: farmerId ? { farmerId } : undefined,
    });
  }

  static getFarmerEarnings(farmerId: string) {
    return this.request(`/farmers/${farmerId}/earnings`);
  }

  static updateFarmerPayoutSettings(farmerId: string, data: {
    bankAccountName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    bankName?: string;
    upiId?: string;
  }) {
    return this.request(`/farmers/${farmerId}/payout-settings`, {
      method: 'PUT',
      body: data,
    });
  }

  static requestFarmerWithdrawal(farmerId: string, data: {
    amount: number;
    method?: 'upi' | 'bank_transfer';
    note?: string;
  }) {
    return this.request(`/farmers/${farmerId}/withdraw`, {
      method: 'POST',
      body: data,
    });
  }

  static submitFarmerKYC(farmerId: string, data: {
    documentType: string;
    documentNumber: string;
    documentUrl: string;
  }) {
    return this.request(`/farmers/${farmerId}/kyc`, {
      method: 'POST',
      body: data,
    });
  }

  static async getFarmerKYC(farmerId: string) {
    if (!this.hasToken()) return null;
    try {
      return await this.request(`/farmers/${farmerId}/kyc`);
    } catch {
      return null;
    }
  }

  static requestPayout(amount: number, upiOrBank: string) {
    return this.request('/payments/request-payout', {
      method: 'POST',
      body: { amount, upiOrBank },
    });
  }

  // Reviews APIs
  static createReview(data: { orderId?: string; farmerId?: string; rating: number; review: string }) {
    return this.request('/reviews', {
      method: 'POST',
      body: data,
    });
  }

  static getFarmerReviews(farmerId: string) {
    return this.request(`/reviews/farmer/${farmerId}`);
  }

  // Chat APIs
  static getConversations(search?: string) {
    return this.request('/chat/conversations', {
      params: search?.trim() ? { search: search.trim() } : undefined,
    });
  }

  static createConversation(farmerId: string, productId?: string) {
    return this.request('/chat/conversations', {
      method: 'POST',
      body: { farmerId, productId },
    });
  }

  static getMessages(
    conversationId: string,
    options?: { limit?: number; before?: string; after?: string; q?: string }
  ) {
    return this.request(`/chat/conversations/${conversationId}/messages`, {
      params: options,
      preserveEnvelope: true,
    });
  }

  static sendChatMessage(
    conversationId: string,
    message: string,
    options?: { clientMessageId?: string; replyToId?: string; attachmentIds?: string[] }
  ) {
    return this.request(`/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: {
        message,
        clientMessageId: options?.clientMessageId,
        replyToId: options?.replyToId,
        attachmentIds: options?.attachmentIds,
      },
    });
  }

  static editChatMessage(conversationId: string, messageId: string, message: string) {
    return this.request(`/chat/conversations/${conversationId}/messages/${messageId}`, {
      method: 'PATCH',
      body: { message },
    });
  }

  static deleteChatMessage(conversationId: string, messageId: string) {
    return this.request(`/chat/conversations/${conversationId}/messages/${messageId}`, {
      method: 'DELETE',
    });
  }

  static markConversationRead(conversationId: string) {
    return this.request(`/chat/conversations/${conversationId}/read`, {
      method: 'PATCH',
    });
  }

  static setConversationMuted(conversationId: string, muted: boolean) {
    return this.request(`/chat/conversations/${conversationId}/mute`, {
      method: 'PATCH',
      body: { muted },
    });
  }

  static resolveChatAttachmentUrl(rawUrl: string): string {
    if (!rawUrl) return '';
    if (/^https?:\/\//i.test(rawUrl) || rawUrl.startsWith('blob:')) return rawUrl;
    const apiBase = getApiBaseUrl();
    const originBase = apiBase.replace(/\/api\/v1$/, '');
    if (rawUrl.startsWith('/api/v1/')) {
      return `${originBase}${rawUrl}`;
    }
    return `${apiBase}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;
  }

  static uploadChatAttachment(
    conversationId: string,
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<any> {
    const MAX_BYTES = 10 * 1024 * 1024;
    if (file.size > MAX_BYTES) {
      return Promise.reject(new Error('Attachment size exceeds the 10 MB limit.'));
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const url = `${getApiBaseUrl()}/chat/conversations/${conversationId}/attachments`;
      xhr.open('POST', url, true);
      xhr.timeout = 45000;

      const token = this.getToken();
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status === 401) {
          this.clearToken();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('halder:auth-expired'));
          }
        }

        let parsed: any = null;
        try {
          parsed = JSON.parse(xhr.responseText || '{}');
        } catch {
          parsed = null;
        }

        if (xhr.status >= 200 && xhr.status < 300 && parsed?.success !== false) {
          onProgress?.(100);
          resolve(parsed?.data || parsed);
        } else {
          reject(
            new Error(
              parsed?.error?.message ||
                parsed?.message ||
                `Attachment upload failed (${xhr.status || 'network error'})`
            )
          );
        }
      };

      xhr.onerror = () => reject(new Error('Network error during attachment upload. Please retry.'));
      xhr.ontimeout = () => reject(new Error('Attachment upload timed out. Please retry.'));

      const formData = new FormData();
      formData.append('file', file);
      xhr.send(formData);
    });
  }

  static async fetchChatAttachmentBlob(rawUrl: string): Promise<Blob> {
    const resolvedUrl = this.resolveChatAttachmentUrl(rawUrl);
    const headers: Record<string, string> = {};
    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(resolvedUrl, { headers });
    if (res.status === 401) {
      this.clearToken();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('halder:auth-expired'));
      }
      throw new Error('Authentication required to view attachment.');
    }
    if (!res.ok) {
      let msg = `Failed to load attachment (${res.status})`;
      try {
        const data = await res.json();
        if (data?.error?.message) msg = data.error.message;
      } catch {}
      throw new Error(msg);
    }
    return res.blob();
  }

  // File Upload API
  static async uploadImages(files: File[]): Promise<{ urls: string[]; primaryUrl: string }> {
    const formData = new FormData();
    files.forEach((f) => formData.append('photos', f));

    const token = this.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const res = await fetch(`${BASE_URL}/upload/images`, {
      method: 'POST',
      headers,
      body: formData,
    });

    let data: any;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => ({ success: false, error: { message: 'Upload parsing error' } }));
    } else {
      const errText = await res.text().catch(() => '');
      data = { success: false, error: { message: errText || `Upload failed with status ${res.status}` } };
    }

    if (res.status === 401) {
      this.clearToken();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('halder:auth-expired'));
      }
    }

    if (!res.ok || data.success === false) {
      throw new Error(data.error?.message || 'Image upload failed');
    }

    return data.data;
  }

  // Agro-Weather & Advisory API (AI App Security Checklist - Point 1 & 7)
  static async getAgroWeather(city: string = 'Dehradun', lat?: number, lng?: number): Promise<any> {
    const params: Record<string, any> = { city };
    if (lat !== undefined && lng !== undefined) {
      params.lat = lat;
      params.lng = lng;
    }
    return this.request<any>('/weather/agro', {
      params,
    });
  }

  // Favorites API
  static async getFavorites(): Promise<any[]> {
    const res = await this.request<any>('/favorites');
    return Array.isArray(res) ? res : (res?.data || []);
  }

  static async addFavorite(productId: string): Promise<any> {
    return this.request<any>(`/favorites/${productId}`, {
      method: 'POST',
    });
  }

  static async removeFavorite(productId: string): Promise<any> {
    return this.request<any>(`/favorites/${productId}`, {
      method: 'DELETE',
    });
  }

  // Reports & Support Grievances API
  static async submitReport(data: {
    orderId?: string;
    productId?: string;
    reportedUserId?: string;
    category?: string;
    priority?: string;
    reason: string;
    description?: string;
    evidenceUrl?: string;
  }): Promise<any> {
    return this.request<any>('/reports', {
      method: 'POST',
      body: data,
    });
  }

  static async getMyReports(): Promise<any[]> {
    const res = await this.request<any>('/reports/my');
    return Array.isArray(res) ? res : (res?.data || []);
  }

  static async getAdminReports(params?: { status?: string; category?: string; priority?: string }): Promise<any[]> {
    const res = await this.request<any>('/reports', {
      params,
    });
    return Array.isArray(res) ? res : (res?.data || []);
  }

  static async updateReportStatus(
    id: string,
    updates: {
      status?: string;
      resolutionNotes?: string;
      resolutionReason?: string;
      assignedAdminId?: string;
    }
  ): Promise<any> {
    return this.request<any>(`/reports/${id}/status`, {
      method: 'PATCH',
      body: updates,
    });
  }

  // ==========================================
  // CUSTOMER PROFILE & ADDRESS MANAGEMENT API
  // ==========================================

  static async getCustomerProfile(): Promise<any> {
    if (!this.hasToken()) return null;
    try {
      const res = await this.request<any>('/customers/me');
      return res?.data !== undefined ? res.data : res;
    } catch {
      return null;
    }
  }

  static async updateCustomerProfile(data: {
    name?: string;
    phone?: string;
    bio?: string;
    dateOfBirth?: string;
    gender?: string;
  }): Promise<any> {
    const res = await this.request<any>('/customers/me', {
      method: 'PATCH',
      body: data,
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async uploadCustomerAvatar(avatar: string): Promise<any> {
    const res = await this.request<any>('/customers/me/avatar', {
      method: 'POST',
      body: { avatar },
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async removeCustomerAvatar(): Promise<any> {
    const res = await this.request<any>('/customers/me/avatar', {
      method: 'DELETE',
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async getCustomerAddresses(): Promise<any[]> {
    const res = await this.request<any>('/customers/me/addresses');
    return res?.data !== undefined ? res.data : (Array.isArray(res) ? res : []);
  }

  static async createCustomerAddress(data: {
    label?: string;
    name: string;
    phone: string;
    houseBuilding: string;
    streetLocality: string;
    city: string;
    state: string;
    postalCode: string;
    landmark?: string;
    isDefault?: boolean;
    latitude?: number;
    longitude?: number;
  }): Promise<any> {
    const res = await this.request<any>('/customers/me/addresses', {
      method: 'POST',
      body: data,
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async updateCustomerAddress(
    addressId: string,
    data: Partial<{
      label: string;
      name: string;
      phone: string;
      houseBuilding: string;
      streetLocality: string;
      city: string;
      state: string;
      postalCode: string;
      landmark: string;
      isDefault: boolean;
      latitude: number;
      longitude: number;
    }>
  ): Promise<any> {
    const res = await this.request<any>(`/customers/me/addresses/${addressId}`, {
      method: 'PUT',
      body: data,
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async deleteCustomerAddress(addressId: string): Promise<any> {
    const res = await this.request<any>(`/customers/me/addresses/${addressId}`, {
      method: 'DELETE',
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async setDefaultCustomerAddress(addressId: string): Promise<any> {
    const res = await this.request<any>(`/customers/me/addresses/${addressId}/default`, {
      method: 'PATCH',
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async getCustomerSettings(): Promise<any> {
    const res = await this.request<any>('/customers/me/settings');
    return res?.data !== undefined ? res.data : res;
  }

  static async updateCustomerSettings(settings: Record<string, boolean>): Promise<any> {
    const res = await this.request<any>('/customers/me/settings', {
      method: 'PATCH',
      body: settings,
    });
    return res?.data !== undefined ? res.data : res;
  }

  // ==========================================
  // AUTH & SECURITY CREDENTIALS API
  // ==========================================

  static async changePassword(currentPassword: string, newPassword: string): Promise<any> {
    const res = await this.request<any>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async deleteAccount(password?: string): Promise<any> {
    const res = await this.request<any>('/auth/delete-account', {
      method: 'POST',
      body: { password },
    });
    this.clearToken();
    return res?.data !== undefined ? res.data : res;
  }

  static async logout(): Promise<any> {
    try {
      await this.request<any>('/auth/logout', { method: 'POST' });
    } catch {}
    this.clearToken();
    return { success: true };
  }

  // ==========================================
  // FARMER PROFILE MANAGEMENT API
  // ==========================================

  static async getFarmerPrivateProfile(): Promise<any> {
    if (!this.hasToken()) return null;
    try {
      const res = await this.request<any>('/farmers/me/profile');
      return res?.data !== undefined ? res.data : res;
    } catch {
      return null;
    }
  }

  static async getFarmerPublicProfile(farmerProfileId: string): Promise<any> {
    const res = await this.request<any>(`/farmers/${farmerProfileId}/public`);
    return res?.data !== undefined ? res.data : res;
  }

  static async updateFarmerProfile(data: {
    name?: string;
    phone?: string;
    farmName?: string;
    description?: string;
    location?: string;
    city?: string;
    specialtyCrops?: string[];
    farmSizeAcres?: number;
    waterSource?: string;
    experienceYears?: number;
  }): Promise<any> {
    const res = await this.request<any>('/farmers/me/profile', {
      method: 'PATCH',
      body: data,
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async uploadFarmerAvatar(avatar: string): Promise<any> {
    const res = await this.request<any>('/farmers/me/avatar', {
      method: 'POST',
      body: { avatar },
    });
    return res?.data !== undefined ? res.data : res;
  }

  static async removeFarmerAvatar(): Promise<any> {
    const res = await this.request<any>('/farmers/me/avatar', {
      method: 'DELETE',
    });
    return res?.data !== undefined ? res.data : res;
  }

  // ==========================================
  // MODULE 2: FARM CROPS & BUSINESS INSIGHTS
  // ==========================================
  static async getFarmerCrops(farmerId: string): Promise<any[]> {
    return this.request<any[]>(`/farmers/${farmerId}/crops`);
  }

  static async addFarmerCrop(farmerId: string, cropData: any): Promise<any> {
    return this.request<any>(`/farmers/${farmerId}/crops`, {
      method: 'POST',
      body: cropData,
    });
  }

  static async updateFarmerCrop(cropId: string, cropData: any): Promise<any> {
    return this.request<any>(`/farmers/crops/${cropId}`, {
      method: 'PATCH',
      body: cropData,
    });
  }

  static async deleteFarmerCrop(cropId: string): Promise<any> {
    return this.request<any>(`/farmers/crops/${cropId}`, {
      method: 'DELETE',
    });
  }

  static async getFarmerBusinessInsights(farmerId: string): Promise<any> {
    return this.request<any>(`/farmers/${farmerId}/business-insights`);
  }

  // ==========================================
  // MODULE 4: MANDI INTELLIGENCE
  // ==========================================
  static async getMandiPrices(params?: { crop?: string; state?: string; district?: string }): Promise<any[]> {
    return this.request<any[]>('/mandi/prices', { params });
  }

  static exportMandiCsvUrl(): string {
    return `${BASE_URL}/mandi/export`;
  }

  static async getMandiAnalytics(): Promise<any> {
    return this.request<any>('/mandi/analytics');
  }

  static async getCropDemandIndicators(): Promise<any[]> {
    return this.request<any[]>('/mandi/demand');
  }

  static async estimateFarmerProfit(params: { crop: string; yieldKg: number; platformPrice: number }): Promise<any> {
    return this.request<any>('/mandi/estimate', {
      method: 'POST',
      body: params,
    });
  }

  static async createMandiPrice(data: any): Promise<any> {
    return this.request<any>('/mandi/prices', {
      method: 'POST',
      body: data,
    });
  }

  // ==========================================
  // MODULE 5: LOGISTICS ENGINE
  // ==========================================
  static async getDeliveryPartners(): Promise<any[]> {
    return this.request<any[]>('/logistics/partners');
  }

  static async getDeliveryTasks(params?: { status?: string; partner_id?: string }): Promise<any[]> {
    return this.request<any[]>('/logistics/tasks', { params });
  }

  static async getDeliveryTaskForOrder(orderId: string): Promise<any> {
    return this.request<any>(`/logistics/tasks/order/${orderId}`);
  }

  static async verifyDeliveryOtp(taskId: string, otp: string, notes?: string): Promise<any> {
    return this.request<any>(`/logistics/tasks/${taskId}/verify-otp`, {
      method: 'POST',
      body: { otp, notes },
    });
  }

  static async updateDeliveryTaskStatus(taskId: string, status: string, notes?: string): Promise<any> {
    return this.request<any>(`/logistics/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: { status, notes },
    });
  }

  static async assignDeliveryTask(data: { taskId: string; partnerId: string }): Promise<any> {
    return this.request<any>(`/logistics/tasks/${data.taskId}/assign`, {
      method: 'PATCH',
      body: { partnerId: data.partnerId },
    });
  }

  // ==========================================
  // MODULE 6: FINANCIAL ENGINE & SETTLEMENTS
  // ==========================================
  static async getFinancialDashboard(): Promise<any> {
    return this.request<any>('/finance/dashboard');
  }

  static async getFarmerEarningsBreakdown(farmerId: string): Promise<any> {
    return this.request<any>(`/finance/farmer-earnings/${farmerId}`);
  }

  static async requestWithdrawal(farmerId: string, amount: number, payoutMethod?: string, payoutAddress?: string): Promise<any> {
    return this.request<any>('/finance/withdraw', {
      method: 'POST',
      body: { farmerId, amount, payoutMethod, payoutAddress },
    });
  }

  static async getFinancialTransactions(params?: { limit?: number; type?: string }): Promise<any[]> {
    return this.request<any[]>('/finance/transactions', { params });
  }

  static async getFinancialSettings(): Promise<any> {
    return this.request<any>('/finance/settings');
  }

  static async updateFinancialSettings(settings: Record<string, string | number>): Promise<any> {
    return this.request<any>('/finance/settings', {
      method: 'PUT',
      body: { settings },
    });
  }

  static exportFinancialCsvUrl(): string {
    return `${BASE_URL}/finance/export`;
  }

  // ==========================================
  // MODULE 8: ADVANCED MARKETPLACE
  // ==========================================
  static async getB2BProfile(): Promise<any> {
    return this.request<any>('/advanced/b2b/profile');
  }

  static async registerB2BProfile(data: { company_name: string; gstin?: string; business_type: string; contact_person: string; email: string; phone: string; address: string }): Promise<any> {
    return this.request<any>('/advanced/b2b/profile', {
      method: 'POST',
      body: data,
    });
  }

  static async getWholesaleQuotations(params?: { farmer_id?: string; user_id?: string }): Promise<any[]> {
    return this.request<any[]>('/advanced/b2b/quotations', { params });
  }

  static async createWholesaleQuotation(data: { product_id: string; farmer_id: string; quantity: number; requested_price_per_unit: number; notes?: string }): Promise<any> {
    return this.request<any>('/advanced/b2b/quotations', {
      method: 'POST',
      body: data,
    });
  }

  static async updateWholesaleQuotationStatus(id: string, data: { status: string; farmer_counter_price?: number; notes?: string }): Promise<any> {
    return this.request<any>(`/advanced/b2b/quotations/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  static async getGroupBuys(): Promise<any[]> {
    return this.request<any[]>('/advanced/group-buys');
  }

  static async getMyGroupBuys(): Promise<any[]> {
    return this.request<any[]>('/advanced/group-buys/my');
  }

  static async createGroupBuy(data: {
    product_id: string;
    title: string;
    target_quantity: number;
    discounted_price: number;
    min_buyers_count?: number;
    duration_hours?: number;
  }): Promise<any> {
    return this.request<any>('/advanced/group-buys', {
      method: 'POST',
      body: data,
    });
  }

  static async joinGroupBuy(id: string, quantity: number): Promise<any> {
    return this.request<any>(`/advanced/group-buys/${id}/join`, {
      method: 'POST',
      body: { quantity },
    });
  }

  static async leaveGroupBuy(id: string): Promise<any> {
    return this.request<any>(`/advanced/group-buys/${id}/leave`, {
      method: 'POST',
    });
  }

  static async getScheduledProcurements(): Promise<any[]> {
    return this.request<any[]>('/advanced/procurements');
  }

  static async createScheduledProcurement(data: { product_id: string; quantity: number; unit?: string; frequency: string; delivery_time_slot?: string; delivery_address: string }): Promise<any> {
    return this.request<any>('/advanced/procurements', {
      method: 'POST',
      body: data,
    });
  }

  static async updateScheduledProcurement(id: string, data: { quantity?: number; frequency?: string; delivery_time_slot?: string; delivery_address?: string }): Promise<any> {
    return this.request<any>(`/advanced/procurements/${id}`, {
      method: 'PUT',
      body: data,
    });
  }

  static async updateScheduledProcurementStatus(id: string, status: string): Promise<any> {
    return this.request<any>(`/advanced/procurements/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
  }

  static async skipScheduledProcurement(id: string): Promise<any> {
    return this.request<any>(`/advanced/procurements/${id}/skip`, {
      method: 'POST',
    });
  }

  static async executeScheduledProcurement(id: string): Promise<any> {
    return this.request<any>(`/advanced/procurements/${id}/execute`, {
      method: 'POST',
    });
  }

  // ==========================================
  // AGRICULTURAL CLASSIFIEDS MARKETPLACE APIS
  // ==========================================

  // Product Stock & Ad Lifecycle (Modules 1 & 2)
  static async updateProductStock(productId: string, data: {
    action: 'increase' | 'reduce' | 'set' | 'mark_sold_out' | 'restore';
    amount?: number;
    newQuantity?: number;
    stockStatus?: string;
    minOrderQuantity?: number;
    reason?: string;
    harvestDate?: string;
  }): Promise<any> {
    return this.request(`/products/${productId}/stock`, {
      method: 'PATCH',
      body: data,
    });
  }

  static async getProductStockHistory(productId: string): Promise<any[]> {
    return this.request(`/products/${productId}/stock-history`);
  }

  static async updateProductStatus(productId: string, statusAction: 'pause' | 'resume' | 'mark_sold' | 'renew'): Promise<any> {
    return this.request(`/products/${productId}/status`, {
      method: 'PATCH',
      body: { statusAction },
    });
  }

  // Buyer Requirements Marketplace (Module 4)
  static async createRequirement(data: {
    productName: string;
    category?: string;
    categoryName?: string;
    quantity?: number;
    requiredQuantity?: number;
    unit?: string;
    targetPrice?: number;
    isNegotiable?: boolean;
    qualityGrade?: string;
    requiredDate?: string;
    location?: string;
    city?: string;
    district?: string;
    state?: string;
    village?: string;
    postalCode?: string;
    latitude?: number;
    longitude?: number;
    deliveryPreference?: 'pickup' | 'farmer_delivery' | 'flexible';
    instructions?: string;
  }): Promise<any> {
    return this.request('/requirements', {
      method: 'POST',
      body: {
        ...data,
        categoryName: data.categoryName || data.category,
        requiredQuantity: data.requiredQuantity || data.quantity || 1,
        location: data.location || [data.village, data.district || data.city, data.state].filter(Boolean).join(', ') || 'Local Mandi',
        requiredDate: data.requiredDate || new Date().toISOString().split('T')[0],
      },
    });
  }

  static async listRequirements(params?: {
    category?: string;
    city?: string;
    search?: string;
    status?: string;
    maxDistanceKm?: number;
    latitude?: number;
    longitude?: number;
    limit?: number;
  }): Promise<any[]> {
    return this.request('/requirements', {
      params,
    });
  }

  static async listMyRequirements(): Promise<any[]> {
    return this.request('/requirements/my');
  }

  static async listMyQuotations(): Promise<any[]> {
    return this.request('/requirements/quotations/my');
  }

  static async getRequirementById(id: string, coords?: { latitude?: number; longitude?: number }): Promise<any> {
    return this.request(`/requirements/${id}`, {
      params: coords,
    });
  }

  static async updateRequirementStatus(id: string, status: string): Promise<any> {
    return this.request(`/requirements/${id}/status`, {
      method: 'PATCH',
      body: { status },
    });
  }

  static async deleteRequirement(id: string): Promise<any> {
    return this.request(`/requirements/${id}`, {
      method: 'DELETE',
    });
  }

  static async submitRequirementQuotation(requirementId: string, data: {
    availableQuantity: number;
    proposedPrice: number;
    unit?: string;
    harvestAvailabilityDate?: string;
    deliveryMode?: 'pickup' | 'farmer_delivery';
    message?: string;
  }): Promise<any> {
    return this.request(`/requirements/${requirementId}/quotations`, {
      method: 'POST',
      body: data,
    });
  }

  static async listRequirementQuotations(requirementId: string): Promise<any[]> {
    return this.request(`/requirements/${requirementId}/quotations`);
  }

  static async respondToRequirementQuotation(quoteId: string, action: 'accept' | 'reject' | 'counter' | 'withdraw', counterPrice?: number): Promise<any> {
    return this.request(`/requirements/quotations/${quoteId}`, {
      method: 'PATCH',
      body: { action, counterPrice },
    });
  }

  // Bulk Price & Direct Negotiation Engine (Module 5)
  static async createOffer(data: {
    productId: string;
    proposedPrice: number;
    quantity: number;
    requiredDate?: string;
    deliveryPreference?: string;
    message?: string;
  }): Promise<any> {
    return this.request('/negotiations', {
      method: 'POST',
      body: data,
    });
  }

  static async listUserNegotiations(): Promise<any[]> {
    return this.request('/negotiations');
  }

  static async getNegotiationThreads(): Promise<any[]> {
    return this.listUserNegotiations();
  }

  static async getNegotiationById(id: string): Promise<any> {
    return this.request(`/negotiations/${id}`);
  }

  static async counterOffer(
    negotiationId: string,
    dataOrPrice: number | {
      proposedPrice: number;
      quantity?: number;
      message?: string;
    },
    optionalMsg?: string
  ): Promise<any> {
    const payload = typeof dataOrPrice === 'number'
      ? { proposedPrice: dataOrPrice, message: optionalMsg }
      : dataOrPrice;
    return this.request(`/negotiations/${negotiationId}/counter`, {
      method: 'POST',
      body: payload,
    });
  }

  static async acceptOffer(negotiationId: string): Promise<any> {
    return this.request(`/negotiations/${negotiationId}/accept`, {
      method: 'POST',
    });
  }

  static async rejectOffer(negotiationId: string, reasonOrMsg?: string): Promise<any> {
    return this.request(`/negotiations/${negotiationId}/reject`, {
      method: 'POST',
      body: reasonOrMsg ? { message: reasonOrMsg } : undefined,
    });
  }

  static async withdrawOffer(negotiationId: string): Promise<any> {
    return this.request(`/negotiations/${negotiationId}/withdraw`, {
      method: 'POST',
    });
  }

  static async getDealSummary(negotiationId: string): Promise<any> {
    return this.request(`/negotiations/${negotiationId}/deal-summary`);
  }

  static async getProductPriceSlabs(productId: string): Promise<any[]> {
    return this.request(`/negotiations/slabs/${productId}`);
  }

  // Farm Nearby Map (Module 6)
  static async getNearbyFarmers(params: {
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
    category?: string;
    verifiedOnly?: boolean;
    availableTodayOnly?: boolean;
    limit?: number;
  }): Promise<any[]> {
    return this.request('/map/nearby-farmers', {
      params,
    });
  }

  // Smart Alerts & Saved Searches (Module 11)
  static async createSavedSearch(data: {
    searchName?: string;
    productQuery?: string;
    query?: string;
    categoryName?: string;
    category?: string;
    city?: string;
    maxDistanceKm?: number;
    radiusKm?: number;
    minPrice?: number;
    maxPrice?: number;
    notificationFrequency?: 'instant' | 'daily';
  }): Promise<any> {
    const payload = {
      searchName: data.searchName || data.productQuery || data.query || 'Saved Search Alert',
      productQuery: data.productQuery ?? data.query,
      categoryName: data.categoryName ?? data.category,
      city: data.city,
      maxDistanceKm: data.maxDistanceKm ?? data.radiusKm,
      minPrice: data.minPrice,
      maxPrice: data.maxPrice,
      notificationFrequency: data.notificationFrequency || 'instant',
    };
    return this.request('/alerts/saved-searches', {
      method: 'POST',
      body: payload,
    });
  }

  static async listSavedSearches(): Promise<any[]> {
    return this.request('/alerts/saved-searches');
  }

  static async deleteSavedSearch(id: string): Promise<any> {
    return this.request(`/alerts/saved-searches/${id}`, {
      method: 'DELETE',
    });
  }

  static async toggleSavedSearch(id: string): Promise<any> {
    return this.request(`/alerts/saved-searches/${id}/toggle`, {
      method: 'PATCH',
    });
  }

  // Aliases for unified component consumption
  static async submitQuotation(requirementId: string, data: any): Promise<any> {
    return this.submitRequirementQuotation(requirementId, {
      availableQuantity: data.quantity ?? data.availableQuantity,
      proposedPrice: data.offeredPrice ?? data.proposedPrice,
      harvestAvailabilityDate: data.expectedDate ?? data.harvestAvailabilityDate,
      message: data.notes ?? data.message,
      deliveryMode: data.deliveryMode,
    });
  }

  static async acceptQuotation(quoteId: string): Promise<any> {
    return this.respondToRequirementQuotation(quoteId, 'accept');
  }

  static async listNegotiations(_params?: any): Promise<any> {
    const list = await this.listUserNegotiations();
    return { negotiations: list };
  }

  static async updateStock(productId: string, data: any): Promise<any> {
    const product = await this.updateProductStock(productId, {
      action: 'set',
      newQuantity: data.quantity,
      stockStatus: data.stockStatus,
      minOrderQuantity: data.minOrderQuantity,
      harvestDate: data.harvestDate,
      reason: data.reason,
    });
    return { product };
  }

  static async getStockHistory(productId: string): Promise<any> {
    const history = await this.getProductStockHistory(productId);
    return { history };
  }

  static async getBackendReady(): Promise<any> {
    return this.request<any>('/ready');
  }

  static async getAdminDbSnapshot(): Promise<any> {
    return this.request<any>('/admin/db-snapshot');
  }

  // Sponsored Banner Ads (Admin-managed custom ads)
  static async getSponsoredAds(
    placementOrParams?: 'home_top' | 'feed_inline' | { placement?: 'home_top' | 'feed_inline'; city?: string; category?: string }
  ): Promise<any[]> {
    const params =
      typeof placementOrParams === 'string'
        ? { placement: placementOrParams }
        : placementOrParams;
    const res = await this.request<any>('/sponsored-ads', { params });
    return Array.isArray(res) ? res : [];
  }

  static async trackSponsoredAdImpression(id: string): Promise<void> {
    await this.request<any>(`/sponsored-ads/${id}/impression`, { method: 'POST' }).catch(() => {});
  }

  static async trackSponsoredAdClick(id: string): Promise<void> {
    await this.request<any>(`/sponsored-ads/${id}/click`, { method: 'POST' }).catch(() => {});
  }

  static async getAdminSponsoredAds(): Promise<any[]> {
    const res = await this.request<any>('/sponsored-ads/admin');
    return Array.isArray(res) ? res : [];
  }

  static async createSponsoredAd(data: {
    title: string;
    sponsorName?: string;
    description?: string;
    imageUrl: string;
    ctaLabel?: string;
    targetUrl?: string;
    phone?: string;
    whatsappPhone?: string;
    city?: string;
    category?: string;
    priority?: number;
    placement: 'home_top' | 'feed_inline';
    startDate?: string | null;
    endDate?: string | null;
    isActive?: boolean;
  }): Promise<any> {
    return this.request<any>('/sponsored-ads', {
      method: 'POST',
      body: data,
    });
  }

  static async updateSponsoredAd(id: string, updates: Record<string, any>): Promise<any> {
    return this.request<any>(`/sponsored-ads/${id}`, {
      method: 'PATCH',
      body: updates,
    });
  }

  static async deleteSponsoredAd(id: string): Promise<any> {
    return this.request<any>(`/sponsored-ads/${id}`, {
      method: 'DELETE',
    });
  }
}


