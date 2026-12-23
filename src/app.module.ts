import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { buildSensitiveThrottle } from './common/constants/throttle.constants';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AppDataSource } from './infrastructure/database/data-source';
import { AuthModule } from './modules/auth/presentation/http/auth.module';
import { OrgModule } from './modules/org/presentation/http/org.module';
import { MedicalModule } from './modules/medical/presentation/http/medical.module';
import { EngineModule } from './modules/engine/presentation/http/engine.module';
import { FormsModule } from './modules/forms/presentation/http/forms.module';
import { ReceptionModule } from './modules/reception/presentation/http/reception.module';
import { BillingModule } from './modules/billing/presentation/http/billing.module';
import { ClinicalModule } from './modules/clinical/presentation/http/clinical.module';
import { WebsiteModule } from './modules/website/presentation/http/website.module';
import { CareModule } from './modules/care/presentation/http/care.module';
import { IntegrationModule } from './modules/integration/presentation/http/integration.module';
import { RealtimeModule } from './modules/realtime/presentation/http/realtime.module';
import { PharmacyModule } from './modules/pharmacy/presentation/http/pharmacy.module';
import { HubModule } from './modules/hub/presentation/http/hub.module';
import { CorporateModule } from './modules/corporate/presentation/http/corporate.module';
import { HomeVisitModule } from './modules/home-visit/presentation/http/home-visit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // Giới hạn tần suất cho API nhạy cảm (đăng nhập, đăng ký, đặt lịch công khai).
    // Chỉ áp dụng ở các route gắn ThrottlerGuard.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        buildSensitiveThrottle(
          config.get<string>('SENSITIVE_RATE_LIMIT_TTL'),
          config.get<string>('SENSITIVE_RATE_LIMIT_MAX'),
        ),
      ],
    }),
    TypeOrmModule.forRoot({
      ...AppDataSource.options,
      autoLoadEntities: true,
      // Chỉ tự chạy migration khi bật rõ ràng (tránh ghi lên DB dùng chung khi dev)
      migrationsRun: process.env.DATABASE_MIGRATIONS_RUN === 'true',
    }),
    AuthModule,
    OrgModule,
    MedicalModule,
    EngineModule,
    FormsModule,
    ReceptionModule,
    BillingModule,
    ClinicalModule,
    WebsiteModule,
    CareModule,
    IntegrationModule,
    RealtimeModule,
    PharmacyModule,
    HubModule,
    CorporateModule,
    HomeVisitModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
