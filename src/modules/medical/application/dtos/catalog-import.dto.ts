import { ApiProperty } from '@nestjs/swagger';
import { IsArray } from 'class-validator';

/** Nhập hàng loạt danh mục: mỗi phần tử là một dòng của file (đã đọc sang JSON ở trình duyệt). */
export class CatalogImportDto {
  @ApiProperty({
    description: 'Các dòng cần nhập. ICD-10: { code, name, nameEn? }. Thuốc: { code, name, activeIngredient, concentration, unit, routeOfAdministration?, usageUnit?, nationalCode?, maxDosePerDay?, groupName? }',
    type: 'array',
    items: { type: 'object' },
  })
  @IsArray()
  items: Record<string, unknown>[];
}

export class CatalogImportErrorDto {
  @ApiProperty({ description: 'Số thứ tự dòng dữ liệu (bắt đầu từ 1, không tính dòng tiêu đề)' }) row: number;
  @ApiProperty() code: string;
  @ApiProperty() message: string;
}

export class CatalogImportResultDto {
  @ApiProperty() total: number;
  @ApiProperty() created: number;
  @ApiProperty() updated: number;
  @ApiProperty() unchanged: number;
  @ApiProperty({ type: [CatalogImportErrorDto] }) errors: CatalogImportErrorDto[];
}
