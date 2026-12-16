import { Order } from '../entities/order.model';
import { OrderItem } from '../entities/order-item.model';

export interface IOrderRepository {
  findAll(filters?: { status?: string; search?: string; branchIds?: string[] }): Promise<Order[]>;
  findById(id: string): Promise<Order | null>;
  findByVisitId(visitId: string): Promise<Order | null>;
  save(order: Omit<Order, 'id'> & { id?: string }): Promise<Order>;
  saveItem(item: Omit<OrderItem, 'id'> & { id?: string }): Promise<OrderItem>;
  findItemById(itemId: string): Promise<OrderItem | null>;
  deleteItem(itemId: string): Promise<void>;
  /** Xóa dịch vụ chỉ khi còn PENDING và chưa thu tiền (một câu lệnh, không chạy chồng với thu tiền). Trả về true nếu đã xóa. */
  deleteUnpaidPendingItem(itemId: string): Promise<boolean>;
  generateOrderCode(): Promise<string>;
}
