import { Injectable, UnauthorizedException, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { IUserRepositoryToken } from '../../domain/repositories/user.repository.interface';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { UserOrmEntity } from '../../infrastructure/database/user.entity';
import { verifyTotpToken } from '../services/totp.service';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { LoginDto } from '../dtos/login.dto';
import { TokenResponseDto } from '../dtos/token-response.dto';
import {
  DEFAULT_FAILED_LOGIN_LIMIT,
  PASSWORD_HASH_ROUNDS,
  STAFF_EMAIL_LOGIN_DISABLED_MESSAGE,
} from '../../domain/constants/auth.constants';
import { isEmailIdentity, isStaffAccount } from './staff-account.helper';
import * as bcrypt from 'bcrypt';

@Injectable()
export class LoginUseCase {
  constructor(
    @Inject(IUserRepositoryToken)
    private readonly userRepository: IUserRepository,
    private readonly jwtService: JwtService,
    private readonly dataSource: DataSource
  ) {}

  async execute(dto: LoginDto, clientIp?: string): Promise<TokenResponseDto> {
    const user = await this.userRepository.findByLoginIdentity(dto.email);
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    if (!user.isActive || user.lockedAt) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị vô hiệu hóa');
    }

    const staff = await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ userId: user.id });
    if (staff && !staff.isActive) {
      throw new UnauthorizedException('Tài khoản/Nhân sự đã bị khóa hoặc không còn hoạt động');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      const limit = user.failedLoginLimit ?? DEFAULT_FAILED_LOGIN_LIMIT;
      await this.userRepository.save(user.recordFailedLogin(limit));
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    // Nhân viên chỉ đăng nhập bằng tên đăng nhập (báo sau khi đúng mật khẩu để không lộ email nhân viên)
    if (isEmailIdentity(dto.email) && (await isStaffAccount(this.dataSource.manager, user.roleId))) {
      throw new UnauthorizedException(STAFF_EMAIL_LOGIN_DISABLED_MESSAGE);
    }

    // Kiểm tra xác thực 2 lớp (TOTP) nếu tài khoản đã kích hoạt
    const authUserRow = await this.dataSource.getRepository(UserOrmEntity).findOneBy({ id: user.id });
    if (authUserRow?.twoFactorEnabled && authUserRow.twoFactorSecret) {
      if (!dto.totpCode?.trim()) {
        throw new UnauthorizedException({
          message: 'Tài khoản đang bật xác thực 2 lớp (2FA). Vui lòng nhập mã 6 số từ ứng dụng Authenticator.',
          requiresTwoFactor: true,
        });
      }
      if (!verifyTotpToken(authUserRow.twoFactorSecret, dto.totpCode)) {
        throw new UnauthorizedException({
          message: 'Mã xác thực 2FA không chính xác hoặc đã hết hiệu lực.',
          requiresTwoFactor: true,
        });
      }
      await this.dataSource.getRepository(UserOrmEntity).update(user.id, {
        twoFactorVerifiedAt: new Date(),
      });
    }

    const activeBranchId = user.defaultBranchId ?? user.branchScopeIds[0] ?? null;
    const payload = {
      sub: user.id,
      email: user.email,
      username: user.username,
      roleId: user.roleId,
      activeBranchId,
      branchScopeMode: user.branchScopeMode,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      expiresIn: '15m',
    });

    const refreshToken = await this.jwtService.signAsync(payload, {
      expiresIn: '7d',
    });

    const refreshTokenHash = await bcrypt.hash(refreshToken, PASSWORD_HASH_ROUNDS);
    const updatedUser = user.resetFailedLoginCount().updateRefreshToken(refreshTokenHash);
    await this.userRepository.save(updatedUser);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        roleId: user.roleId,
        defaultBranchId: user.defaultBranchId,
        activeBranchId,
        branchScopeMode: user.branchScopeMode,
        branchScopeIds: user.branchScopeIds,
        bypassIpRestriction: user.bypassIpRestriction,
      },
    };
  }
}
