import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { IIcd10RepositoryToken } from '../../domain/repositories/icd10.repository.interface';
import type { IIcd10Repository } from '../../domain/repositories/icd10.repository.interface';
import { IMedicationRepositoryToken } from '../../domain/repositories/medication.repository.interface';
import type { IMedicationRepository } from '../../domain/repositories/medication.repository.interface';
import { Icd10 } from '../../domain/entities/icd10.model';
import { Medication } from '../../domain/entities/medication.model';
import { MEDICATION_ROUTE } from '../../../../common/constants/workflow.constants';
import { CatalogImportResultDto } from '../dtos/catalog-import.dto';

/** Số dòng tối đa một lần nhập (danh mục ICD-10 đầy đủ ~12.000 mã: chia vài lần). */
export const CATALOG_IMPORT_MAX_ROWS = 5000;

const text = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());
const optional = (v: unknown): string | null => text(v) || null;

function assertRows(items: unknown): Record<string, unknown>[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new BadRequestException('File không có dòng dữ liệu nào.');
  }
  if (items.length > CATALOG_IMPORT_MAX_ROWS) {
    throw new BadRequestException(`Mỗi lần nhập tối đa ${CATALOG_IMPORT_MAX_ROWS} dòng, file có ${items.length} dòng.`);
  }
  // Dòng không phải object (null, chuỗi…) → coi như dòng trống để báo lỗi theo dòng thay vì lỗi 500
  return items.map((row) => (row && typeof row === 'object' && !Array.isArray(row) ? row : {})) as Record<string, unknown>[];
}

/** Đường dùng: chấp nhận mã (ORAL…) hoặc nhãn tiếng Việt thường gặp trong file danh mục. */
const ROUTE_ALIASES: Record<string, string> = {
  oral: MEDICATION_ROUTE.ORAL, uong: MEDICATION_ROUTE.ORAL, 'đường uống': MEDICATION_ROUTE.ORAL, uống: MEDICATION_ROUTE.ORAL,
  injection: MEDICATION_ROUTE.INJECTION, tiêm: MEDICATION_ROUTE.INJECTION, tiem: MEDICATION_ROUTE.INJECTION, 'tiêm truyền': MEDICATION_ROUTE.INJECTION,
  topical: MEDICATION_ROUTE.TOPICAL, bôi: MEDICATION_ROUTE.TOPICAL, boi: MEDICATION_ROUTE.TOPICAL, 'dùng ngoài': MEDICATION_ROUTE.TOPICAL,
  inhalation: MEDICATION_ROUTE.INHALATION, hít: MEDICATION_ROUTE.INHALATION, xịt: MEDICATION_ROUTE.INHALATION, 'khí dung': MEDICATION_ROUTE.INHALATION,
  other: MEDICATION_ROUTE.OTHER, khác: MEDICATION_ROUTE.OTHER,
};
export const parseRoute = (v: unknown): string | null => {
  const key = text(v).toLowerCase();
  if (!key) return MEDICATION_ROUTE.ORAL;
  return ROUTE_ALIASES[key] ?? null;
};

@Injectable()
export class ImportIcd10UseCase {
  constructor(@Inject(IIcd10RepositoryToken) private readonly icd10Repository: IIcd10Repository) {}

  async execute(items: unknown): Promise<CatalogImportResultDto> {
    const rows = assertRows(items);
    const result: CatalogImportResultDto = { total: rows.length, created: 0, updated: 0, unchanged: 0, errors: [] };
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const code = text(row.code).toUpperCase();
      const name = text(row.name);
      if (!code || !name) {
        result.errors.push({ row: i + 1, code, message: 'Thiếu mã hoặc tên bệnh' });
        continue;
      }
      if (seen.has(code)) {
        result.errors.push({ row: i + 1, code, message: 'Mã bị lặp trong file' });
        continue;
      }
      seen.add(code);
      const nameEn = optional(row.nameEn);
      const existing = await this.icd10Repository.findByCode(code);
      const now = new Date();
      if (existing) {
        if (existing.name === name && (nameEn === null || existing.nameEn === nameEn)) {
          result.unchanged++;
          continue;
        }
        await this.icd10Repository.save(
          new Icd10(existing.id, existing.code, name, nameEn ?? existing.nameEn, existing.specialtyId, existing.isActive, existing.createdAt, now),
        );
        result.updated++;
      } else {
        await this.icd10Repository.save(new Icd10(crypto.randomUUID(), code, name, nameEn, null, true, now, now));
        result.created++;
      }
    }
    return result;
  }
}

@Injectable()
export class ImportMedicationsUseCase {
  constructor(@Inject(IMedicationRepositoryToken) private readonly medicationRepository: IMedicationRepository) {}

  async execute(items: unknown): Promise<CatalogImportResultDto> {
    const rows = assertRows(items);
    const result: CatalogImportResultDto = { total: rows.length, created: 0, updated: 0, unchanged: 0, errors: [] };
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const code = text(row.code).toUpperCase();
      const name = text(row.name);
      const activeIngredient = text(row.activeIngredient);
      const concentration = text(row.concentration);
      const unit = text(row.unit);
      const missing = [
        !code && 'mã thuốc',
        !name && 'tên thuốc',
        !activeIngredient && 'hoạt chất',
        !concentration && 'hàm lượng',
        !unit && 'đơn vị',
      ].filter(Boolean);
      if (missing.length) {
        result.errors.push({ row: i + 1, code, message: `Thiếu ${missing.join(', ')}` });
        continue;
      }
      if (seen.has(code)) {
        result.errors.push({ row: i + 1, code, message: 'Mã bị lặp trong file' });
        continue;
      }
      seen.add(code);
      const route = parseRoute(row.routeOfAdministration);
      if (!route) {
        result.errors.push({ row: i + 1, code, message: `Đường dùng "${text(row.routeOfAdministration)}" không hợp lệ (Uống/Tiêm/Bôi/Hít/Khác)` });
        continue;
      }
      const nationalCode = optional(row.nationalCode);
      const existing = await this.medicationRepository.findByCode(code);
      if (nationalCode) {
        const byNational = await this.medicationRepository.findByNationalCode(nationalCode);
        if (byNational && byNational.code !== code) {
          result.errors.push({ row: i + 1, code, message: `Mã liên thông "${nationalCode}" đã thuộc thuốc ${byNational.code}` });
          continue;
        }
      }
      const now = new Date();
      const next = new Medication(
        existing?.id ?? crypto.randomUUID(),
        code,
        nationalCode ?? existing?.nationalCode ?? null,
        name,
        activeIngredient,
        concentration,
        unit,
        optional(row.usageUnit) ?? existing?.usageUnit ?? null,
        route,
        optional(row.maxDosePerDay) ?? existing?.maxDosePerDay ?? null,
        optional(row.groupName) ?? existing?.groupName ?? null,
        existing?.isActive ?? true,
        existing?.createdAt ?? now,
        now,
      );
      if (
        existing &&
        (['name', 'activeIngredient', 'concentration', 'unit', 'usageUnit', 'routeOfAdministration', 'maxDosePerDay', 'groupName', 'nationalCode'] as const)
          .every((k) => existing[k] === next[k])
      ) {
        result.unchanged++;
        continue;
      }
      await this.medicationRepository.save(next);
      if (existing) result.updated++;
      else result.created++;
    }
    return result;
  }
}
