import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { PATIENT_GENDER } from '../../../../common/constants/workflow.constants';

export const VN_MOBILE_PATTERN = /^0\d{9}$/;

/** Bệnh nhân tự đăng ký tài khoản app bằng số điện thoại + mật khẩu. */
export class PatientRegisterDto {
  @ApiProperty({ example: 'Nguyễn Văn An' })
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập họ tên' })
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ example: '0912345678', description: 'Số điện thoại 10 số, dùng làm tên đăng nhập' })
  @IsString()
  @Matches(VN_MOBILE_PATTERN, { message: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng 0' })
  phone: string;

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
