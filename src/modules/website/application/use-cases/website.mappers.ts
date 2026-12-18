import type {
  BranchPublicProfile,
  HealthContent,
  MembershipBenefit,
  MembershipPackage,
  MembershipRegistration,
  PartnerFacility,
  StaffPublicProfile,
  SupportRequest,
} from '../../domain/entities/website.models';
import type {
  BenefitResponseDto,
  BranchProfileResponseDto,
  ContentResponseDto,
  PackageResponseDto,
  PartnerResponseDto,
  RegistrationReceiptDto,
  RegistrationResponseDto,
  StaffProfileResponseDto,
  SupportReceiptDto,
  SupportResponseDto,
} from '../dtos/website.dto';

export const toPackageDto = (p: MembershipPackage): PackageResponseDto => ({
  ...p,
  perks: [...p.perks],
});

export const toBenefitDto = (b: MembershipBenefit): BenefitResponseDto => ({
  ...b,
  values: { ...b.values },
});

export const toContentDto = (c: HealthContent): ContentResponseDto => ({
  ...c,
});

export const toPartnerDto = (p: PartnerFacility): PartnerResponseDto => ({
  ...p,
});

export const toRegistrationDto = (
  r: MembershipRegistration,
): RegistrationResponseDto => ({
  id: r.id,
  code: r.code,
  packageId: r.packageId,
  packageName: r.packageName,
  doctorId: r.doctorId,
  doctorName: r.doctorName,
  branchId: r.branchId,
  branchName: r.branchName,
  memberCount: r.memberCount,
  fullName: r.fullName,
  phone: r.phone,
  note: r.note,
  paymentMethod: r.paymentMethod ?? null,
  householdId: r.householdId ?? null,
  quotedAmount: r.quotedAmount,
  status: r.status,
  staffNote: r.staffNote,
  activatedAt: r.activatedAt,
  createdAt: r.createdAt,
});

export const toRegistrationReceipt = (
  r: MembershipRegistration,
  packageName: string,
): RegistrationReceiptDto => ({
  code: r.code,
  packageName,
  memberCount: r.memberCount,
  quotedAmount: r.quotedAmount,
  paymentMethod: r.paymentMethod ?? null,
  status: r.status,
});

export const toSupportDto = (s: SupportRequest): SupportResponseDto => ({
  id: s.id,
  code: s.code,
  fullName: s.fullName,
  phone: s.phone,
  topic: s.topic,
  content: s.content,
  status: s.status,
  staffNote: s.staffNote,
  resolvedAt: s.resolvedAt,
  createdAt: s.createdAt,
});

export const toSupportReceipt = (s: SupportRequest): SupportReceiptDto => ({
  code: s.code,
  status: s.status,
});

export const toStaffProfileDto = (
  p: StaffPublicProfile,
): StaffProfileResponseDto => ({ ...p });

export const toBranchProfileDto = (
  p: BranchPublicProfile,
): BranchProfileResponseDto => ({ ...p });

export const trimOrNull = (value: string | null | undefined): string | null => {
  const t = value?.trim();
  return t ? t : null;
};

export const cleanList = (items: string[] | undefined): string[] =>
  (items ?? []).map((s) => s.trim()).filter(Boolean);
