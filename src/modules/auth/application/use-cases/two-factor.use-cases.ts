import { BadRequestException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserOrmEntity } from '../../infrastructure/database/user.entity';
import { buildOtpAuthUrl, generateTotpSecret, verifyTotpToken } from '../services/totp.service';

@Injectable()
export class TwoFactorUseCases {
  constructor(private readonly dataSource: DataSource) {}

  async getStatus(userId: string) {
    const user = await this.dataSource.getRepository(UserOrmEntity).findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    return {
      enabled: Boolean(user.twoFactorEnabled),
      hasPendingSecret: Boolean(user.twoFactorSecret && !user.twoFactorEnabled),
      verifiedAt: user.twoFactorVerifiedAt ?? null,
    };
  }

  async setup(userId: string) {
    const repo = this.dataSource.getRepository(UserOrmEntity);
    const user = await repo.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    if (user.twoFactorEnabled) {
      throw new BadRequestException('Tài khoản đã bật 2FA. Hãy tắt trước nếu muốn tạo khóa mới.');
    }

    const secret = generateTotpSecret();
    user.twoFactorSecret = secret;
    user.twoFactorEnabled = false;
    await repo.save(user);

    const accountLabel = user.username || user.email;
    return {
      secret,
      otpauthUrl: buildOtpAuthUrl(accountLabel, secret),
      issuer: 'D-CARE Pro',
      accountLabel,
    };
  }

  async enable(userId: string, code: string) {
    const repo = this.dataSource.getRepository(UserOrmEntity);
    const user = await repo.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    if (!user.twoFactorSecret) {
      throw new BadRequestException('Chưa khởi tạo khóa 2FA. Vui lòng tạo mã QR trước.');
    }

    if (!verifyTotpToken(user.twoFactorSecret, code)) {
      throw new UnauthorizedException('Mã 6 số không đúng hoặc đã hết hiệu lực (30s). Vui lòng thử lại.');
    }

    user.twoFactorEnabled = true;
    user.twoFactorVerifiedAt = new Date();
    await repo.save(user);

    return {
      enabled: true,
      verifiedAt: user.twoFactorVerifiedAt,
      message: 'Đã bật xác thực 2 lớp (2FA) thành công',
    };
  }

  async disable(userId: string, code: string) {
    const repo = this.dataSource.getRepository(UserOrmEntity);
    const user = await repo.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Không tìm thấy tài khoản');
    if (!user.twoFactorEnabled || !user.twoFactorSecret) {
      throw new BadRequestException('Tài khoản chưa bật xác thực 2 lớp');
    }

    if (!verifyTotpToken(user.twoFactorSecret, code)) {
      throw new UnauthorizedException('Mã 6 số xác nhận tắt 2FA không đúng');
    }

    user.twoFactorEnabled = false;
    user.twoFactorSecret = null;
    user.twoFactorVerifiedAt = null;
    await repo.save(user);

    return {
      enabled: false,
      message: 'Đã tắt xác thực 2 lớp (2FA)',
    };
  }
}
