import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { EMAIL_CODE_PURPOSE } from '../../domain/constants/auth.constants';

export const EMAIL_CODE_PATTERN = /^\d{6}$/;

export class RequestEmailCodeDto {
  @ApiProperty({ example: 'nguyenvan.an@gmail.com' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(200)
  email: string;

  @ApiProperty({ enum: Object.values(EMAIL_CODE_PURPOSE) })
  @IsIn(Object.values(EMAIL_CODE_PURPOSE))
  purpose: typeof EMAIL_CODE_PURPOSE[keyof typeof EMAIL_CODE_PURPOSE];
}

export class ResetPasswordWithCodeDto {
  @ApiProperty({ example: 'nguyenvan.an@gmail.com' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(200)
  email: string;

  @ApiProperty({ example: '123456', description: 'Mã 6 số nhận qua email' })
  @Matches(EMAIL_CODE_PATTERN, { message: 'Mã xác thực gồm 6 chữ số' })
  code: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải dài tối thiểu 6 ký tự' })
  @MaxLength(72)
  newPassword: string;
}

export class EmailCodeMessageDto {
  @ApiProperty()
  message: string;
}
