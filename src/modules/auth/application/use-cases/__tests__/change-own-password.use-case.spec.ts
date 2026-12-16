/* eslint-disable @typescript-eslint/require-await */
import * as bcrypt from 'bcrypt';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ChangeOwnPasswordUseCase } from '../change-own-password.use-case';
import { User } from '../../../domain/entities/user.entity';

describe('ChangeOwnPasswordUseCase', () => {
  const OLD = 'Old@123456';
  let saved: User | null;
  let user: User;
  const repo = {
    findById: jest.fn(async () => user),
    save: jest.fn(async (u: User) => {
      saved = u;
      return u;
    }),
  };
  const useCase = new ChangeOwnPasswordUseCase(repo as never);

  beforeEach(() => {
    saved = null;
    user = User.create(
      'u1',
      'bs@dcare.vn',
      'bs.ha',
      bcrypt.hashSync(OLD, 4),
      'role',
    );
  });

  it('đổi khi mật khẩu hiện tại đúng', async () => {
    await useCase.execute('u1', OLD, 'New@123456');
    expect(await bcrypt.compare('New@123456', saved!.passwordHash)).toBe(true);
  });

  it('sai mật khẩu hiện tại → 401, không lưu', async () => {
    await expect(
      useCase.execute('u1', 'wrong', 'New@123456'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(saved).toBeNull();
  });

  it('mật khẩu mới trùng cũ → 400', async () => {
    await expect(useCase.execute('u1', OLD, OLD)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
