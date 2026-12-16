import { Controller, Post, UseInterceptors, UploadedFile, UseGuards, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiConsumes, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { StorageService } from '../../../infrastructure/storage/storage.service';

/** Dung lượng tối đa một file tải lên (FE kiểm tra trước cùng giới hạn: HIS_FE/src/utils/fileUrl.js). */
export const MAX_UPLOAD_MB = 5;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

@ApiTags('Medical - Upload')
@Controller('upload')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UploadController {
  constructor(private readonly storageService: StorageService) {}

  @Post()
  // Quá giới hạn: multer dừng nhận file, trả 413
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: `Upload file lên MinIO storage (tối đa ${MAX_UPLOAD_MB}MB)` })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Upload file thành công' })
  @ApiResponse({ status: 413, description: `File lớn hơn ${MAX_UPLOAD_MB}MB` })
  async upload(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file để upload');
    }
    const url = await this.storageService.uploadFile(file);
    return { url };
  }
}
