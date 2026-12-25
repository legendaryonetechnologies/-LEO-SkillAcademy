import type { ModuleKey, PermissionAction, UserRole } from '@/types/models';

export interface RoleMeta {
  key: UserRole;
  label: string;
  actorName: string;
  shortDesc: string;
  badgeColor: string;
}

export const ROLE_LIST: RoleMeta[] = [
  {
    key: 'owner',
    label: 'Institute Owner',
    actorName: 'Aravindhan Sundaram',
    shortDesc: 'Full access across all branches, approvals, finance, and settings',
    badgeColor: 'bg-brand-100 text-brand-800 dark:bg-brand-900/40 dark:text-brand-300',
  },
  {
    key: 'coordinator',
    label: 'Coordinator',
    actorName: 'Priya Venkatesh',
    shortDesc: 'Manages courses, batches, schedules, enrolments, and attendance',
    badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
  },
  {
    key: 'instructor',
    label: 'Instructor',
    actorName: 'Karthik Rajagopal',
    shortDesc: 'Marks attendance, updates progress, evaluates tests and views schedules',
    badgeColor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  },
  {
    key: 'student_demo',
    label: 'Student Demo',
    actorName: 'Kavya Subramanian (Demo)',
    shortDesc: 'Read-only preview of courses, timetable, progress, and certificates',
    badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  {
    key: 'accountant',
    label: 'Accountant',
    actorName: 'Meenakshi Balasubramanian',
    shortDesc: 'Handles fee receipts, collections, instructor payouts, and financial reports',
    badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
];

export const ROLE_META_MAP: Record<UserRole, RoleMeta> = ROLE_LIST.reduce(
  (acc, r) => ({ ...acc, [r.key]: r }),
  {} as Record<UserRole, RoleMeta>,
);

type PermissionMatrix = Record<UserRole, Record<ModuleKey, PermissionAction[]>>;

export const PERMISSION_MATRIX: PermissionMatrix = {
  owner: {
    dashboard: ['view', 'export'],
    courses: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    batches: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    students: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    attendance: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    assessments: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    fees: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view', 'edit', 'approve'],
  },
  coordinator: {
    dashboard: ['view', 'export'],
    courses: ['view', 'create', 'edit', 'export'],
    batches: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    students: ['view', 'create', 'edit', 'approve', 'export'],
    attendance: ['view', 'create', 'edit', 'export'],
    assessments: ['view', 'create', 'edit', 'approve', 'export'],
    fees: ['view', 'create', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
  instructor: {
    dashboard: ['view'],
    courses: ['view'],
    batches: ['view'],
    students: ['view'],
    attendance: ['view', 'create', 'edit', 'export'],
    assessments: ['view', 'create', 'edit', 'export'],
    fees: ['view'],
    reports: ['view'],
    settings: [],
  },
  student_demo: {
    dashboard: ['view'],
    courses: ['view'],
    batches: ['view'],
    students: ['view'],
    attendance: ['view'],
    assessments: ['view'],
    fees: ['view'],
    reports: [],
    settings: [],
  },
  accountant: {
    dashboard: ['view', 'export'],
    courses: ['view'],
    batches: ['view'],
    students: ['view', 'export'],
    attendance: ['view'],
    assessments: ['view'],
    fees: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    reports: ['view', 'export'],
    settings: ['view'],
  },
};

export function can(role: UserRole, module: ModuleKey, action: PermissionAction): boolean {
  const perms = PERMISSION_MATRIX[role]?.[module] ?? [];
  return perms.includes(action);
}
