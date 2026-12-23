export interface ResultAttachment {
  id: string;
  orderItemId: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  storageKey: string;
  uploadedBy: string | null;
  createdAt: Date;
}

/** Dòng dịch vụ tối thiểu để kiểm quyền gắn tệp */
export interface ResultAttachmentItemRef {
  id: string;
  orderId: string;
  status: string;
  resultStatus: string;
  visitId: string;
}

export const IResultAttachmentRepositoryToken = 'IResultAttachmentRepository';

export interface IResultAttachmentRepository {
  findItem(orderId: string, itemId: string): Promise<ResultAttachmentItemRef | null>;
  findItemById(itemId: string): Promise<ResultAttachmentItemRef | null>;
  listByItem(itemId: string): Promise<ResultAttachment[]>;
  listByItems(itemIds: string[]): Promise<ResultAttachment[]>;
  findById(id: string): Promise<ResultAttachment | null>;
  create(input: Omit<ResultAttachment, 'id' | 'createdAt'>): Promise<ResultAttachment>;
  delete(id: string): Promise<void>;
}

export const IPrivateFileStoreToken = 'IPrivateFileStore';

/** Kho tệp riêng tư (MinIO bucket private) */
export interface IPrivateFileStore {
  putPrivateObject(key: string, content: Buffer, contentType: string): Promise<string>;
  presignedGetUrl(key: string, ttlSeconds?: number): Promise<string>;
  removePrivateObject?(key: string): Promise<void>;
}
