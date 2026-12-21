import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { resolveTrustProxy } from './common/http/trust-proxy';

async function bootstrap() {
  // rawBody: kiểm chữ ký HMAC sự kiện D-RADS gửi về trên đúng byte nhận được
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  // Nhập danh mục (ICD-10/thuốc) gửi tới vài nghìn dòng một lần → nới giới hạn JSON (mặc định 100kb)
  app.useBodyParser('json', { limit: '2mb' });

  // Thiết lập tiền tố API toàn cục
  // IP thật của người dùng khi chạy sau nginx (giới hạn đăng nhập, giới hạn IP, nhật ký)
  app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));

  app.setGlobalPrefix('api/v1');

  // Middlewares bảo mật
  app.use(helmet());
  app.use(cookieParser());

  // Cấu hình CORS
  // Production: CORS_ORIGIN_WHITELIST=https://home-care.vn,http://localhost
  // (http://localhost = app Android Capacitor). Để trống = cho phép mọi origin.
  const corsWhitelist = (process.env.CORS_ORIGIN_WHITELIST || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.enableCors({
    origin: corsWhitelist.length > 0 ? corsWhitelist : true,
    credentials: true,
  });

  // Validation pipe toàn cục
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // Cấu hình tài liệu Swagger/OpenAPI
  const config = new DocumentBuilder()
    .setTitle('HIS-DAO-CARE API')
    .setDescription('Tài liệu API hệ thống quản lý phòng khám HIS-DAO-CARE')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT || 5000;
  await app.listen(port);
  console.log(`🚀 Application is running on: http://localhost:${port}/api/v1`);
  console.log(
    `📚 Swagger documentation is available at: http://localhost:${port}/api/docs`,
  );
}
bootstrap();
