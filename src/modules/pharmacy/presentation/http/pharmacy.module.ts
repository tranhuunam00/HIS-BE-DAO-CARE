import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  PharmacyBatchOrmEntity,
  PharmacyDispenseOrmEntity,
  PharmacyMovementOrmEntity,
  PharmacyWarehouseOrmEntity,
} from '../../infrastructure/database/pharmacy.entities';
import { PharmacyService } from '../../application/services/pharmacy.service';
import { PharmacyController } from './pharmacy.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PharmacyWarehouseOrmEntity,
      PharmacyBatchOrmEntity,
      PharmacyMovementOrmEntity,
      PharmacyDispenseOrmEntity,
    ]),
  ],
  controllers: [PharmacyController],
  providers: [PharmacyService],
  exports: [PharmacyService],
})
export class PharmacyModule {}
