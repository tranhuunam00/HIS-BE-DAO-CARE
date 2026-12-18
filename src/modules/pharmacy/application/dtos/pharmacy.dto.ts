import { Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateWarehouseDto {
  @IsUUID('4')
  branchId: string;

  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code: string;

  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsIn(['MAIN', 'DISPENSARY'])
  type?: 'MAIN' | 'DISPENSARY';
}

export class ImportBatchDto {
  @IsUUID('4')
  warehouseId: string;

  @IsUUID('4')
  medicationId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  batchNumber: string;

  @IsDateString()
  expiryDate: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCost: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  sellingPrice: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  minStockLevel?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  supplierName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class AdjustBatchDto {
  @IsUUID('4')
  batchId: string;

  @Type(() => Number)
  @IsInt()
  quantityDelta: number;

  @IsString()
  @MinLength(2)
  @MaxLength(500)
  note: string;
}

export class DispenseItemInputDto {
  @IsUUID('4')
  medicationId: string;

  @IsOptional()
  @IsString()
  medicationName?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;
}

export class CreateDispenseDto {
  @IsUUID('4')
  warehouseId: string;

  @IsOptional()
  @IsUUID('4')
  prescriptionId?: string;

  @IsOptional()
  @IsUUID('4')
  visitId?: string;

  @IsUUID('4')
  patientId: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DispenseItemInputDto)
  items: DispenseItemInputDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
