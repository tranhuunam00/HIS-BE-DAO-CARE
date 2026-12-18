import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CONTENT_KIND,
  WEBSITE_MESSAGES,
} from '../../domain/constants/website.constants';
import type {
  ListFilter,
  StaffPublicProfile,
  BranchPublicProfile,
} from '../../domain/entities/website.models';
import {
  IWebsiteRepositoryToken,
  type IWebsiteRepository,
} from '../../domain/repositories/website.repository.interface';
import {
  BenefitResponseDto,
  BranchProfileResponseDto,
  ContentQueryDto,
  ContentResponseDto,
  PackageCatalogResponseDto,
  PackageResponseDto,
  PartnerQueryDto,
  PartnerResponseDto,
  SETTING_KEYS,
  StaffProfileResponseDto,
  UpsertBenefitDto,
  UpsertBranchProfileDto,
  UpsertContentDto,
  UpsertPackageDto,
  UpsertPartnerDto,
  UpsertStaffProfileDto,
} from '../dtos/website.dto';
import {
  cleanList,
  toBenefitDto,
  toBranchProfileDto,
  toContentDto,
  toPackageDto,
  toPartnerDto,
  toStaffProfileDto,
  trimOrNull,
} from './website.mappers';

// ───────────────────────── Gói thành viên ─────────────────────────

@Injectable()
export class GetPackageCatalogUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  /** publicOnly: chỉ gói/quyền lợi đang hoạt động (website). Admin xem tất cả. */
  async execute(publicOnly: boolean): Promise<PackageCatalogResponseDto> {
    const filter: ListFilter = { onlyActive: publicOnly };
    const [packages, benefits] = await Promise.all([
      this.repo.listPackages(filter),
      this.repo.listBenefits(filter),
    ]);
    const visibleIds = new Set(packages.map((p) => p.id));
    return {
      packages: packages.map(toPackageDto),
      benefits: benefits.map((b) => {
        const dto = toBenefitDto(b);
        if (publicOnly)
          dto.values = Object.fromEntries(
            Object.entries(dto.values).filter(([id]) => visibleIds.has(id)),
          );
        return dto;
      }),
    };
  }
}

@Injectable()
export class UpsertPackageUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    id: string | null,
    dto: UpsertPackageDto,
  ): Promise<PackageResponseDto> {
    const existing = id ? await this.repo.findPackage(id) : null;
    if (id && !existing)
      throw new NotFoundException(WEBSITE_MESSAGES.PACKAGE_NOT_FOUND);
    const code = dto.code.trim();
    const sameCode = await this.repo.findPackageByCode(code);
    if (sameCode && sameCode.id !== id)
      throw new ConflictException(WEBSITE_MESSAGES.PACKAGE_CODE_TAKEN);
    const maxMembers = dto.maxMembers ?? existing?.maxMembers ?? 1;
    const baseMembers = Math.min(
      dto.baseMembers ?? existing?.baseMembers ?? 1,
      maxMembers,
    );
    const saved = await this.repo.savePackage(id, {
      code,
      name: dto.name.trim(),
      subtitle: trimOrNull(dto.subtitle),
      tag: trimOrNull(dto.tag),
      badge: trimOrNull(dto.badge),
      priceAmount: dto.priceAmount ?? null,
      extraMemberPrice: dto.extraMemberPrice ?? null,
      baseMembers,
      maxMembers,
      perks: cleanList(dto.perks ?? existing?.perks),
      isFeatured: dto.isFeatured ?? existing?.isFeatured ?? false,
      sortOrder: dto.sortOrder ?? existing?.sortOrder ?? 0,
      isActive: dto.isActive ?? existing?.isActive ?? true,
    });
    return toPackageDto(saved);
  }
}

@Injectable()
export class UpsertBenefitUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    id: string | null,
    dto: UpsertBenefitDto,
  ): Promise<BenefitResponseDto> {
    const existing = id ? await this.repo.findBenefit(id) : null;
    if (id && !existing)
      throw new NotFoundException(WEBSITE_MESSAGES.BENEFIT_NOT_FOUND);
    const values = Object.fromEntries(
      Object.entries(dto.values ?? existing?.values ?? {})
        .filter(([, v]) => typeof v === 'string')
        .map(([k, v]) => [k, v.trim()]),
    );
    const saved = await this.repo.saveBenefit(id, {
      label: dto.label.trim(),
      values,
      sortOrder: dto.sortOrder ?? existing?.sortOrder ?? 0,
      isActive: dto.isActive ?? existing?.isActive ?? true,
    });
    return toBenefitDto(saved);
  }
}

