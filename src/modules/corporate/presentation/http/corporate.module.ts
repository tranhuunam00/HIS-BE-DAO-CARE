import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CorporateClientOrmEntity,
  CorporateContractOrmEntity,
  CorporateExamineeOrmEntity,
} from '../../infrastructure/database/corporate.entities';
import { CorporateService } from '../../application/services/corporate.service';
import { CorporateController } from './corporate.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CorporateClientOrmEntity,
      CorporateContractOrmEntity,
      CorporateExamineeOrmEntity,
    ]),
  ],
  controllers: [CorporateController],
  providers: [CorporateService],
  exports: [CorporateService],
})
export class CorporateModule {}
