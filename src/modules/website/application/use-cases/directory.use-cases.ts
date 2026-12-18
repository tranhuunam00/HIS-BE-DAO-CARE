import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  PATIENT_VISIT_STATUS,
  STAFF_TITLE,
} from '../../../../common/constants/workflow.constants';
import {
  nowClinicTime,
  todayIsoDate,
} from '../../../../common/database/sequence.helpers';
import { WEB_WAITING_STATUSES } from './website.status';
import {
  WEBSITE_MESSAGES,
  WEEK_DAYS,
} from '../../domain/constants/website.constants';
import type {
  DirectoryStaff,
  ScheduleEntry,
  StaffPublicProfile,
} from '../../domain/entities/website.models';
import {
  acceptsNewFamilies,
  branchLiveStatus,
  countFreeSlots,
  isOpenAt,
  remainingSlots,
  retentionPercent,
  toMinutes,
  yearsOfExperience,
} from '../../domain/policies/website.policies';
import {
  IWebsiteRepositoryToken,
  type IWebsiteRepository,
} from '../../domain/repositories/website.repository.interface';
import type {
  PublicBranchDto,
  PublicDoctorDto,
  ScheduleDayDto,
  WebsiteStatsDto,
} from '../dtos/website.dto';

/** Gộp tên tỉnh để đếm: bỏ dấu, bỏ tiền tố "TP."/"Thành phố". */
export function provinceKey(province: string | null | undefined): string {
  return String(province ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/^(tp\.?|thanh pho)\s*/i, '')
    .trim()
    .toLowerCase();
}

function groupSchedule(entries: ScheduleEntry[]): ScheduleDayDto[] {
  return WEEK_DAYS.map((day) => ({
    dayOfWeek: day,
    shifts: entries
      .filter((e) => e.dayOfWeek === day)
      .sort(
        (a, b) => (toMinutes(a.startTime) ?? 0) - (toMinutes(b.startTime) ?? 0),
      )
      .map((e) => ({
        shiftName: e.shiftName,
        startTime: e.startTime,
        endTime: e.endTime,
        branchName: e.branchName,
      })),
  })).filter((d) => d.shifts.length > 0);
}

function buildDoctor(
  staff: DirectoryStaff,
  profile: StaffPublicProfile | undefined,
  households: number,
  visitCounts: number[],
  schedule: ScheduleEntry[],
  currentYear: number,
): PublicDoctorDto {
  return {
    id: staff.id,
    fullName: staff.fullName,
    academicTitle: staff.academicTitle,
    degree: staff.degree,
    avatarUrl: staff.avatarUrl,
    gender: staff.gender,
    title: staff.title,
    assignments: staff.assignments,
    bio: profile?.bio ?? null,
    languages: profile?.languages ?? [],
    expertise: profile?.expertise ?? [],
    specialtyLevel: profile?.specialtyLevel ?? null,
    specialtyGroup: profile?.specialtyGroup ?? null,
    focusAreas: profile?.focusAreas ?? [],
    yearsOfExperience: yearsOfExperience(
      profile?.practiceSinceYear,
      currentYear,
    ),
    activeHouseholds: households,
    familyCapacity: profile?.familyCapacity ?? null,
    acceptingFamilies: acceptsNewFamilies(
      profile?.isAcceptingFamilies ?? true,
      profile?.familyCapacity,
      households,
    ),
    retentionPercent: retentionPercent(visitCounts),
    fiveStarRate: profile?.fiveStarRate ?? null,
    completedVisits: visitCounts.reduce((a, b) => a + b, 0),
    weeklySchedule: groupSchedule(schedule),
  };
}

@Injectable()
export class ListPublicDoctorsUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  /** Bác sĩ đang hoạt động, trừ người được đặt ẩn khỏi website. */
  async execute(now: Date = new Date()): Promise<PublicDoctorDto[]> {
    const doctors = await this.repo.listDirectoryStaff(STAFF_TITLE.DOCTOR);
    const profiles = new Map(
      (await this.repo.listStaffProfiles()).map((p) => [p.staffId, p]),
    );
    const listed = doctors.filter(
      (d) => profiles.get(d.id)?.isListed !== false,
    );
    const ids = listed.map((d) => d.id);
    const [households, visits, schedules] = await Promise.all([
      this.repo.countActiveHouseholds(),
      this.repo.completedVisitsByDoctor(ids, PATIENT_VISIT_STATUS.COMPLETED),
      this.repo.listSchedules(ids),
    ]);
    const year = now.getFullYear();
    return listed.map((d) =>
      buildDoctor(
        d,
        profiles.get(d.id),
        households[d.id] ?? 0,
        visits[d.id] ?? [],
        schedules.filter((s) => s.staffId === d.id),
        year,
      ),
    );
  }
}