@Injectable()
export class DeleteBenefitUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(id: string): Promise<void> {
    if (!(await this.repo.findBenefit(id)))
      throw new NotFoundException(WEBSITE_MESSAGES.BENEFIT_NOT_FOUND);
    await this.repo.deleteBenefit(id);
  }
}

// ───────────────────────── Nội dung ─────────────────────────

@Injectable()
export class ListContentsUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    query: ContentQueryDto,
    publicOnly: boolean,
  ): Promise<ContentResponseDto[]> {
    const list = await this.repo.listContents({
      kind: query.kind,
      topic: query.topic,
      search: query.q?.trim() || undefined,
      showOnHome: query.home === 'true' ? true : undefined,
      onlyPublished: publicOnly,
    });
    return list.map(toContentDto);
  }
}

@Injectable()
export class GetContentUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  /** Tìm theo slug (website) hoặc id (admin). Nội dung chưa xuất bản chỉ admin thấy. */
  async execute(
    slugOrId: string,
    publicOnly: boolean,
  ): Promise<ContentResponseDto> {
    const content = publicOnly
      ? await this.repo.findContentBySlug(slugOrId)
      : await this.repo.findContent(slugOrId);
    if (!content || (publicOnly && !content.isPublished))
      throw new NotFoundException(WEBSITE_MESSAGES.CONTENT_NOT_FOUND);
    return toContentDto(content);
  }
}

@Injectable()
export class UpsertContentUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    id: string | null,
    dto: UpsertContentDto,
  ): Promise<ContentResponseDto> {
    const existing = id ? await this.repo.findContent(id) : null;
    if (id && !existing)
      throw new NotFoundException(WEBSITE_MESSAGES.CONTENT_NOT_FOUND);
    const sameSlug = await this.repo.findContentBySlug(dto.slug);
    if (sameSlug && sameSlug.id !== id)
      throw new ConflictException(WEBSITE_MESSAGES.CONTENT_SLUG_TAKEN);
    if (
      dto.reviewerStaffId &&
      !(await this.repo.findDirectoryStaff(dto.reviewerStaffId))
    ) {
      throw new BadRequestException(WEBSITE_MESSAGES.STAFF_NOT_FOUND);
    }
    const saved = await this.repo.saveContent(id, {
      kind: dto.kind,
      slug: dto.slug,
      title: dto.title.trim(),
      summary: trimOrNull(dto.summary),
      topic: trimOrNull(dto.topic),
      filterTopic: trimOrNull(dto.filterTopic),
      tag: trimOrNull(dto.tag),
      months: dto.kind === CONTENT_KIND.SEASON ? trimOrNull(dto.months) : null,
      monthNumbers:
        dto.kind === CONTENT_KIND.SEASON
          ? [...new Set(dto.monthNumbers ?? [])]
          : [],
      bullets: cleanList(dto.bullets),
      steps: (dto.steps ?? []).filter(
        (s) => typeof s?.title === 'string' && s.title.trim(),
      ),
      body: dto.body ?? [],
      meta: dto.meta ?? {},
      readingMinutes: dto.readingMinutes ?? null,
      reviewerStaffId: dto.reviewerStaffId ?? null,
      isFeatured: dto.isFeatured ?? false,
      showOnHome: dto.showOnHome ?? false,
      sortOrder: dto.sortOrder ?? 0,
      isPublished: dto.isPublished ?? true,
    });
    return toContentDto(saved);
  }
}

@Injectable()
export class DeleteContentUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(id: string): Promise<void> {
    if (!(await this.repo.findContent(id)))
      throw new NotFoundException(WEBSITE_MESSAGES.CONTENT_NOT_FOUND);
    await this.repo.deleteContent(id);
  }
}

// ───────────────────────── Cơ sở liên kết ─────────────────────────

@Injectable()
export class ListPartnersUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    query: PartnerQueryDto,
    publicOnly: boolean,
  ): Promise<PartnerResponseDto[]> {
    const list = await this.repo.listPartners({
      type: query.type,
      province: query.province?.trim() || undefined,
      search: query.q?.trim() || undefined,
      onlyActive: publicOnly,
    });
    return list.map(toPartnerDto);
  }
}

@Injectable()
export class UpsertPartnerUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    id: string | null,
    dto: UpsertPartnerDto,
  ): Promise<PartnerResponseDto> {
    const existing = id ? await this.repo.findPartner(id) : null;
    if (id && !existing)
      throw new NotFoundException(WEBSITE_MESSAGES.PARTNER_NOT_FOUND);
    const saved = await this.repo.savePartner(id, {
      type: dto.type,
      name: dto.name.trim(),
      organization: trimOrNull(dto.organization),
      specialty: trimOrNull(dto.specialty),
      province: trimOrNull(dto.province),
      district: trimOrNull(dto.district),
      address: trimOrNull(dto.address),
      phone: trimOrNull(dto.phone),
      workingHours: trimOrNull(dto.workingHours),
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      acceptsReferral: dto.acceptsReferral ?? false,
      acceptsInsurance: dto.acceptsInsurance ?? false,
      open24h: dto.open24h ?? false,
      homeDelivery: dto.homeDelivery ?? false,
      isActive: dto.isActive ?? true,
    });
    return toPartnerDto(saved);
  }
}

