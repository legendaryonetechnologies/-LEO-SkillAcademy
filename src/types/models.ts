export type UserRole =
  | 'owner'
  | 'coordinator'
  | 'instructor'
  | 'student_demo'
  | 'accountant';

export type ModuleKey =
  | 'dashboard'
  | 'courses'
  | 'batches'
  | 'students'
  | 'attendance'
  | 'assessments'
  | 'fees'
  | 'reports'
  | 'settings';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export type AssessmentMethod =
  | 'Written Exam'
  | 'Practical Lab'
  | 'Capstone Project'
  | 'Viva & Demo'
  | 'Mixed Evaluation';

export type BatchStatus = 'Draft' | 'Open' | 'In Progress' | 'Completed' | 'Cancelled' | 'Archived';
export type SessionStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'Rescheduled';
export type StudentStatus =
  | 'Inquiry'
  | 'Enrolled'
  | 'Active'
  | 'On Hold'
  | 'Completed'
  | 'Withdrawn'
  | 'Archived';

export type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';
export type CompletionStatus = 'Not Started' | 'In Progress' | 'Submitted' | 'Completed' | 'Reviewed';

export type AssessmentStatus =
  | 'Pending Evaluation'
  | 'Evaluated'
  | 'Eligible'
  | 'Not Eligible'
  | 'Certificate Issued'
  | 'Revoked'
  | 'Archived';

export type FeeReceiptStatus = 'Draft' | 'Posted' | 'Partial' | 'Paid' | 'Voided' | 'Refunded';
export type PayoutStatus = 'Draft' | 'Approved' | 'Paid' | 'Voided';

export interface BaseEntity {
  id: string;
  refId: string;
  createdAt: string;
  updatedAt: string;
  archived?: boolean;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  active: boolean;
}

export interface Instructor {
  id: string;
  refId: string;
  name: string;
  specialization: string;
  email: string;
  phone: string;
  branchId: string;
  sessionRate: number;
  active: boolean;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  branchId: string;
  capacity: number;
  type: 'Classroom' | 'Computer Lab' | 'Seminar Hall' | 'Online Studio';
  active: boolean;
}

// 01. Courses & Curriculum
export interface CourseModuleItem {
  id: string;
  code: string;
  title: string;
  hours: number;
  order: number;
  deliverable: string;
}

export interface Course extends BaseEntity {
  name: string;
  version: string;
  category: string;
  modules: CourseModuleItem[];
  durationHours: number;
  prerequisites: string;
  fee: number;
  assessmentMethod: AssessmentMethod;
  passThreshold: number;
  attendanceThreshold: number;
  active: boolean;
  description: string;
  branchId: string;
}

// 02. Batches & Sessions
export interface Batch extends BaseEntity {
  name: string;
  courseId: string;
  instructorId: string;
  roomId: string;
  branchId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  scheduleDays: string; // e.g., "Mon, Wed, Fri"
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  capacity: number;
  status: BatchStatus;
  notes?: string;
}

export interface ScheduledSession extends BaseEntity {
  batchId: string;
  courseId: string;
  moduleId?: string;
  instructorId: string;
  roomId: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status: SessionStatus;
  topicNotes?: string;
}

// 03. Students & Enrolment
export interface TransferHistoryItem {
  id: string;
  fromBatchId: string;
  toBatchId: string;
  date: string;
  reason: string;
  byRole: UserRole;
}

export interface StudentEnrolment extends BaseEntity {
  studentAlias: string;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  branchId: string;
  courseId: string;
  batchId: string;
  enrolmentDate: string; // YYYY-MM-DD
  status: StudentStatus;
  feePlanAmount: number; // historical course fee snapshot at enrolment
  discountAmount: number;
  installments: number;
  guardianContact?: string;
  notes?: string;
  transferHistory: TransferHistoryItem[];
}

