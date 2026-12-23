import { ApiProperty } from '@nestjs/swagger';

export class ResultAttachmentDto {
  @ApiProperty() id: string;
  @ApiProperty() orderItemId: string;
  @ApiProperty({ example: 'xet-nghiem-mau.pdf' }) fileName: string;
  @ApiProperty({ enum: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] }) contentType: string;
  @ApiProperty({ description: 'Dung lượng (byte)' }) byteSize: number;
  @ApiProperty() createdAt: Date;
}

export class ResultAttachmentLinkDto {
  @ApiProperty({ description: 'Link tạm (presigned) tới tệp ở bucket riêng tư' }) url: string;
  @ApiProperty() fileName: string;
  @ApiProperty() contentType: string;
  @ApiProperty({ description: 'Thời điểm link hết hạn (ISO)' }) expiresAt: string;
}
