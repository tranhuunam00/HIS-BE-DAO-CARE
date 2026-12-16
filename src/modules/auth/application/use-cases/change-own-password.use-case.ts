import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { IUserRepositoryToken } from '../../domain/repositories/user.repository.interface';
import type { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { PASSWORD_HASH_ROUNDS } from '../../domain/constants/auth.constants';

export const CHANGE_PASSWORD_MESSAGES = {
  USER_NOT_FOUND: 'Không tìm thấy tài khoản',
  WRONG_CURRENT: 'Mật khẩu hiện tại không đúng',
  SAME_AS_OLD: 'Mật khẩu mới phải khác mật khẩu hiện tại',
} as const;

/** Người dùng tự đổi mật khẩu (nhân viên, bệnh nhân): phải nhập đúng mật khẩu hiện tại. */
@Injectable()
export class ChangeOwnPasswordUseCase {
  constructor(
    @Inject(IUserRepositoryToken)
    private readonly userRepository: IUserRepository,
  ) {}

  async execute(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (!user)
      throw new NotFoundException(CHANGE_PASSWORD_MESSAGES.USER_NOT_FOUND);
    if (!(await bcrypt.compare(currentPassword, user.passwordHash)))
      throw new UnauthorizedException(CHANGE_PASSWORD_MESSAGES.WRONG_CURRENT);
    if (currentPassword === newPassword)
      throw new BadRequestException(CHANGE_PASSWORD_MESSAGES.SAME_AS_OLD);
    const hash = await bcrypt.hash(newPassword, PASSWORD_HASH_ROUNDS);
    await this.userRepository.save(user.changePassword(hash));
  }
}