// 04. Attendance & Progress
export interface AttendanceProgress extends BaseEntity {
  sessionId: string;
  batchId: string;
  studentId: string;
  moduleId?: string;
  attendanceStatus: AttendanceStatus;
  assignmentTitle: string;
  completionStatus: CompletionStatus;
  completionPercent: number; // 0-100
  remarks: string;
}

// 05. Assessment & Certificates
export interface AssessmentRecord extends BaseEntity {
  courseId: string;
  batchId: string;
  studentId: string;
  testName: string;
  assessmentDate: string; // YYYY-MM-DD
  marksAwarded: number;
  marksMax: number;
  passThreshold: number; // percentage snapshot
  attendanceThreshold: number; // percentage snapshot
  computedAttendancePercent: number;
  computedScorePercent: number;
  certificateId?: string;
  issuedAt?: string;
  status: AssessmentStatus;
  remarks?: string;
}

// 06. Fees & Instructor Accounts
export interface FeeLineItem {
  id: string;
  label: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface PaymentEntry {
  id: string;
  date: string;
  amount: number;
  method: 'UPI (Demo)' | 'Bank Transfer (Demo)' | 'Cash (Demo)' | 'Card (Demo)';
  reference: string;
  note?: string;
}

export interface FeeReceipt extends BaseEntity {
  enrolmentId: string;
  studentId: string;
  courseId: string;
  batchId: string;
  branchId: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  lineItems: FeeLineItem[];
  subtotal: number;
  discount: number;
  taxRate: number; // percentage
  taxAmount: number;
  payable: number;
  paid: number;
  due: number;
  status: FeeReceiptStatus;
  payments: PaymentEntry[];
  notes?: string;
}

export interface InstructorPayout extends BaseEntity {
  instructorId: string;
  branchId: string;
  period: string; // e.g., "Dec 2026"
  sessionsCompleted: number;
  sessionRate: number;
  adjustments: number;
  totalAmount: number;
  paidAmount: number;
  status: PayoutStatus;
  notes?: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  actorName: string;
  module: ModuleKey | 'system';
  action: string;
  entityRef: string;
  entityId?: string;
  summary: string;
}

export interface NotificationItem {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  read: boolean;
  link?: string;
}

export interface BusinessProfile {
  instituteName: string;
  legalName: string;
  tagline: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstDemoLabel: string;
  signatoryName: string;
  signatoryTitle: string;
}

export interface ReferenceFormats {
  coursePrefix: string;
  batchPrefix: string;
  sessionPrefix: string;
  studentPrefix: string;
  attendancePrefix: string;
  assessmentPrefix: string;
  certificatePrefix: string;
  feeReceiptPrefix: string;
  payoutPrefix: string;
}

export interface PolicySettings {
  defaultTaxRate: number;
  defaultPassThreshold: number;
  defaultAttendanceThreshold: number;
  currencyCode: 'INR';
  dateFormat: 'dd MMM yyyy' | 'dd/MM/yyyy' | 'yyyy-MM-dd';
  operatingDays: string;
  operatingHours: string;
  holidays: string[];
  enableConflictCheck: boolean;
  lowOccupancyThreshold: number;
}

export interface AppSettings {
  profile: BusinessProfile;
  formats: ReferenceFormats;
  policies: PolicySettings;
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeBranchId: string; // 'all' or branch id
  sidebarCollapsed: boolean;
}

export interface AcademyStateData {
  schemaVersion: number;
  branches: Branch[];
  instructors: Instructor[];
  rooms: Room[];
  courses: Course[];
  batches: Batch[];
  sessions: ScheduledSession[];
  students: StudentEnrolment[];
  attendance: AttendanceProgress[];
  assessments: AssessmentRecord[];
  feeReceipts: FeeReceipt[];
  instructorPayouts: InstructorPayout[];
  activityLog: ActivityLogEntry[];
  notifications: NotificationItem[];
  settings: AppSettings;
}