@Injectable()
export class GetPublicDoctorUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(id: string, now: Date = new Date()): Promise<PublicDoctorDto> {
    const staff = await this.repo.findDirectoryStaff(id);
    const profile = (await this.repo.listStaffProfiles()).find(
      (p) => p.staffId === id,
    );
    if (
      !staff ||
      staff.title !== STAFF_TITLE.DOCTOR ||
      profile?.isListed === false
    ) {
      throw new NotFoundException(WEBSITE_MESSAGES.DOCTOR_NOT_FOUND);
    }
    const [households, visits, schedules] = await Promise.all([
      this.repo.countActiveHouseholds(),
      this.repo.completedVisitsByDoctor([id], PATIENT_VISIT_STATUS.COMPLETED),
      this.repo.listSchedules([id]),
    ]);
    return buildDoctor(
      staff,
      profile,
      households[id] ?? 0,
      visits[id] ?? [],
      schedules,
      now.getFullYear(),
    );
  }
}

@Injectable()
export class ListPublicBranchesUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  /** Chi nhánh đang hoạt động kèm tình trạng tiếp nhận theo thời gian thực. */
  async execute(now: Date = new Date()): Promise<PublicBranchDto[]> {
    const today = todayIsoDate(now);
    const time = nowClinicTime(now);
    const [branches, profiles, doctors, booked, waiting] = await Promise.all([
      this.repo.listDirectoryBranches(),
      this.repo.listBranchProfiles(),
      this.repo.listDirectoryStaff(STAFF_TITLE.DOCTOR),
      this.repo.countAppointmentsByBranchAndStart(today),
      this.repo.countWaitingByBranch(today, WEB_WAITING_STATUSES),
    ]);
    const profileOf = new Map(profiles.map((p) => [p.branchId, p]));
    return branches.map((b) => {
      const p = profileOf.get(b.id);
      const doctorCount = doctors.filter((d) =>
        d.assignments.some((a) => a.branchId === b.id),
      ).length;
      const open = isOpenAt(b.openTime, b.closeTime, time);
      const slots = remainingSlots(b.openTime, b.closeTime, time);
      const live = branchLiveStatus(open, waiting[b.id] ?? 0);
      return {
        ...b,
        region: p?.region ?? null,
        serviceArea: p?.serviceArea ?? null,
        latitude: p?.latitude ?? null,
        longitude: p?.longitude ?? null,
        doctorCount,
        freeSlotsToday: countFreeSlots(slots, booked[b.id] ?? {}, doctorCount),
        waitingCount: waiting[b.id] ?? 0,
        liveStatus: live.status,
        estimatedWaitMinutes: live.estimatedWaitMinutes,
      };
    });
  }
}

@Injectable()
export class GetWebsiteStatsUseCase {
  constructor(
    @Inject(IWebsiteRepositoryToken) private readonly repo: IWebsiteRepository,
  ) {}

  async execute(): Promise<WebsiteStatsDto> {
    const [branches, doctors, households, partners, profiles] =
      await Promise.all([
        this.repo.listDirectoryBranches(),
        this.repo.listDirectoryStaff(STAFF_TITLE.DOCTOR),
        this.repo.countAllActiveHouseholds(),
        this.repo.countPartners(),
        this.repo.listStaffProfiles(),
      ]);
    const hidden = new Set(
      profiles.filter((p) => !p.isListed).map((p) => p.staffId),
    );
    const provinces = new Set(
      branches.map((b) => provinceKey(b.province)).filter(Boolean),
    );
    const opens = branches
      .map((b) => toMinutes(b.openTime))
      .filter((m): m is number => m != null);
    const closes = branches
      .map((b) => toMinutes(b.closeTime))
      .filter((m): m is number => m != null);
    const fmt = (m: number) =>
      `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    return {
      branches: branches.length,
      provinces: provinces.size,
      doctors: doctors.filter((d) => !hidden.has(d.id)).length,
      households,
      partners,
      earliestOpen: opens.length ? fmt(Math.min(...opens)) : null,
      latestClose: closes.length ? fmt(Math.max(...closes)) : null,
    };
  }
}
