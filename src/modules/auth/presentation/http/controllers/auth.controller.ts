import { Controller, Post, Body, UseGuards, Req, HttpCode, HttpStatus, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { LoginUseCase } from '../../../application/use-cases/login.use-case';
import { GoogleLoginUseCase } from '../../../application/use-cases/google-login.use-case';
import { RegisterUseCase } from '../../../application/use-cases/register.use-case';
import { PatientRegisterUseCase } from '../../../application/use-cases/patient-register.use-case';
import { CreateAuditLogUseCase } from '../../../application/use-cases/create-audit-log.use-case';
import { PatientRegisterDto } from '../../../application/dtos/patient-register.dto';
import { EmailCodeMessageDto, RequestEmailCodeDto, ResetPasswordWithCodeDto } from '../../../application/dtos/email-code.dto';
import { RequestEmailCodeUseCase, ResetPasswordWithEmailCodeUseCase, normalizeEmail } from '../../../application/use-cases/email-code.use-cases';
import { AUDIT_LOG_ACTION, AUDIT_LOG_MODULE, PATIENT_ROLE_NAME } from '../../../domain/constants/auth.constants';
import { RefreshTokenUseCase } from '../../../application/use-cases/refresh-token.use-case';
import { LogoutUseCase } from '../../../application/use-cases/logout.use-case';
import { GetCurrentUserUseCase } from '../../../application/use-cases/get-current-user.use-case';
import { ChangeOwnPasswordUseCase } from '../../../application/use-cases/change-own-password.use-case';
import { TwoFactorUseCases } from '../../../application/use-cases/two-factor.use-cases';
import { TwoFactorVerifyDto } from '../../../application/dtos/two-factor.dto';
import { ChangeOwnPasswordDto } from '../../../application/dtos/user-admin.dto';
import { LoginDto } from '../../../application/dtos/login.dto';
import { GoogleLoginDto, GoogleLoginResponseDto } from '../../../application/dtos/google-login.dto';
import { RegisterDto } from '../../../application/dtos/register.dto';
import { TokenResponseDto } from '../../../application/dtos/token-response.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { JwtRefreshGuard } from '../guards/jwt-refresh.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../decorators/require-permissions.decorator';
import type { Request } from 'express';

/** Thông tin người dùng JwtAuthGuard gắn vào request. */
interface JwtUser {
  sub: string;
  username?: string;
  email?: string;
  roleName?: string;
}
import { ThrottlerGuard } from '@nestjs/throttler';
import { LoginThrottlerGuard } from '../../../../../common/guards/keyed-throttler.guards';

@ApiTags('Auth & Security')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly googleLoginUseCase: GoogleLoginUseCase,
    private readonly registerUseCase: RegisterUseCase,
    private readonly refreshTokenUseCase: RefreshTokenUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly getCurrentUserUseCase: GetCurrentUserUseCase,
    private readonly patientRegisterUseCase: PatientRegisterUseCase,
    private readonly createAuditLogUseCase: CreateAuditLogUseCase,
    private readonly changeOwnPasswordUseCase: ChangeOwnPasswordUseCase,
    private readonly requestEmailCodeUseCase: RequestEmailCodeUseCase,
    private readonly resetPasswordWithEmailCodeUseCase: ResetPasswordWithEmailCodeUseCase,
    private readonly twoFactorUseCases: TwoFactorUseCases,
  ) {}

  /** IP thật (Express đã tính theo 'trust proxy'); không đọc thẳng X-Forwarded-For vì client tự gửi được. */
  private clientIp(req: Request): string | undefined {
    return req.ip;
  }

  @Post('register')
  // Bắt buộc đăng nhập + quyền tạo user: trước đây endpoint công khai cho phép
  // bất kỳ ai tự tạo tài khoản với roleName tùy ý (kể cả ADMIN).
  @UseGuards(ThrottlerGuard, JwtAuthGuard, PermissionsGuard)
  @RequirePermissions('user:create')
  @ApiBearerAuth()
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  @ApiResponse({ status: 403, description: 'Không có quyền tạo tài khoản' })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  @ApiOperation({ summary: 'Tạo tài khoản nhân viên mới (chỉ người có quyền user:create)' })
  @ApiResponse({ status: 201, description: 'Tài khoản đã được tạo thành công' })
  @ApiResponse({ status: 400, description: 'Dữ liệu đầu vào không hợp lệ' })
  @ApiResponse({ status: 409, description: 'Email đã được sử dụng' })
  async register(@Body() dto: RegisterDto) {
    const user = await this.registerUseCase.execute(dto);
    return {
      message: 'Đăng ký tài khoản thành công',
      userId: user.id,
      email: user.email,
    };
  }

  @Post('login')
  @UseGuards(LoginThrottlerGuard)
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đăng nhập vào hệ thống' })
  @ApiResponse({ status: 200, type: TokenResponseDto, description: 'Đăng nhập thành công và nhận tokens' })
  @ApiResponse({ status: 401, description: 'Thông tin xác thực sai hoặc tài khoản bị khóa' })
  async login(@Body() dto: LoginDto, @Req() req: Request): Promise<TokenResponseDto> {
    return await this.loginUseCase.execute(dto, this.clientIp(req));
  }

  @Post('patient-register')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Bệnh nhân tự đăng ký tài khoản app bằng SĐT + mật khẩu (công khai)',
    description:
      'Tên đăng nhập là SĐT. Nhận lại hồ sơ đặt lịch nhanh cùng SĐT và họ tên nếu chưa từng khám. ' +
      'SĐT đã có lịch sử khám bị từ chối (409) — lễ tân kích hoạt sau khi đối chiếu giấy tờ.',
  })
  @ApiResponse({ status: 201, type: TokenResponseDto, description: 'Đăng ký thành công, trả về tokens như đăng nhập' })
  @ApiResponse({ status: 409, description: 'SĐT đã có tài khoản hoặc đã có hồ sơ khám' })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  async patientRegister(@Body() dto: PatientRegisterDto, @Req() req: Request): Promise<TokenResponseDto> {
    const result = await this.patientRegisterUseCase.execute(dto);
    const loginIdentity = dto.phone?.trim() || normalizeEmail(dto.email);
    await this.createAuditLogUseCase.execute({
      userId: result.userId,
      userName: loginIdentity,
      userRole: PATIENT_ROLE_NAME,
      action: AUDIT_LOG_ACTION.PATIENT_SELF_REGISTER,
      module: AUDIT_LOG_MODULE.AUTH,
      description:
        `Bệnh nhân tự đăng ký tài khoản app ${loginIdentity}` +
        (result.linkedExistingProfile ? ' (nhận lại hồ sơ đặt lịch nhanh)' : ''),
      ipAddress: this.clientIp(req),
    });
    return await this.loginUseCase.execute({ email: loginIdentity, password: dto.password }, this.clientIp(req));
  }

  @Post('email-codes')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gửi mã 6 số qua email (công khai)',
    description:
      'purpose=REGISTER: trước khi đăng ký tài khoản bệnh nhân (409 nếu email đã có tài khoản). ' +
      'purpose=RESET_PASSWORD: quên mật khẩu; luôn trả 200 để không lộ email có tài khoản hay không. ' +
      'Mã hiệu lực 10 phút, gửi lại sau 60 giây, sai tối đa 5 lần.',
  })
  @ApiResponse({ status: 200, type: EmailCodeMessageDto })
  @ApiResponse({ status: 409, description: 'Email đã có tài khoản (REGISTER)' })
  @ApiResponse({ status: 429, description: 'Gửi lại quá sớm' })
  async requestEmailCode(@Body() dto: RequestEmailCodeDto): Promise<EmailCodeMessageDto> {
    return this.requestEmailCodeUseCase.execute(dto.email, dto.purpose);
  }

  @Post('forgot-password/reset')
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đặt lại mật khẩu bằng mã 6 số gửi qua email (công khai)' })
  @ApiResponse({ status: 200, type: EmailCodeMessageDto })
  @ApiResponse({ status: 400, description: 'Mã sai, hết hạn hoặc nhập sai quá 5 lần' })
  async resetPasswordWithCode(@Body() dto: ResetPasswordWithCodeDto, @Req() req: Request): Promise<EmailCodeMessageDto> {
    const result = await this.resetPasswordWithEmailCodeUseCase.execute(dto.email, dto.code, dto.newPassword);
    await this.createAuditLogUseCase.execute({
      userId: undefined,
      userName: normalizeEmail(dto.email),
      userRole: 'N/A',
      action: AUDIT_LOG_ACTION.RESET_PASSWORD_BY_EMAIL,
      module: AUDIT_LOG_MODULE.AUTH,
      description: `Đặt lại mật khẩu bằng mã email cho ${normalizeEmail(dto.email)}`,
      ipAddress: this.clientIp(req),
    });
    return result;
  }

  @Post('google')
  @UseGuards(ThrottlerGuard)
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Dang nhap bang Google va tu dong tao ho so benh nhan' })
  @ApiResponse({ status: 200, type: GoogleLoginResponseDto, description: 'Dang nhap Google thanh cong' })
  @ApiResponse({ status: 401, description: 'Google ID token khong hop le' })
  @ApiResponse({ status: 409, description: 'So dien thoai da gan voi ho so khac' })
  async loginWithGoogle(@Body() dto: GoogleLoginDto): Promise<GoogleLoginResponseDto> {
    return await this.googleLoginUseCase.execute(dto);
  }

  @Post('refresh')
  @UseGuards(JwtRefreshGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Làm mới Access Token bằng Refresh Token' })
  @ApiResponse({ status: 200, type: TokenResponseDto, description: 'Cấp cặp tokens mới thành công' })
  @ApiResponse({ status: 401, description: 'Refresh Token không hợp lệ hoặc đã hết hạn' })
  async refresh(@Req() req: Request): Promise<TokenResponseDto> {
    const user = (req as any).user;
    const refreshToken = (req as any).refreshToken;
    return await this.refreshTokenUseCase.execute(user?.sub, refreshToken);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Đăng xuất và thu hồi Refresh Token' })
  @ApiResponse({ status: 204, description: 'Đăng xuất thành công' })
  @ApiResponse({ status: 401, description: 'Access Token không hợp lệ' })
  async logout(@Req() req: Request): Promise<void> {
    const user = (req as any).user;
    await this.logoutUseCase.execute(user?.sub);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy thông tin tài khoản hiện tại' })
  @ApiResponse({ status: 200, description: 'Trả về thông tin tài khoản đang đăng nhập' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
  async getMe(@Req() req: Request) {
    const user = (req as any).user;
    return await this.getCurrentUserUseCase.execute(user?.sub);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Tự đổi mật khẩu (cần mật khẩu hiện tại)' })
  @ApiResponse({ status: 204, description: 'Đổi mật khẩu thành công' })
  @ApiResponse({ status: 401, description: 'Mật khẩu hiện tại không đúng' })
  async changePassword(@Req() req: Request, @Body() dto: ChangeOwnPasswordDto): Promise<void> {
    const user = (req as Request & { user: JwtUser }).user;
    await this.changeOwnPasswordUseCase.execute(user.sub, dto.currentPassword, dto.newPassword);
    await this.createAuditLogUseCase.execute({
      userId: user.sub,
      userName: user.username ?? user.email,
      userRole: user.roleName,
      action: AUDIT_LOG_ACTION.CHANGE_OWN_PASSWORD,
      module: AUDIT_LOG_MODULE.AUTH,
      description: 'Người dùng tự đổi mật khẩu',
      ipAddress: this.clientIp(req),
    });
  }

  @Get('2fa/status')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Kiểm tra trạng thái xác thực 2 lớp (TOTP 2FA)' })
  getTwoFactorStatus(@Req() req: Request) {
    const user = (req as Request & { user: JwtUser }).user;
    return this.twoFactorUseCases.getStatus(user.sub);
  }

  @Post('2fa/setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Khởi tạo bí mật TOTP & mã QR Authenticator cho tài khoản' })
  setupTwoFactor(@Req() req: Request) {
    const user = (req as Request & { user: JwtUser }).user;
    return this.twoFactorUseCases.setup(user.sub);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác nhận mã 6 số để kích hoạt 2FA' })
  async enableTwoFactor(@Req() req: Request, @Body() dto: TwoFactorVerifyDto) {
    const user = (req as Request & { user: JwtUser }).user;
    const res = await this.twoFactorUseCases.enable(user.sub, dto.code);
    await this.createAuditLogUseCase.execute({
      userId: user.sub,
      userName: user.username ?? user.email,
      userRole: user.roleName,
      action: AUDIT_LOG_ACTION.CHANGE_OWN_PASSWORD,
      module: AUDIT_LOG_MODULE.AUTH,
      description: 'Kích hoạt xác thực 2 lớp (TOTP 2FA)',
      ipAddress: this.clientIp(req),
    });
    return res;
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Tắt xác thực 2 lớp (2FA) bằng mã 6 số hiện tại' })
  async disableTwoFactor(@Req() req: Request, @Body() dto: TwoFactorVerifyDto) {
    const user = (req as Request & { user: JwtUser }).user;
    const res = await this.twoFactorUseCases.disable(user.sub, dto.code);
    await this.createAuditLogUseCase.execute({
      userId: user.sub,
      userName: user.username ?? user.email,
      userRole: user.roleName,
      action: AUDIT_LOG_ACTION.CHANGE_OWN_PASSWORD,
      module: AUDIT_LOG_MODULE.AUTH,
      description: 'Tắt xác thực 2 lớp (TOTP 2FA)',
      ipAddress: this.clientIp(req),
    });
    return res;
  }
}
