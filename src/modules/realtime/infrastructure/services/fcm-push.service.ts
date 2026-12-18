import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface PushDispatchResult {
  enabled: boolean;
  sent: number;
  failed: number;
  reason?: string;
}

/**
 * Gửi Firebase Cloud Messaging (HTTP v1) hoàn toàn tự chủ bằng Web Crypto/Node crypto,
 * tự kích hoạt khi cấu hình FIREBASE_SERVICE_ACCOUNT_JSON trong .env.
 * Khi chưa có Firebase key sẽ bỏ qua an toàn, không làm lỗi luồng chat/telehealth.
 */
@Injectable()
export class FcmPushService {
  private readonly logger = new Logger(FcmPushService.name);
  private cachedToken: { token: string; expiresAt: number } | null = null;

  private loadServiceAccount(): ServiceAccount | null {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (!raw) return null;
    try {
      const json = raw.startsWith('{')
        ? raw
        : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(json) as ServiceAccount;
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        return null;
      }
      return parsed;
    } catch {
      this.logger.warn('FIREBASE_SERVICE_ACCOUNT_JSON không hợp lệ — bỏ qua FCM.');
      return null;
    }
  }

  getStatus(): { fcmConfigured: boolean } {
    return { fcmConfigured: !!this.loadServiceAccount() };
  }

  private async getAccessToken(account: ServiceAccount): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    if (this.cachedToken && this.cachedToken.expiresAt > nowSec + 60) {
      return this.cachedToken.token;
    }
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const tokenUri = account.token_uri || 'https://oauth2.googleapis.com/token';
    const claim = Buffer.from(
      JSON.stringify({
        iss: account.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: tokenUri,
        iat: nowSec,
        exp: nowSec + 3600,
      }),
    ).toString('base64url');
    const unsigned = `${header}.${claim}`;
    const signature = crypto
      .createSign('RSA-SHA256')
      .update(unsigned)
      .sign(account.private_key, 'base64url');
    const assertion = `${unsigned}.${signature}`;

    const res = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
    if (!res.ok) {
      throw new Error(`FCM OAuth2 HTTP ${res.status}`);
    }
    const data = (await res.json()) as { access_token: string; expires_in?: number };
    this.cachedToken = {
      token: data.access_token,
      expiresAt: nowSec + (data.expires_in ?? 3500),
    };
    return data.access_token;
  }

  async sendToTokens(
    tokens: string[],
    payload: { title: string; body: string; data?: Record<string, string> },
  ): Promise<PushDispatchResult> {
    const uniqueTokens = [...new Set(tokens.filter(Boolean))];
    if (!uniqueTokens.length) {
      return { enabled: !!this.loadServiceAccount(), sent: 0, failed: 0, reason: 'NO_TOKENS' };
    }
    const account = this.loadServiceAccount();
    if (!account) {
      return { enabled: false, sent: 0, failed: 0, reason: 'FCM_NOT_CONFIGURED' };
    }
    try {
      const accessToken = await this.getAccessToken(account);
      const endpoint = `https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`;
      let sent = 0;
      let failed = 0;
      await Promise.all(
        uniqueTokens.map(async (token) => {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token,
                notification: { title: payload.title, body: payload.body },
                data: payload.data ?? {},
              },
            }),
          });
          if (res.ok) sent += 1;
          else failed += 1;
        }),
      );
      return { enabled: true, sent, failed };
    } catch (err) {
      this.logger.warn(`Gửi FCM thất bại: ${(err as Error).message}`);
      return { enabled: true, sent: 0, failed: uniqueTokens.length, reason: (err as Error).message };
    }
  }
}
