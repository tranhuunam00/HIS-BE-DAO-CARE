import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PATIENT_GENDER } from '../../../../common/constants/workflow.constants';
import { EMAIL_CODE_PATTERN } from './email-code.dto';

export const VN_MOBILE_PATTERN = /^0\d{9}$/;

/** Bệnh nhân tự đăng ký tài khoản app bằng email (mã 6 số) + mật khẩu; tạm ẩn SĐT khi chưa có OTP SMS. */
export class PatientRegisterDto {
  @ApiProperty({ example: 'Nguyễn Văn An' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên' })
  @MaxLength(120)
  fullName: string;

  @ApiPropertyOptional({ example: '0912345678', description: 'Số điện thoại 10 số (tùy chọn khi đăng ký bằng email)' })
  @IsOptional()
  @IsString()
  @Matches(VN_MOBILE_PATTERN, { message: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0' })
  phone?: string;

  @ApiProperty({ example: 'nguyenvan.an@gmail.com', description: 'Email nhận mã xác thực; dùng để đăng nhập và lấy lại mật khẩu' })
  @IsEmail({}, { message: 'Email không hợp lệ' })
  @MaxLength(200)
  email: string;

  @ApiProperty({ example: '123456', description: 'Mã 6 số gửi tới email (POST /auth/email-codes, purpose REGISTER)' })
  @Matches(EMAIL_CODE_PATTERN, { message: 'Mã xác thực gồm 6 chữ số' })
  emailCode: string;

  @ApiProperty({ minLength: 6 })
  @IsString()
  @MinLength(6, { message: 'Mật khẩu phải dài tối thiểu 6 ký tự' })
  @MaxLength(72)
  password: string;

  @ApiPropertyOptional({ example: '1990-05-15' })
  @IsOptional()
  @IsDateString({}, { message: 'Ngày sinh không hợp lệ' })
  dob?: string;

  @ApiPropertyOptional({ enum: Object.values(PATIENT_GENDER) })
  @IsOptional()
  @IsIn(Object.values(PATIENT_GENDER))
  gender?: string;
}
