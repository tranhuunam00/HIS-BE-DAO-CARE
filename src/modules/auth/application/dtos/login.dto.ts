import { IsString, IsNotEmpty, MinLength, IsOptional, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'admin@hisdaocare.com', description: 'Tên đăng nhập hoặc Email của người dùng' })
  @IsString({ message: 'Tên đăng nhập hoặc Email không hợp lệ' })
  @IsNotEmpty({ message: 'Tên đăng nhập hoặc Email không được để trống' })
  email: string;

  @ApiProperty({ example: 'Admin@HIS2026!', description: 'Mật khẩu đăng nhập' })
  @IsNotEmpty({ message: 'Mật khẩu không được để trống' })
  @MinLength(6, { message: 'Mật khẩu phải dài tối thiểu 6 ký tự' })
  password: string;

  @ApiProperty({ required: false, example: '123456', description: 'Mã xác thực 2FA 6 số (bắt buộc nếu tài khoản đã bật 2FA)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Mã 2FA phải gồm 6 chữ số' })
  totpCode?: string;
}
