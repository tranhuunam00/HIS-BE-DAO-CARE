import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpsertKpiTargetDto {
  @IsOptional()
  @IsUUID('4')
  branchId?: string | null;

  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: 'Kỳ tháng phải theo định dạng YYYY-MM' })
  periodMonth: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  revenueTarget: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  visitTarget: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  newHouseholdTarget: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  fixedCost: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(99)
  variableCostRate: number;
}

export class UpsertSalaryConfigDto {
  @IsUUID('4')
  staffId: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  p1BaseSalary: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  p2PositionAllowance: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  p3VisitCommission: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  p3RevenuePercent: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(31)
  standardWorkDays: number;
}

export class GeneratePayrollDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  periodMonth: string;

  @IsOptional()
  @IsUUID('4')
  branchId?: string;
}

export class UpdatePayrollDto {
  @IsOptional()
  @IsIn(['DRAFT', 'CONFIRMED', 'PAID'])
  status?: 'DRAFT' | 'CONFIRMED' | 'PAID';

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  bonusAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  deductionAmount?: number;
}

export class CreateCrmCampaignDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsIn(['CHRONIC_OVERDUE', 'HIGH_RISK', 'INACTIVE_90D', 'ALL_MEMBERS'])
  segment: 'CHRONIC_OVERDUE' | 'HIGH_RISK' | 'INACTIVE_90D' | 'ALL_MEMBERS';

  @IsIn(['IN_APP_CHAT', 'CALL_LIST', 'EMAIL'])
  channel: 'IN_APP_CHAT' | 'CALL_LIST' | 'EMAIL';

  @IsString()
  @MinLength(4)
  @MaxLength(2000)
  messageTemplate: string;
}
