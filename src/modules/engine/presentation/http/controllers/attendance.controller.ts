import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Req, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { AUTH_ROLE_NAME } from '../../../../auth/domain/constants/auth.constants';
import { RoleOrmEntity } from '../../../../auth/infrastructure/database/role.entity';
import { StaffOrmEntity } from '../../../../org/infrastructure/database/staff.entity';
import { StaffAttendanceOrmEntity } from '../../../infrastructure/database/staff-attendance.entity';
import { CheckInUseCase, CheckOutUseCase, GetTodayStatusUseCase, ToggleAcceptingPatientsUseCase } from '../../../application/use-cases/attendance.use-cases';
import { CheckInDto, CheckOutDto, AttendanceResponseDto, ToggleAcceptingDto } from '../../../application/dtos/attendance.dto';

@ApiTags('Engine - Staff Attendance')
@Controller('schedules/attendance')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AttendanceController {
  constructor(
    private readonly checkInUseCase: CheckInUseCase,
    private readonly checkOutUseCase: CheckOutUseCase,
    private readonly getTodayStatusUseCase: GetTodayStatusUseCase,
    private readonly toggleAcceptingPatientsUseCase: ToggleAcceptingPatientsUseCase,
    private readonly dataSource: DataSource,
  ) {}

  /** Nhân viên được tự điểm danh ca trực của chính mình; người có quyền schedule:update-daily hoặc ADMIN thao tác cho người khác. */
  private async assertSelfOrScheduleManager(reqUser: any, targetStaffId: string): Promise<void> {
    if (!reqUser?.sub) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }
    if (reqUser.roleName === AUTH_ROLE_NAME.ADMIN) {
      return;
    }
    const role = reqUser.roleId
      ? await this.dataSource.getRepository(RoleOrmEntity).findOne({
          where: { id: reqUser.roleId },
          relations: { permissions: true },
        })
      : null;
    if (role?.name === AUTH_ROLE_NAME.ADMIN) {
      return;
    }
    if (role?.permissions?.some((p) => p.name === 'schedule:update-daily')) {
      return;
    }
    const ownStaff = await this.dataSource.getRepository(StaffOrmEntity).findOne({
      where: { userId: reqUser.sub },
    });
    if (!ownStaff || ownStaff.id !== targetStaffId) {
      throw new ForbiddenException('Bạn chỉ có thể điểm danh ca trực cho chính mình');
    }
  }

  private async getAttendanceStaffId(attendanceId: string): Promise<string> {
    const attendance = await this.dataSource.getRepository(StaffAttendanceOrmEntity).findOne({
      where: { id: attendanceId },
    });
    if (!attendance) {
      throw new NotFoundException('Không tìm thấy bản ghi điểm danh');
    }
    return attendance.staffId;
  }

  @Post('check-in')
  @RequirePermissions('schedule:read')
  @ApiOperation({ summary: 'Điểm danh vào ca trực (Check-in)' })
  @ApiResponse({ status: 201, type: AttendanceResponseDto })
  async checkIn(@Body() dto: CheckInDto, @Req() req: any): Promise<AttendanceResponseDto> {
    await this.assertSelfOrScheduleManager(req.user, dto.staffId);
    const attendance = await this.checkInUseCase.execute(dto);
    return this.mapToDto(attendance);
  }

  @Post('check-out')
  @RequirePermissions('schedule:read')
  @ApiOperation({ summary: 'Điểm danh ra ca trực (Check-out)' })
  @ApiResponse({ status: 200, type: AttendanceResponseDto })
  async checkOut(@Body() dto: CheckOutDto, @Req() req: any): Promise<AttendanceResponseDto> {
    const staffId = await this.getAttendanceStaffId(dto.attendanceId);
    await this.assertSelfOrScheduleManager(req.user, staffId);
    const attendance = await this.checkOutUseCase.execute(dto);
    return this.mapToDto(attendance);
  }

  @Patch(':id/accepting')
  @RequirePermissions('schedule:read')
  @ApiOperation({ summary: 'Bật/tắt cờ sẵn sàng nhận bệnh nhân mới' })
  @ApiResponse({ status: 200, type: AttendanceResponseDto })
  async toggleAccepting(
    @Param('id') id: string,
    @Body() dto: ToggleAcceptingDto,
    @Req() req: any,
  ): Promise<AttendanceResponseDto> {
    const staffId = await this.getAttendanceStaffId(id);
    await this.assertSelfOrScheduleManager(req.user, staffId);
    const attendance = await this.toggleAcceptingPatientsUseCase.execute(id, dto.isAcceptingPatients);
    return this.mapToDto(attendance);
  }

  @Get('today-status/:staffId')
  @RequirePermissions('schedule:read')
  @ApiOperation({ summary: 'Lấy trạng thái điểm danh hôm nay của nhân viên' })
  @ApiQuery({ name: 'date', type: String, required: true, description: 'Định dạng YYYY-MM-DD' })
  @ApiResponse({ status: 200, type: [AttendanceResponseDto] })
  async getTodayStatus(
    @Param('staffId') staffId: string,
    @Query('date') date: string,
  ): Promise<AttendanceResponseDto[]> {
    const list = await this.getTodayStatusUseCase.execute(staffId, date);
    return list.map((a) => this.mapToDto(a));
  }

  private mapToDto(domain: any): AttendanceResponseDto {
    return {
      id: domain.id,
      staffId: domain.staffId,
      branchId: domain.branchId,
      date: domain.date,
      shiftId: domain.shiftId,
      checkInTime: domain.checkInTime,
      checkOutTime: domain.checkOutTime,
      checkoutReason: domain.checkoutReason,
      status: domain.status,
      isAcceptingPatients: domain.isAcceptingPatients,
      createdAt: domain.createdAt,
      updatedAt: domain.updatedAt,
    };
  }
}
