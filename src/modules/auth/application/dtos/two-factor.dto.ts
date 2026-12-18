import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches } from 'class-validator';

export class TwoFactorVerifyDto {
  @ApiProperty({ example: '123456', description: 'Mã OTP 6 số từ ứng dụng Authenticator' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã xác thực 6 số' })
  @Matches(/^\d{6}$/, { message: 'Mã xác thực 2FA phải gồm đúng 6 chữ số' })
  code: string;
}