@Injectable()
export class DeletePartnerUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(id: string): Promise<void> {
    if (!(await this.repo.findPartner(id)))
      throw new NotFoundException(WEBSITE_MESSAGES.PARTNER_NOT_FOUND);
    await this.repo.deletePartner(id);
  }
}

// ───────────────────────── Cấu hình ─────────────────────────

@Injectable()
export class GetSiteSettingsUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(): Promise<Record<string, unknown>> {
    const all = await this.repo.getSettings();
    return Object.fromEntries(SETTING_KEYS.map((k) => [k, all[k] ?? null]));
  }
}

@Injectable()
export class UpdateSiteSettingUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    key: string,
    value: unknown,
    userId: string | null,
  ): Promise<Record<string, unknown>> {
    if (!(SETTING_KEYS as string[]).includes(key))
      throw new BadRequestException(WEBSITE_MESSAGES.SETTING_KEY_INVALID);
    await this.repo.saveSetting(key, value, userId);
    return { [key]: value };
  }
}

// ───────────────────────── Hồ sơ công khai ─────────────────────────

@Injectable()
export class UpsertStaffProfileUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    staffId: string,
    dto: UpsertStaffProfileDto,
  ): Promise<StaffProfileResponseDto> {
    if (!(await this.repo.findDirectoryStaff(staffId)))
      throw new NotFoundException(WEBSITE_MESSAGES.STAFF_NOT_FOUND);
    const existing = (await this.repo.listStaffProfiles()).find(
      (p) => p.staffId === staffId,
    );
    const profile: StaffPublicProfile = {
      staffId,
      bio:
        dto.bio !== undefined ? trimOrNull(dto.bio) : (existing?.bio ?? null),
      languages:
        dto.languages !== undefined
          ? cleanList(dto.languages)
          : (existing?.languages ?? []),
      expertise:
        dto.expertise !== undefined
          ? cleanList(dto.expertise)
          : (existing?.expertise ?? []),
      practiceSinceYear:
        dto.practiceSinceYear !== undefined
          ? dto.practiceSinceYear
          : (existing?.practiceSinceYear ?? null),
      familyCapacity:
        dto.familyCapacity !== undefined
          ? dto.familyCapacity
          : (existing?.familyCapacity ?? null),
      isAcceptingFamilies:
        dto.isAcceptingFamilies ?? existing?.isAcceptingFamilies ?? true,
      isListed: dto.isListed ?? existing?.isListed ?? true,
      fiveStarRate:
        dto.fiveStarRate !== undefined
          ? dto.fiveStarRate
          : (existing?.fiveStarRate ?? null),
    };
    return toStaffProfileDto(await this.repo.saveStaffProfile(profile));
  }
}

@Injectable()
export class ListStaffProfilesUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(): Promise<StaffProfileResponseDto[]> {
    return (await this.repo.listStaffProfiles()).map(toStaffProfileDto);
  }
}

@Injectable()
export class UpsertBranchProfileUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(
    branchId: string,
    dto: UpsertBranchProfileDto,
  ): Promise<BranchProfileResponseDto> {
    const branches = await this.repo.listDirectoryBranches();
    if (!branches.some((b) => b.id === branchId))
      throw new NotFoundException(WEBSITE_MESSAGES.BRANCH_NOT_FOUND);
    const existing = (await this.repo.listBranchProfiles()).find(
      (p) => p.branchId === branchId,
    );
    const profile: BranchPublicProfile = {
      branchId,
      region:
        dto.region !== undefined ? dto.region : (existing?.region ?? null),
      serviceArea:
        dto.serviceArea !== undefined
          ? trimOrNull(dto.serviceArea)
          : (existing?.serviceArea ?? null),
      latitude:
        dto.latitude !== undefined
          ? dto.latitude
          : (existing?.latitude ?? null),
      longitude:
        dto.longitude !== undefined
          ? dto.longitude
          : (existing?.longitude ?? null),
    };
    return toBranchProfileDto(await this.repo.saveBranchProfile(profile));
  }
}

@Injectable()
export class ListBranchProfilesUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(): Promise<BranchProfileResponseDto[]> {
    return (await this.repo.listBranchProfiles()).map(toBranchProfileDto);
  }
}
