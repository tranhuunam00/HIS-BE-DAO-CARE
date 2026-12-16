import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  DeleteBenefitUseCase,
  DeleteContentUseCase,
  DeletePartnerUseCase,
  GetContentUseCase,
  GetPackageCatalogUseCase,
  GetSiteSettingsUseCase,
  ListBranchProfilesUseCase,
  ListContentsUseCase,
  ListPartnersUseCase,
  ListStaffProfilesUseCase,
  UpdateSiteSettingUseCase,
  UpsertBenefitUseCase,
  UpsertBranchProfileUseCase,
  UpsertContentUseCase,
  UpsertPackageUseCase,
  UpsertPartnerUseCase,
  UpsertStaffProfileUseCase,
} from '../catalog.use-cases';
import {
  FakeWebsiteRepository,
  makeBranch,
  makeDoctor,
  makePackage,
} from './fake-website.repository';

describe('website catalog use cases', () => {
  let repo: FakeWebsiteRepository;
  beforeEach(() => {
    repo = new FakeWebsiteRepository();
  });

  describe('packages', () => {
    it('hides inactive packages and their benefit values from the public catalog', async () => {
      const on = makePackage({ code: 'on' });
      const off = makePackage({ code: 'off', isActive: false });
      repo.packages = [on, off];
      repo.benefits = [
        {
          id: 'b1',
          label: 'Tư vấn',
          values: { [on.id]: '✓', [off.id]: '✓' },
          sortOrder: 1,
          isActive: true,
        },
      ];
      const pub = await new GetPackageCatalogUseCase(repo).execute(true);
      expect(pub.packages.map((p) => p.code)).toEqual(['on']);
      expect(Object.keys(pub.benefits[0].values)).toEqual([on.id]);
      const admin = await new GetPackageCatalogUseCase(repo).execute(false);
      expect(admin.packages).toHaveLength(2);
    });

    it('creates and updates a package, keeping baseMembers within maxMembers', async () => {
      const uc = new UpsertPackageUseCase(repo);
      const created = await uc.execute(null, {
        code: ' fam ',
        name: ' Gia đình ',
        maxMembers: 4,
        baseMembers: 9,
        priceAmount: 1000,
        perks: [' a ', ''],
      });
      expect(created).toMatchObject({
        code: 'fam',
        name: 'Gia đình',
        baseMembers: 4,
        maxMembers: 4,
        priceAmount: 1000,
        perks: ['a'],
      });
      const updated = await uc.execute(created.id, {
        code: 'fam',
        name: 'Gia đình 2',
      });
      expect(updated).toMatchObject({
        name: 'Gia đình 2',
        maxMembers: 4,
        perks: ['a'],
        priceAmount: null,
      });
    });

    it('rejects duplicate codes and unknown ids', async () => {
      const uc = new UpsertPackageUseCase(repo);
      repo.packages = [makePackage({ code: 'dup' })];
      await expect(
        uc.execute(null, { code: 'dup', name: 'X' }),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(
        uc.execute('missing', { code: 'n', name: 'X' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('benefits', () => {
    it('creates, updates and deletes a comparison row', async () => {
      const upsert = new UpsertBenefitUseCase(repo);
      const b = await upsert.execute(null, {
        label: ' Khám tại nhà ',
        values: { p1: ' ✓ ' },
      });
      expect(b).toMatchObject({
        label: 'Khám tại nhà',
        values: { p1: '✓' },
        isActive: true,
      });
      const b2 = await upsert.execute(b.id, {
        label: 'Khám tại nhà',
        sortOrder: 3,
      });
      expect(b2).toMatchObject({ values: { p1: '✓' }, sortOrder: 3 });
      await new DeleteBenefitUseCase(repo).execute(b.id);
      expect(repo.benefits).toHaveLength(0);
      await expect(
        new DeleteBenefitUseCase(repo).execute(b.id),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        upsert.execute('nope', { label: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('contents', () => {
    const base = { kind: 'ARTICLE', slug: 'bai-1', title: ' Bài 1 ' };

    it('creates content, drops season-only fields for other kinds and enforces unique slugs', async () => {
      const uc = new UpsertContentUseCase(repo);
      const c = await uc.execute(null, {
        ...base,
        months: 'Tháng 1',
        monthNumbers: [1],
        bullets: [' x ', ''],
      });
      expect(c).toMatchObject({
        title: 'Bài 1',
        months: null,
        monthNumbers: [],
        bullets: ['x'],
        isPublished: true,
      });
      await expect(uc.execute(null, { ...base })).rejects.toBeInstanceOf(
        ConflictException,
      );
      const season = await uc.execute(null, {
        kind: 'SEASON',
        slug: 'mua-dong',
        title: 'Mùa đông',
        months: 'Tháng 12 – 2',
        monthNumbers: [12, 1, 1],
      });
      expect(season).toMatchObject({
        months: 'Tháng 12 – 2',
        monthNumbers: [12, 1],
      });
    });

    it('validates the reviewer is a real staff member', async () => {
      const uc = new UpsertContentUseCase(repo);
      await expect(
        uc.execute(null, {
          ...base,
          reviewerStaffId: '00000000-0000-0000-0000-000000000000',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      const doctor = makeDoctor();
      repo.staff = [doctor];
      await expect(
        uc.execute(null, { ...base, reviewerStaffId: doctor.id }),
      ).resolves.toMatchObject({ reviewerStaffId: doctor.id });
    });

    it('lists published content for the website and hides drafts by slug', async () => {
      const uc = new UpsertContentUseCase(repo);
      await uc.execute(null, { ...base, slug: 'pub', showOnHome: true });
      const draft = await uc.execute(null, {
        ...base,
        slug: 'draft',
        isPublished: false,
      });
      expect(
        (
          await new ListContentsUseCase(repo).execute({ home: 'true' }, true)
        ).map((c) => c.slug),
      ).toEqual(['pub']);
      expect(
        await new ListContentsUseCase(repo).execute({}, false),
      ).toHaveLength(2);
      await expect(
        new GetContentUseCase(repo).execute('draft', true),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        new GetContentUseCase(repo).execute(draft.id, false),
      ).resolves.toMatchObject({ slug: 'draft' });
      await expect(
        new UpsertContentUseCase(repo).execute('missing', {
          ...base,
          slug: 'z',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await new DeleteContentUseCase(repo).execute(draft.id);
      await expect(
        new DeleteContentUseCase(repo).execute(draft.id),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('partners', () => {
    it('creates, filters, updates and deletes partners', async () => {
      const uc = new UpsertPartnerUseCase(repo);
      const p = await uc.execute(null, {
        type: 'HOSPITAL',
        name: ' BV A ',
        acceptsReferral: true,
      });
      await uc.execute(null, {
        type: 'PHARMACY',
        name: 'NT B',
        isActive: false,
      });
      expect(p).toMatchObject({
        name: 'BV A',
        acceptsReferral: true,
        isActive: true,
        latitude: null,
      });
      expect(
        await new ListPartnersUseCase(repo).execute({}, true),
      ).toHaveLength(1);
      expect(
        await new ListPartnersUseCase(repo).execute(
          { type: 'PHARMACY' },
          false,
        ),
      ).toHaveLength(1);
      await expect(
        uc.execute('missing', { type: 'CLINIC', name: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await new DeletePartnerUseCase(repo).execute(p.id);
      await expect(
        new DeletePartnerUseCase(repo).execute(p.id),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('settings', () => {
    it('returns every known key and only accepts known keys', async () => {
      await new UpdateSiteSettingUseCase(repo).execute(
        'contact',
        { hotline: '1900' },
        'u1',
      );
      const all = await new GetSiteSettingsUseCase(repo).execute();
      expect(all.contact).toEqual({ hotline: '1900' });
      expect(all).toHaveProperty('leaders', null);
      await expect(
        new UpdateSiteSettingUseCase(repo).execute('evil', 1, null),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('public profiles', () => {
    it('upserts a staff profile, keeping fields that were not sent', async () => {
      const doctor = makeDoctor();
      repo.staff = [doctor];
      const uc = new UpsertStaffProfileUseCase(repo);
      await uc.execute(doctor.id, {
        languages: [' Việt ', 'Anh'],
        familyCapacity: 200,
      });
      const p = await uc.execute(doctor.id, { bio: ' Tiểu sử ' });
      expect(p).toMatchObject({
        bio: 'Tiểu sử',
        languages: ['Việt', 'Anh'],
        familyCapacity: 200,
        isAcceptingFamilies: true,
        isListed: true,
      });
      expect(await new ListStaffProfilesUseCase(repo).execute()).toHaveLength(
        1,
      );
      await expect(uc.execute('missing', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('upserts a branch profile only for an active branch', async () => {
      const b = makeBranch();
      repo.branches = [b];
      const uc = new UpsertBranchProfileUseCase(repo);
      await uc.execute(b.id, { region: 'NORTH', latitude: 21.0 });
      const p = await uc.execute(b.id, { serviceArea: ' Gộp A, B ' });
      expect(p).toEqual({
        branchId: b.id,
        region: 'NORTH',
        serviceArea: 'Gộp A, B',
        latitude: 21.0,
        longitude: null,
      });
      expect(await new ListBranchProfilesUseCase(repo).execute()).toHaveLength(
        1,
      );
      await expect(uc.execute('missing', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
