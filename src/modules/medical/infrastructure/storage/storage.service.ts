import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Minio from 'minio';

/** Hạn link tải tài liệu y tế (giây): đủ để mở xem, hết hạn thì phải xin link mới (kiểm quyền lại). */
export const PRIVATE_LINK_TTL_SECONDS = 5 * 60;

export interface UploadedFile {
  buffer: Buffer;
  originalname: string;
  size: number;
  mimetype: string;
}

@Injectable()
export class StorageService implements OnModuleInit {
  private minioClient: Minio.Client;
  private bucketName: string;
  /** Bucket riêng tư: tài liệu y tế, chỉ mở qua presigned URL */
  private privateBucketName: string;

  constructor(private readonly configService: ConfigService) {
    const endPoint =
      this.configService.get<string>('MINIO_ENDPOINT') || 'localhost';
    const port = Number(this.configService.get('MINIO_PORT')) || 9000;
    const useSSL = this.configService.get('MINIO_USE_SSL') === 'true';
    const accessKey =
      this.configService.get<string>('MINIO_ACCESS_KEY') || 'minio_admin';
    const secretKey =
      this.configService.get<string>('MINIO_SECRET_KEY') || 'minio_password';
    this.bucketName =
      this.configService.get<string>('MINIO_BUCKET_NAME') || 'his-dao-care';
    this.privateBucketName =
      this.configService.get<string>('MINIO_PRIVATE_BUCKET_NAME') ||
      `${this.bucketName}-private`;

    this.minioClient = new Minio.Client({
      endPoint,
      port,
      useSSL,
      accessKey,
      secretKey,
    });
  }

  async onModuleInit() {
    try {
      const exists = await this.minioClient.bucketExists(this.bucketName);
      if (!exists) {
        await this.minioClient.makeBucket(this.bucketName);

        // Make the bucket public for reading files
        const policy = {
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { AWS: ['*'] },
              Action: ['s3:GetObject'],
              Resource: [`arn:aws:s3:::${this.bucketName}/*`],
            },
          ],
        };
        await this.minioClient.setBucketPolicy(
          this.bucketName,
          JSON.stringify(policy),
        );
        console.log(
          `Minio bucket "${this.bucketName}" created and configured with public read policy.`,
        );
      } else {
        console.log(`Minio bucket "${this.bucketName}" already exists.`);
      }
    } catch (error) {
      console.error('Minio bucket initialization failed:', error);
    }
    await this.ensurePrivateBucket();
  }

  /** Tạo bucket riêng tư nếu chưa có. KHÔNG gắn policy công khai (mặc định MinIO là riêng tư). */
  private async ensurePrivateBucket() {
    try {
      if (!(await this.minioClient.bucketExists(this.privateBucketName))) {
        await this.minioClient.makeBucket(this.privateBucketName);
        console.log(
          `Minio private bucket "${this.privateBucketName}" created (no public policy).`,
        );
      }
    } catch (error) {
      console.error('Minio private bucket initialization failed:', error);
    }
  }

  /** Lưu tài liệu y tế vào bucket riêng tư; trả về khoá đối tượng (không phải URL công khai). */
  async putPrivateObject(
    key: string,
    content: Buffer,
    contentType: string,
  ): Promise<string> {
    await this.minioClient.putObject(
      this.privateBucketName,
      key,
      content,
      content.length,
      {
        'Content-Type': contentType,
      },
    );
    return key;
  }

  /** Xoá tài liệu ở bucket riêng tư (khi người dùng gỡ tệp đính kèm). */
  async removePrivateObject(key: string): Promise<void> {
    await this.minioClient.removeObject(this.privateBucketName, key);
  }

  /** Link tải tạm (ký bằng khoá MinIO), hết hạn sau ttlSeconds. Gọi SAU khi đã kiểm quyền người xem. */
  presignedGetUrl(
    key: string,
    ttlSeconds = PRIVATE_LINK_TTL_SECONDS,
  ): Promise<string> {
    return this.minioClient.presignedGetObject(
      this.privateBucketName,
      key,
      ttlSeconds,
    );
  }

  async uploadFile(
    file: UploadedFile,
    folder = 'specialties',
  ): Promise<string> {
    const fileExtension = file.originalname.split('.').pop() || 'png';
    const fileName = `${folder}/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${fileExtension}`;

    await this.minioClient.putObject(
      this.bucketName,
      fileName,
      file.buffer,
      file.size,
      {
        'Content-Type': file.mimetype,
      },
    );

    const endPoint =
      this.configService.get<string>('MINIO_ENDPOINT') || 'localhost';
    const port = this.configService.get('MINIO_PORT');
    const useSSL = this.configService.get('MINIO_USE_SSL') === 'true';
    const protocol = useSSL ? 'https' : 'http';
    const portString = port ? `:${port}` : '';

    return `${protocol}://${endPoint}${portString}/${this.bucketName}/${fileName}`;
  }
}
