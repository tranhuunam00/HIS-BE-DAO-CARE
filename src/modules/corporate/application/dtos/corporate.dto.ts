import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateCorporateClientDto {
  @IsString()
  @MinLength(2)
  @MaxLength(250)
  companyName: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  taxCode?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  contactName: string;

  @IsString()
  @MinLength(8)
  @MaxLength(30)
  contactPhone: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}

export class CreateCorporateContractDto {
  @IsUUID('4')
  corporateId: string;

  @IsUUID('4')
  branchId: string;

  @IsString()
  @MinLength(2)
  @MaxLength(250)
  title: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  packageName: string;

  @IsDateString()
  examStartDate: string;

  @IsDateString()
  examEndDate: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class ExamineeImportRowDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  employeeCode?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(150)
  fullName: string;

  @IsOptional()
  @IsString()
  dob?: string;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  department?: string;
}

export class ImportExamineesDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamineeImportRowDto)
  rows: ExamineeImportRowDto[];
}

export class UpdateExamineeResultDto {
  @IsIn(['PENDING', 'CHECKED_IN', 'COMPLETED'])
  examStatus: 'PENDING' | 'CHECKED_IN' | 'COMPLETED';

  @IsOptional()
  @IsDateString()
  examDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  bmiSummary?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  bpSummary?: string;

  @IsOptional()
  @IsIn(['LOAI_1', 'LOAI_2', 'LOAI_3', 'LOAI_4', 'LOAI_5'])
  healthGrade?: 'LOAI_1' | 'LOAI_2' | 'LOAI_3' | 'LOAI_4' | 'LOAI_5';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  doctorConclusion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  recommendations?: string;
}
