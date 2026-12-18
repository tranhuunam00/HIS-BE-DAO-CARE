import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/presentation/http/guards/jwt-auth.guard';
import { CurrentUser } from '../../../auth/presentation/http/decorators/current-user.decorator';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import { CorporateService } from '../../application/services/corporate.service';
import {
  CreateCorporateClientDto,
  CreateCorporateContractDto,
  ImportExamineesDto,
  UpdateExamineeResultDto,
} from '../../application/dtos/corporate.dto';

const CORPORATE_ALLOWED_ROLES = new Set(['ADMIN', 'RECEPTION', 'DOCTOR', 'ACCOUNTANT']);

function assertStaff(user: any) {
  if (!user?.sub || user.roleName === PATIENT_ROLE_NAME || !CORPORATE_ALLOWED_ROLES.has(user.roleName)) {
    throw new ForbiddenException('Chức năng Cổng DN KSK chỉ dành cho nhân viên phòng khám có thẩm quyền');
  }
}

@ApiTags('Corporate - Cổng Doanh nghiệp KSK')
@Controller('corporate')
export class CorporateController {
  constructor(private readonly service: CorporateService) {}

  @Get('clients')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Danh sách doanh nghiệp đối tác KSK' })
  listClients(@CurrentUser() user: any) {
    assertStaff(user);
    return this.service.listClients();
  }

  @Post('clients')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Thêm doanh nghiệp KSK (tự sinh accessToken cho HR Portal)' })
  createClient(@CurrentUser() user: any, @Body() dto: CreateCorporateClientDto) {
    assertStaff(user);
    return this.service.createClient(dto);
  }

  @Get('contracts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Danh sách hợp đồng khám sức khỏe định kỳ' })
  listContracts(@CurrentUser() user: any, @Query('branchId') branchId?: string) {
    assertStaff(user);
    return this.service.listContracts(branchId);
  }

  @Post('contracts')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Tạo hợp đồng KSK cho doanh nghiệp' })
  createContract(@CurrentUser() user: any, @Body() dto: CreateCorporateContractDto) {
    assertStaff(user);
    return this.service.createContract(dto);
  }

  @Get('contracts/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Chi tiết hợp đồng, danh sách nhân viên và thống kê phân loại I–V' })
  getContractDetail(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    assertStaff(user);
    return this.service.getContractDetail(id);
  }

  @Post('contracts/:id/examinees/import')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Import hàng loạt danh sách nhân viên đoàn KSK' })
  importExaminees(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ImportExamineesDto,
  ) {
    assertStaff(user);
    return this.service.importExaminees(id, dto);
  }

  @Patch('examinees/:id')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Cập nhật kết quả, phân loại sức khỏe (Loại I–V) và kết luận KSK' })
  updateExamineeResult(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateExamineeResultDto,
  ) {
    assertStaff(user);
    return this.service.updateExamineeResult(id, dto);
  }

  @Get('portal/:token')
  @ApiOperation({ summary: 'Cổng HR Doanh nghiệp xem tiến độ & phân loại sức khỏe qua mã token bảo mật' })
  getPortal(@Param('token') token: string) {
    return this.service.getPortalByToken(token);
  }
}
