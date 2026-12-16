import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { IOrderRepository } from '../../domain/repositories/order.repository.interface';
import { ServiceOrmEntity } from '../../../medical/infrastructure/database/service.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { AddOrderItemDto, OrderResponseDto } from '../dtos/order.dto';
import {
  ORDER_ITEM_STATUS,
  ORDER_STATUS,
  PATIENT_VISIT_STATUS,
  SERVICE_PRICE_TYPE,
  VISIT_TERMINAL_STATUSES,
} from '../../../../common/constants/workflow.constants';
import { sumActiveItems } from '../../../../common/domain/visit-status.policy';
import { resolveActivePrice } from '../../domain/services/service-pricing';

export const IOrderRepositoryToken = 'IOrderRepository';

@Injectable()
export class AddOrderItemUseCase {
  constructor(
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
    @InjectRepository(ServiceOrmEntity)
    private readonly serviceRepository: Repository<ServiceOrmEntity>,
    @InjectRepository(PatientVisitOrmEntity)
    private readonly visitRepository: Repository<PatientVisitOrmEntity>,
  ) {}

  async execute(orderId: string, dto: AddOrderItemDto): Promise<OrderResponseDto> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    const currentVisit = await this.visitRepository.findOne({ where: { id: order.visitId } });
    if (currentVisit && VISIT_TERMINAL_STATUSES.includes(currentVisit.status)) {
      throw new BadRequestException('Lượt khám đã kết thúc hoặc đã hủy, không thể chỉ định thêm dịch vụ.');
    }

    const service = await this.serviceRepository.findOne({
      where: { id: dto.serviceId },
      relations: { prices: true },
    });
    if (!service) {
      throw new NotFoundException(`Service with ID ${dto.serviceId} not found`);
    }

    const quantity = dto.quantity || 1;
    // Giá luôn lấy từ bảng giá của dịch vụ (giá niêm yết = giá thu); không nhận giá do client gửi lên
    if (!service.prices || service.prices.length === 0) {
      throw new BadRequestException(`Dịch vụ "${service.name}" chưa có giá niêm yết, chưa thể chỉ định.`);
    }
    const price = this.getActivePriceAtDate(service.prices, order.createdAt || new Date());

    // Dịch vụ khám lâm sàng: ghi nhận bác sĩ đang khám để sau CLS điều phối bệnh nhân về đúng bác sĩ/phòng khám
    const examDoctorId =
      service.category === 'EXAMINATION' && currentVisit?.currentDoctorId ? currentVisit.currentDoctorId : undefined;

    // Save item
    await this.orderRepository.saveItem({
      orderId,
      serviceId: dto.serviceId,
      quantity,
      price,
      status: ORDER_ITEM_STATUS.PENDING,
      ...(examDoctorId ? { performedById: examDoctorId } : {}),
    });

    // Recalculate order total amount
    const updatedOrder = await this.orderRepository.findById(orderId);
    if (!updatedOrder) {
      throw new NotFoundException(`Failed to retrieve updated order`);
    }

    // Tổng tiền không tính dịch vụ đã hủy
    const totalAmount = sumActiveItems(updatedOrder.items ?? []);

    const savedOrder = await this.orderRepository.save({
      ...updatedOrder,
      totalAmount,
      // If order was already PAID but we're adding a new (unpaid) item, reset to PENDING
      status: updatedOrder.status === ORDER_STATUS.PAID ? ORDER_STATUS.PENDING : updatedOrder.status,
    });

    // Update patient visit status to PENDING_PAYMENT
    const visit = await this.visitRepository.findOne({ where: { id: savedOrder.visitId } });
    if (visit && visit.status !== PATIENT_VISIT_STATUS.PENDING_PAYMENT && this.shouldMoveVisitToPendingPayment(visit.status)) {
      visit.status = PATIENT_VISIT_STATUS.PENDING_PAYMENT;
      await this.visitRepository.save(visit);
    }

    return {
      id: savedOrder.id,
      orderCode: savedOrder.orderCode,
      visitId: savedOrder.visitId,
      patientId: savedOrder.patientId,
      status: savedOrder.status,
      totalAmount: savedOrder.totalAmount,
      createdAt: savedOrder.createdAt!,
      updatedAt: savedOrder.updatedAt!,
      visit: savedOrder.visit,
      patient: savedOrder.patient,
      items: savedOrder.items?.map(item => ({
        id: item.id,
        orderId: item.orderId,
        serviceId: item.serviceId,
        quantity: item.quantity,
        price: item.price,
        status: item.status,
        isPaid: item.isPaid ?? false,
        resultNotes: item.resultNotes,
        resultStatus: item.resultStatus,
        performedById: item.performedById,
        performedBy: item.performedBy,
        createdAt: item.createdAt!,
        updatedAt: item.updatedAt!,
        service: item.service,
      })),
    };
  }

  private shouldMoveVisitToPendingPayment(status: string): boolean {
    return (
      status === PATIENT_VISIT_STATUS.ADMITTED ||
      status === PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE ||
      status === PATIENT_VISIT_STATUS.WAITING_RESULTS ||
      status === PATIENT_VISIT_STATUS.ALL_SERVICES_DONE
    );
  }

  private getActivePriceAtDate(prices: any[], targetDate: Date): number {
    return resolveActivePrice(prices, targetDate);
  }
}
