import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import {
  CorporateClientOrmEntity,
  CorporateContractOrmEntity,
  CorporateExamineeOrmEntity,
} from '../../infrastructure/database/corporate.entities';
import {
  CreateCorporateClientDto,
  CreateCorporateContractDto,
  ImportExamineesDto,
  UpdateExamineeResultDto,
} from '../dtos/corporate.dto';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import {
  nextSequenceCode,
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';

export function buildContractAnalytics(examinees: CorporateExamineeOrmEntity[]) {
  const total = examinees.length;
  const completed = examinees.filter((e) => e.examStatus === 'COMPLETED').length;
  const checkedIn = examinees.filter((e) => e.examStatus === 'CHECKED_IN').length;
  const pending = total - completed - checkedIn;

  const grades: Record<string, number> = {
    LOAI_1: 0,
    LOAI_2: 0,
    LOAI_3: 0,
    LOAI_4: 0,
    LOAI_5: 0,
  };
  const deptMap = new Map<string, { department: string; total: number; completed: number }>();

  for (const e of examinees) {
    if (e.healthGrade && e.healthGrade in grades) {
      grades[e.healthGrade] += 1;
    }
    const dept = e.department?.trim() || 'Chưa phân phòng ban';
    const cur = deptMap.get(dept) ?? { department: dept, total: 0, completed: 0 };
    cur.total += 1;
    if (e.examStatus === 'COMPLETED') cur.completed += 1;
    deptMap.set(dept, cur);
  }

  return {
    total,
    completed,
    checkedIn,
    pending,
    completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
    grades,
    departments: [...deptMap.values()],
  };
}

@Injectable()
export class CorporateService {
  constructor(
    @InjectRepository(CorporateClientOrmEntity)
    private readonly clientRepo: Repository<CorporateClientOrmEntity>,
    @InjectRepository(CorporateContractOrmEntity)
    private readonly contractRepo: Repository<CorporateContractOrmEntity>,
    @InjectRepository(CorporateExamineeOrmEntity)
    private readonly examineeRepo: Repository<CorporateExamineeOrmEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async listClients() {
    return this.clientRepo.find({ order: { createdAt: 'DESC' } });
  }

  async createClient(dto: CreateCorporateClientDto) {
    const code = `DN-${randomBytes(3).toString('hex').toUpperCase()}`;
    const accessToken = randomBytes(20).toString('hex');
    return this.clientRepo.save(
      this.clientRepo.create({
        code,
        companyName: dto.companyName.trim(),
        taxCode: dto.taxCode?.trim() || null,
        contactName: dto.contactName.trim(),
        contactPhone: dto.contactPhone.trim(),
        contactEmail: dto.contactEmail?.trim() || null,
        address: dto.address?.trim() || null,
        accessToken,
        isActive: true,
      }),
    );
  }

  async listContracts(branchId?: string) {
    return this.contractRepo.find({
      where: branchId ? { branchId } : {},
      relations: { corporate: true },
      order: { createdAt: 'DESC' },
    });
  }

  async createContract(dto: CreateCorporateContractDto) {
    const corp = await this.clientRepo.findOneBy({ id: dto.corporateId });
    if (!corp) throw new NotFoundException('Không tìm thấy doanh nghiệp');
    const branch = await this.dataSource.getRepository(BranchOrmEntity).findOneBy({ id: dto.branchId });
    if (!branch) throw new NotFoundException('Không tìm thấy chi nhánh');
    if (dto.examEndDate < dto.examStartDate) {
      throw new BadRequestException('Ngày kết thúc phải sau ngày bắt đầu');
    }

    const prefix = `KSK${toShortDate(todayIsoDate())}-`;
    return this.dataSource.transaction(async (manager) => {
      const contractCode = await nextSequenceCode(manager, CorporateContractOrmEntity, 'contractCode', prefix);
      return manager.getRepository(CorporateContractOrmEntity).save(
        manager.getRepository(CorporateContractOrmEntity).create({
          contractCode,
          corporateId: corp.id,
          branchId: branch.id,
          title: dto.title.trim(),
          packageName: dto.packageName.trim(),
          examStartDate: dto.examStartDate.slice(0, 10),
          examEndDate: dto.examEndDate.slice(0, 10),
          unitPrice: dto.unitPrice,
          totalEmployees: 0,
          completedEmployees: 0,
          status: 'ACTIVE',
          notes: dto.notes?.trim() || null,
        }),
      );
    });
  }

  async getContractDetail(contractId: string) {
    const contract = await this.contractRepo.findOne({
      where: { id: contractId },
      relations: { corporate: true },
    });
    if (!contract) throw new NotFoundException('Không tìm thấy hợp đồng KSK');
    const examinees = await this.examineeRepo.find({
      where: { contractId },
      order: { createdAt: 'ASC' },
    });
    return {
      contract,
      examinees,
      analytics: buildContractAnalytics(examinees),
    };
  }

  async importExaminees(contractId: string, dto: ImportExamineesDto) {
    const contract = await this.contractRepo.findOneBy({ id: contractId });
    if (!contract) throw new NotFoundException('Không tìm thấy hợp đồng KSK');
    if (!dto.rows.length) {
      throw new BadRequestException('Danh sách nhân viên cần import đang trống');
    }

    const pRepo = this.dataSource.getRepository(PatientOrmEntity);
    const savedRows: CorporateExamineeOrmEntity[] = [];

    for (const row of dto.rows) {
      const name = row.fullName.trim();
      if (!name) continue;
      const phone = row.phone?.trim() || null;
      let linkedPatientId: string | null = null;
      if (phone) {
        const matched = await pRepo.findOne({ where: { phone } });
        if (matched && matched.fullName.toLowerCase() === name.toLowerCase()) {
          linkedPatientId = matched.id;
        }
      }
      savedRows.push(
        await this.examineeRepo.save(
          this.examineeRepo.create({
            contractId: contract.id,
            employeeCode: row.employeeCode?.trim() || null,
            fullName: name,
            dob: row.dob ? row.dob.slice(0, 10) : null,
            gender: row.gender?.trim() || null,
            phone,
            department: row.department?.trim() || null,
            patientId: linkedPatientId,
            examStatus: 'PENDING',
          }),
        ),
      );
    }

    await this.syncContractCounts(contract.id);
    return { imported: savedRows.length, items: savedRows };
  }

  async updateExamineeResult(examineeId: string, dto: UpdateExamineeResultDto) {
    const row = await this.examineeRepo.findOneBy({ id: examineeId });
    if (!row) throw new NotFoundException('Không tìm thấy nhân viên trong danh sách KSK');

    row.examStatus = dto.examStatus;
    row.examDate = dto.examDate ? dto.examDate.slice(0, 10) : row.examDate ?? todayIsoDate();
    if (dto.bmiSummary !== undefined) row.bmiSummary = dto.bmiSummary || null;
    if (dto.bpSummary !== undefined) row.bpSummary = dto.bpSummary || null;
    if (dto.healthGrade !== undefined) row.healthGrade = dto.healthGrade || null;
    if (dto.doctorConclusion !== undefined) row.doctorConclusion = dto.doctorConclusion || null;
    if (dto.recommendations !== undefined) row.recommendations = dto.recommendations || null;

    const saved = await this.examineeRepo.save(row);
    await this.syncContractCounts(row.contractId);
    return saved;
  }

  private async syncContractCounts(contractId: string) {
    const all = await this.examineeRepo.find({ where: { contractId } });
    const completed = all.filter((e) => e.examStatus === 'COMPLETED').length;
    await this.contractRepo.update(
      { id: contractId },
      {
        totalEmployees: all.length,
        completedEmployees: completed,
        status: all.length > 0 && completed === all.length ? 'COMPLETED' : 'ACTIVE',
      },
    );
  }

  async getPortalByToken(accessToken: string) {
    const client = await this.clientRepo.findOneBy({ accessToken });
    if (!client || !client.isActive) {
      throw new NotFoundException('Liên kết cổng doanh nghiệp không hợp lệ hoặc đã tạm khóa');
    }
    const contracts = await this.contractRepo.find({
      where: { corporateId: client.id },
      order: { createdAt: 'DESC' },
    });

    const contractViews = await Promise.all(
      contracts.map(async (c) => {
        const examinees = await this.examineeRepo.find({
          where: { contractId: c.id },
          order: { department: 'ASC', fullName: 'ASC' },
        });
        return {
          ...c,
          analytics: buildContractAnalytics(examinees),
          examinees: examinees.map((e) => ({
            id: e.id,
            employeeCode: e.employeeCode,
            fullName: e.fullName,
            department: e.department,
            examStatus: e.examStatus,
            examDate: e.examDate,
            healthGrade: e.healthGrade,
            doctorConclusion: e.doctorConclusion,
          })),
        };
      }),
    );

    return {
      company: {
        code: client.code,
        companyName: client.companyName,
        taxCode: client.taxCode,
        contactName: client.contactName,
      },
      contracts: contractViews,
    };
  }
}
