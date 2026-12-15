import { BadRequestException } from '@nestjs/common';
import { ImportIcd10UseCase, ImportMedicationsUseCase, parseRoute } from '../import-catalog.use-case';
import { Icd10 } from '../../../domain/entities/icd10.model';
import { Medication } from '../../../domain/entities/medication.model';

const memoryRepo = <T extends { code: string; nationalCode?: string | null }>(seed: T[] = []) => {
  const rows = new Map(seed.map((r) => [r.code, r]));
  return {
    rows,
    findByCode: jest.fn(async (code: string) => rows.get(code) ?? null),
    findByNationalCode: jest.fn(async (nc: string) => [...rows.values()].find((r) => r.nationalCode === nc) ?? null),
    save: jest.fn(async (r: T) => {
      rows.set(r.code, r);
      return r;
    }),
  };
};

describe('ImportIcd10UseCase', () => {
  const now = new Date();
  it('creates new codes, updates renamed ones, skips identical rows and reports bad rows', async () => {
    const repo = memoryRepo<Icd10>([new Icd10('1', 'E11', 'Đái tháo đường týp 2', null, null, true, now, now), new Icd10('2', 'J18', 'Cũ', null, null, true, now, now)]);
    const uc = new ImportIcd10UseCase(repo as any);
    const res = await uc.execute([
      { code: 'e11', name: 'Đái tháo đường týp 2' },
      { code: 'J18', name: 'Viêm phổi không đặc hiệu' },
      { code: 'I20', name: 'Cơn đau thắt ngực' },
      { code: 'I20', name: 'Trùng' },
      { code: '', name: 'Thiếu mã' },
    ]);
    expect(res).toMatchObject({ total: 5, created: 1, updated: 1, unchanged: 1 });
    expect(res.errors.map((e) => e.row)).toEqual([4, 5]);
    expect(repo.rows.get('J18')?.name).toBe('Viêm phổi không đặc hiệu');
    expect(repo.rows.get('I20')?.isActive).toBe(true);
  });

  it('reports non-object rows as row errors instead of crashing', async () => {
    const res = await new ImportIcd10UseCase(memoryRepo<Icd10>() as any).execute([null, 'x', { code: 'R50', name: 'Sốt' }]);
    expect(res.created).toBe(1);
    expect(res.errors.map((e) => e.row)).toEqual([1, 2]);
  });

  it('rejects an empty file', async () => {
    await expect(new ImportIcd10UseCase(memoryRepo<Icd10>() as any).execute([])).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('ImportMedicationsUseCase', () => {
  it('maps Vietnamese routes, validates required columns and national-code clashes', async () => {
    const now = new Date();
    const repo = memoryRepo<Medication>([
      new Medication('m1', 'AMOX500', 'QG-1', 'Amoxicillin 500mg', 'Amoxicillin', '500mg', 'Viên', null, 'ORAL', null, null, true, now, now),
    ]);
    const uc = new ImportMedicationsUseCase(repo as any);
    const res = await uc.execute([
      { code: 'ATOR20', name: 'Atorvastatin 20mg', activeIngredient: 'Atorvastatin', concentration: '20mg', unit: 'Viên', routeOfAdministration: 'Uống' },
      { code: 'CEF1G', name: 'Ceftriaxon 1g', activeIngredient: 'Ceftriaxon', concentration: '1g', unit: 'Lọ', routeOfAdministration: 'Tiêm' },
      { code: 'X1', name: 'Thiếu hoạt chất', concentration: '1mg', unit: 'Viên' },
      { code: 'X2', name: 'Đường lạ', activeIngredient: 'A', concentration: '1', unit: 'Viên', routeOfAdministration: 'nhỏ tai qua mũi' },
      { code: 'X3', name: 'Trùng mã QG', activeIngredient: 'A', concentration: '1', unit: 'Viên', nationalCode: 'QG-1' },
    ]);
    expect(res).toMatchObject({ created: 2, updated: 0 });
    expect(res.errors.map((e) => e.row)).toEqual([3, 4, 5]);
    expect(repo.rows.get('CEF1G')?.routeOfAdministration).toBe('INJECTION');
  });

  it('parses route aliases', () => {
    expect(parseRoute('')).toBe('ORAL');
    expect(parseRoute('Bôi')).toBe('TOPICAL');
    expect(parseRoute('INHALATION')).toBe('INHALATION');
    expect(parseRoute('???')).toBeNull();
  });
});
