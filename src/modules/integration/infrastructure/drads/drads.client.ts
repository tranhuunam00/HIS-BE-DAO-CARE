import {
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  DRADS_HEADERS,
  DRADS_PATHS,
  DRADS_REQUEST_TIMEOUT_MS,
  INTEGRATION_MESSAGES,
} from '../../domain/integration.constants';
import { signRequest } from './drads-signature';

export interface DradsReadSessionRequest {
  order: {
    externalOrderId: string;
    accessionNo: string;
    serviceCode: string;
    serviceName: string;
    templateServiceCode: string;
    examPartCode: string;
    indication: string | null;
    orderedAt: string;
  };
  patient: {
    externalPatientId: string;
    fullName: string;
    gender: string;
    dob: string | null;
    nationalId: string | null;
    phone?: string | null;
  };
  staff: {
    externalUserCode: string;
    fullName: string;
    role: string;
    academicTitle: string | null;
    degree: string | null;
  };
  /** Cơ sở D-CARE nơi chỉ định (header phiếu) */
  facility?: {
    name: string | null;
    address: string | null;
    phone: string | null;
  } | null;
}

export interface DradsReadSessionResponse {
  caseId: number;
  status: string | null;
  statusLabel: string | null;
  launchUrl: string;
  expiresAt: string;
}

export interface DradsCaseResult {
  version: number;
  findingsText: string;
  conclusion: string;
  recommendation: string;
  doctor: {
    fullName: string;
    academicTitle: string;
    degree: string;
    externalUserCode: string | null;
  } | null;
  approvedAt: string | null;
  /** Tệp đính kèm theo phiên bản (phiếu PDF); D-RADS cũ không gửi */
  attachments?: DradsResultAttachment[];
}

export interface DradsResultAttachment {
  kind: string;
  version: number;
  contentType: string;
  sha256: string;
  byteSize: number;
  /** Đường dẫn trên máy chủ D-RADS (có ?version=) */
  path: string;
}

export interface DradsCaseState {
  externalOrderId: string;
  caseId: number;
  status: string | null;
  statusLabel: string | null;
  result?: DradsCaseResult | null;
}

export interface DradsCatalog {
  templateServices: Array<{
    code: string;
    name: string;
    examParts: Array<{ code: string; name: string }>;
  }>;
}

/** Gọi API đối tác của D-RADS (ký HMAC). Phần mềm riêng: chỉ biết URL + khoá trong .env. */
@Injectable()
export class DradsClient {
  private get config() {
    const baseUrl = (process.env.DRADS_API_URL || '').replace(/\/+$/, '');
    const partnerId = process.env.DRADS_PARTNER_ID || '';
    const secret = process.env.DRADS_API_SECRET || '';
    return {
      baseUrl,
      partnerId,
      secret,
      ok: !!(baseUrl && partnerId && secret),
    };
  }

  isConfigured(): boolean {
    return this.config.ok;
  }

  openReadSession(body: DradsReadSessionRequest) {
    return this.request<DradsReadSessionResponse>(
      'POST',
      DRADS_PATHS.READ_SESSIONS,
      body,
    );
  }

  getCatalog() {
    return this.request<DradsCatalog>('GET', DRADS_PATHS.CATALOG);
  }

  getCase(externalOrderId: string) {
    return this.request<DradsCaseState>(
      'GET',
      DRADS_PATHS.CASE(externalOrderId),
    );
  }

  cancelCase(externalOrderId: string, reason: string) {
    return this.request<DradsCaseState>(
      'POST',
      DRADS_PATHS.CANCEL(externalOrderId),
      { reason },
    );
  }

  /**
   * Tải tệp đính kèm (phiếu PDF) theo đường dẫn D-RADS báo. Chữ ký HMAC tính trên phần path
   * không kèm query (giống cách D-RADS kiểm).
   */
  async download(pathWithQuery: string): Promise<Buffer> {
    const { baseUrl, partnerId, secret, ok } = this.config;
    if (!ok)
      throw new ServiceUnavailableException(
        INTEGRATION_MESSAGES.NOT_CONFIGURED,
      );
    const timestamp = String(Date.now());
    const signPath = pathWithQuery.split('?')[0];
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${pathWithQuery}`, {
        method: 'GET',
        headers: {
          [DRADS_HEADERS.PARTNER_ID]: partnerId,
          [DRADS_HEADERS.TIMESTAMP]: timestamp,
          [DRADS_HEADERS.SIGNATURE]: signRequest(
            secret,
            timestamp,
            'GET',
            signPath,
            '',
          ),
        },
        signal: AbortSignal.timeout(DRADS_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(INTEGRATION_MESSAGES.UNREACHABLE);
    }
    if (!res.ok)
      throw new HttpException(
        `D-RADS: tải tệp lỗi HTTP ${res.status}`,
        res.status >= 500 ? HttpStatus.SERVICE_UNAVAILABLE : res.status,
      );
    return Buffer.from(await res.arrayBuffer());
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    payload?: unknown,
  ): Promise<T> {
    const { baseUrl, partnerId, secret, ok } = this.config;
    if (!ok)
      throw new ServiceUnavailableException(
        INTEGRATION_MESSAGES.NOT_CONFIGURED,
      );
    const body = payload === undefined ? '' : JSON.stringify(payload);
    const timestamp = String(Date.now());
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          [DRADS_HEADERS.PARTNER_ID]: partnerId,
          [DRADS_HEADERS.TIMESTAMP]: timestamp,
          [DRADS_HEADERS.SIGNATURE]: signRequest(
            secret,
            timestamp,
            method,
            path,
            body,
          ),
        },
        body: method === 'GET' ? undefined : body,
        signal: AbortSignal.timeout(DRADS_REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(INTEGRATION_MESSAGES.UNREACHABLE);
    }
    const json = (await res.json().catch(() => null)) as {
      data?: T;
      message?: unknown;
      code?: string;
    } | null;
    if (!res.ok) {
      const msg =
        typeof json?.message === 'string'
          ? json.message
          : INTEGRATION_MESSAGES.UNREACHABLE;
      // Lỗi nghiệp vụ D-RADS (403/404/409/422) trả nguyên cho người dùng; lỗi máy chủ -> 503
      const status =
        res.status >= 500 ? HttpStatus.SERVICE_UNAVAILABLE : res.status;
      throw new HttpException(
        { statusCode: status, message: `D-RADS: ${msg}`, code: json?.code },
        status,
      );
    }
    // D-RADS bọc kết quả trong { success, data }
    return (json?.data ?? json) as T;
  }
}
