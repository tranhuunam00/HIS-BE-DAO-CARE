import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

const MAX_CODE = 100;
const MAX_BATCH = 200;

export class ItemStatesQueryDto {
  @ApiPropertyOptional({
    description: 'Danh sách id dòng chỉ định, cách nhau dấu phẩy',
  })
  @IsOptional()
  @IsString()
  ids?: string;

  @ApiPropertyOptional({
    description: 'Chi nhánh đang làm việc (để biết kết nối có bật không)',
  })
  @IsOptional()
  @IsUUID('4')
  branchId?: string;
}

export class UpdateDradsConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Rỗng = mọi chi nhánh' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_BATCH)
  @IsUUID('4', { each: true })
  enabledBranchIds?: string[];
}

export class UpsertServiceMappingDto {
  @ApiProperty({ example: 'SACĐ', description: 'Mã loại dịch vụ bên D-RADS' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_CODE)
  templateServiceCode: string;

  @ApiProperty({ example: 'BUNG_SA', description: 'Mã vùng chụp bên D-RADS' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_CODE)
  examPartCode: string;
}

export const MAX_ITEM_STATES = MAX_BATCH;
