import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  AcademyStateData,
  ActivityLogEntry,
  AppSettings,
  AssessmentRecord,
  AttendanceProgress,
  Batch,
  Course,
  FeeReceipt,
  InstructorPayout,
  ModuleKey,
  NotificationItem,
  PaymentEntry,
  ScheduledSession,
  StudentEnrolment,
  UserRole,
} from '@/types/models';
import { createSeedData, SCHEMA_VERSION } from '@/data/seedData';
import { nextRefId, roundCurrency, todayISO, uid } from '@/lib/utils';
import {
  computeFeeTotals,
  computeStudentAttendanceStats,
  detectSessionConflicts,
  evaluateEligibility,
} from '@/lib/calculations';
import { ROLE_META_MAP } from '@/lib/permissions';

interface OpResult {
  ok: boolean;
  message: string;
  id?: string;
}

interface AcademyStore extends AcademyStateData {
  // Preferences & UI
  setActiveRole: (role: UserRole) => void;
  setActiveBranch: (branchId: string) => void;
  toggleTheme: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Courses
  addCourse: (data: Omit<Course, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateCourse: (id: string, patch: Partial<Course>) => OpResult;
  archiveCourse: (id: string, archive: boolean) => OpResult;
  duplicateCourse: (id: string) => OpResult;

  // Batches & Sessions
  addBatch: (data: Omit<Batch, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateBatch: (id: string, patch: Partial<Batch>) => OpResult;
  archiveBatch: (id: string, archive: boolean) => OpResult;
  addSession: (data: Omit<ScheduledSession, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateSession: (id: string, patch: Partial<ScheduledSession>) => OpResult;

  // Students
  addStudent: (
    data: Omit<StudentEnrolment, 'id' | 'refId' | 'createdAt' | 'updatedAt' | 'transferHistory'>,
    autoCreateReceipt?: boolean,
  ) => OpResult;
  updateStudent: (id: string, patch: Partial<StudentEnrolment>) => OpResult;
  transferStudentBatch: (studentId: string, toBatchId: string, reason: string) => OpResult;
  archiveStudent: (id: string, archive: boolean) => OpResult;

  // Attendance
  addAttendance: (data: Omit<AttendanceProgress, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateAttendance: (id: string, patch: Partial<AttendanceProgress>) => OpResult;
  bulkMarkAttendance: (sessionId: string, entries: Array<{ studentId: string; status: AttendanceProgress['attendanceStatus']; remarks?: string }>) => OpResult;

  // Assessments & Certificates
  addAssessment: (
    data: Pick<
      AssessmentRecord,
      'courseId' | 'batchId' | 'studentId' | 'testName' | 'assessmentDate' | 'marksAwarded' | 'marksMax' | 'passThreshold' | 'attendanceThreshold' | 'remarks'
    >,
  ) => OpResult;
  updateAssessment: (id: string, patch: Partial<AssessmentRecord>) => OpResult;
  recalculateAssessmentEligibility: (id: string) => OpResult;
  issueCertificate: (id: string) => OpResult;
  revokeCertificate: (id: string, reason: string) => OpResult;

  // Fees & Payouts
  addFeeReceipt: (data: Omit<FeeReceipt, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => OpResult;
  recordPayment: (receiptId: string, payment: Omit<PaymentEntry, 'id'>) => OpResult;
  voidReceipt: (receiptId: string, reason: string) => OpResult;
  addInstructorPayout: (data: Omit<InstructorPayout, 'id' | 'refId' | 'createdAt' | 'updatedAt'>) => OpResult;
  updatePayoutStatus: (id: string, status: InstructorPayout['status']) => OpResult;

  // Backup / Restore / Reset
  exportBackupData: () => AcademyStateData;
  restoreBackupData: (raw: unknown) => OpResult;
  resetDemoData: () => void;
}

const makeLog = (
  state: AcademyStateData,
  module: ModuleKey | 'system',
  action: string,
  entityRef: string,
  summary: string,
  entityId?: string,
): ActivityLogEntry => {
  const role = state.settings.activeRole;
  return {
    id: uid('act'),
    timestamp: new Date().toISOString(),
    actorRole: role,
    actorName: ROLE_META_MAP[role]?.actorName ?? 'Demo User',
    module,
    action,
    entityRef,
    entityId,
    summary,
  };
};

const makeNotif = (
  title: string,
  message: string,
  type: NotificationItem['type'] = 'info',
  link?: string,
): NotificationItem => ({
  id: uid('ntf'),
  timestamp: new Date().toISOString(),
  title,
  message,
  type,
  read: false,
  link,
});

export const useAcademyStore = create<AcademyStore>()(
  persist(
    (set, get) => ({
      ...createSeedData(),

      setActiveRole: (role) =>
        set((state) => ({
          settings: { ...state.settings, activeRole: role },
          activityLog: [
            makeLog(state, 'system', 'Role Switched', role, `Switched simulated demo role to ${ROLE_META_MAP[role].label}`),
            ...state.activityLog.slice(0, 199),
          ],
        })),

      setActiveBranch: (branchId) =>
        set((state) => ({ settings: { ...state.settings, activeBranchId: branchId } })),

      toggleTheme: () =>
        set((state) => ({
          settings: { ...state.settings, theme: state.settings.theme === 'dark' ? 'light' : 'dark' },
        })),

      setSidebarCollapsed: (collapsed) =>
        set((state) => ({ settings: { ...state.settings, sidebarCollapsed: collapsed } })),

      updateSettings: (patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            ...patch,
            profile: patch.profile ? { ...state.settings.profile, ...patch.profile } : state.settings.profile,
            formats: patch.formats ? { ...state.settings.formats, ...patch.formats } : state.settings.formats,
            policies: patch.policies ? { ...state.settings.policies, ...patch.policies } : state.settings.policies,
          },
          activityLog: [
            makeLog(state, 'settings', 'Updated Settings', 'CONFIG', 'Saved academy settings locally'),
            ...state.activityLog.slice(0, 199),
          ],
        })),

      markNotificationRead: (id) =>
        set((state) => ({
          notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
        })),

      markAllNotificationsRead: () =>
        set((state) => ({
          notifications: state.notifications.map((n) => ({ ...n, read: true })),
        })),

      // Courses
      addCourse: (data) => {
        const state = get();
        const duplicate = state.courses.some(
          (c) => !c.archived && c.name.toLowerCase() === data.name.toLowerCase() && c.version.toLowerCase() === data.version.toLowerCase(),
        );
        if (duplicate) {
          return { ok: false, message: 'A course with the same name and version already exists.' };
        }
        const now = new Date().toISOString();
        const id = uid('crs');
        const refId = nextRefId(state.settings.formats.coursePrefix, state.courses.map((c) => c.refId));
        const course: Course = { ...data, id, refId, createdAt: now, updatedAt: now };
        set({
          courses: [course, ...state.courses],
          activityLog: [makeLog(state, 'courses', 'Created Course', refId, `Added course "${course.name}" (${course.version})`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Course ${refId} created.`, id };
      },

      updateCourse: (id, patch) => {
        const state = get();
        const existing = state.courses.find((c) => c.id === id);
        if (!existing) return { ok: false, message: 'Course not found.' };
        const updated: Course = { ...existing, ...patch, updatedAt: new Date().toISOString() };
        set({
          courses: state.courses.map((c) => (c.id === id ? updated : c)),
          activityLog: [makeLog(state, 'courses', 'Updated Course', existing.refId, `Updated course "${updated.name}"`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Course ${existing.refId} updated.`, id };
      },

      archiveCourse: (id, archive) => {
        const state = get();
        const existing = state.courses.find((c) => c.id === id);
        if (!existing) return { ok: false, message: 'Course not found.' };
        set({
          courses: state.courses.map((c) =>
            c.id === id ? { ...c, archived: archive, active: !archive, updatedAt: new Date().toISOString() } : c,
          ),
          activityLog: [makeLog(state, 'courses', archive ? 'Archived Course' : 'Restored Course', existing.refId, `${archive ? 'Archived' : 'Restored'} "${existing.name}"`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Course ${existing.refId} ${archive ? 'archived' : 'restored'}.` };
      },

      duplicateCourse: (id) => {
        const state = get();
        const src = state.courses.find((c) => c.id === id);
        if (!src) return { ok: false, message: 'Course not found.' };
        const now = new Date().toISOString();
        const newId = uid('crs');
        const refId = nextRefId(state.settings.formats.coursePrefix, state.courses.map((c) => c.refId));
        const copy: Course = {
          ...src,
          id: newId,
          refId,
          name: `${src.name} (Copy)`,
          version: `${src.version}-draft`,
          modules: src.modules.map((m) => ({ ...m, id: uid('mod') })),
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        set({
          courses: [copy, ...state.courses],
          activityLog: [makeLog(state, 'courses', 'Duplicated Course', refId, `Duplicated from ${src.refId}`, newId), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Duplicated as ${refId}.`, id: newId };
      },

      // Batches
      addBatch: (data) => {
        const state = get();
        const now = new Date().toISOString();
        const id = uid('bat');
        const refId = nextRefId(state.settings.formats.batchPrefix, state.batches.map((b) => b.refId));
        const batch: Batch = { ...data, id, refId, createdAt: now, updatedAt: now };
        set({
          batches: [batch, ...state.batches],
          activityLog: [makeLog(state, 'batches', 'Created Batch', refId, `Scheduled batch "${batch.name}"`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Batch ${refId} created.`, id };
      },

      updateBatch: (id, patch) => {
        const state = get();
        const existing = state.batches.find((b) => b.id === id);
        if (!existing) return { ok: false, message: 'Batch not found.' };
        const updated: Batch = { ...existing, ...patch, updatedAt: new Date().toISOString() };
        set({
          batches: state.batches.map((b) => (b.id === id ? updated : b)),
          activityLog: [makeLog(state, 'batches', 'Updated Batch', existing.refId, `Updated batch "${updated.name}" (${updated.status})`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Batch ${existing.refId} updated.`, id };
      },

      archiveBatch: (id, archive) => {
        const state = get();
        const existing = state.batches.find((b) => b.id === id);
        if (!existing) return { ok: false, message: 'Batch not found.' };
        set({
          batches: state.batches.map((b) =>
            b.id === id ? { ...b, archived: archive, status: archive ? 'Archived' : 'Open', updatedAt: new Date().toISOString() } : b,
          ),
          activityLog: [makeLog(state, 'batches', archive ? 'Archived Batch' : 'Restored Batch', existing.refId, `${archive ? 'Archived' : 'Restored'} "${existing.name}"`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Batch ${existing.refId} ${archive ? 'archived' : 'restored'}.` };
      },

      addSession: (data) => {
        const state = get();
        if (state.settings.policies.enableConflictCheck && data.status !== 'Cancelled') {
          const conflicts = detectSessionConflicts(data, state.sessions);
          if (conflicts.length > 0) {
            return { ok: false, message: `Timetable conflict: ${conflicts[0].message}` };
          }
        }
        const now = new Date().toISOString();
        const id = uid('ses');
        const refId = nextRefId(state.settings.formats.sessionPrefix, state.sessions.map((s) => s.refId));
        const session: ScheduledSession = { ...data, id, refId, createdAt: now, updatedAt: now };
        set({
          sessions: [session, ...state.sessions],
          activityLog: [makeLog(state, 'batches', 'Scheduled Session', refId, `Scheduled "${session.title}" on ${session.date}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Session ${refId} scheduled.`, id };
      },

      updateSession: (id, patch) => {
        const state = get();
        const existing = state.sessions.find((s) => s.id === id);
        if (!existing) return { ok: false, message: 'Session not found.' };
        const candidate = { ...existing, ...patch };
        if (state.settings.policies.enableConflictCheck && candidate.status !== 'Cancelled') {
          const conflicts = detectSessionConflicts(candidate, state.sessions);
          if (conflicts.length > 0) {
            return { ok: false, message: `Timetable conflict: ${conflicts[0].message}` };
          }
        }
        set({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...candidate, updatedAt: new Date().toISOString() } : s,
          ),
          activityLog: [makeLog(state, 'batches', 'Updated Session', existing.refId, `Session status: ${candidate.status}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Session ${existing.refId} updated.` };
      },

      // Students
      addStudent: (data, autoCreateReceipt = true) => {
        const state = get();
        const dupEmail = state.students.some(
          (s) => !s.archived && s.email.toLowerCase() === data.email.toLowerCase(),
        );
        if (dupEmail) {
          return { ok: false, message: 'A student with this email already exists.' };
        }
        const batch = state.batches.find((b) => b.id === data.batchId);
        if (!batch) return { ok: false, message: 'Selected batch does not exist.' };
        const currentSeats = state.students.filter(
          (s) => !s.archived && s.batchId === batch.id && s.status !== 'Withdrawn' && s.status !== 'Archived' && s.status !== 'Inquiry',
        ).length;
        if (data.status !== 'Inquiry' && currentSeats >= batch.capacity) {
          return { ok: false, message: `Batch "${batch.name}" is at full capacity (${batch.capacity}/${batch.capacity}).` };
        }

        const now = new Date().toISOString();
        const id = uid('stu');
        const refId = nextRefId(state.settings.formats.studentPrefix, state.students.map((s) => s.refId));
        const student: StudentEnrolment = {
          ...data,
          id,
          refId,
          transferHistory: [],
          createdAt: now,
          updatedAt: now,
        };

        let nextReceipts = state.feeReceipts;
        if (autoCreateReceipt && data.status !== 'Inquiry' && data.feePlanAmount > 0) {
          const course = state.courses.find((c) => c.id === data.courseId);
          const recId = uid('fee');
          const recRef = nextRefId(state.settings.formats.feeReceiptPrefix, state.feeReceipts.map((r) => r.refId));
          const lineItems = [
            {
              id: uid('li'),
              label: `Course Tuition — ${course?.name ?? 'Program'}`,
              quantity: 1,
              rate: data.feePlanAmount,
              amount: data.feePlanAmount,
            },
          ];
          const taxRate = state.settings.policies.defaultTaxRate;
          const totals = computeFeeTotals(lineItems, data.discountAmount, taxRate, 0);
          const receipt: FeeReceipt = {
            id: recId,
            refId: recRef,
            enrolmentId: id,
            studentId: id,
            courseId: data.courseId,
            batchId: data.batchId,
            branchId: data.branchId,
            issueDate: todayISO(),
            dueDate: todayISO(),
            lineItems,
            subtotal: totals.subtotal,
            discount: data.discountAmount,
            taxRate,
            taxAmount: totals.taxAmount,
            payable: totals.payable,
            paid: 0,
            due: totals.due,
            status: 'Posted',
            payments: [],
            notes: 'Auto-generated from student enrolment.',
            createdAt: now,
            updatedAt: now,
          };
          nextReceipts = [receipt, ...state.feeReceipts];
        }

        set({
          students: [student, ...state.students],
          feeReceipts: nextReceipts,
          activityLog: [makeLog(state, 'students', 'Enrolled Student', refId, `Enrolled ${student.fullName} into ${batch.name}`, id), ...state.activityLog.slice(0, 199)],
          notifications: [makeNotif('New Enrolment', `${student.fullName} enrolled in ${batch.name}.`, 'success', '/students'), ...state.notifications.slice(0, 39)],
        });
        return { ok: true, message: `Student ${refId} enrolled${autoCreateReceipt && data.status !== 'Inquiry' ? ' & fee receipt drafted' : ''}.`, id };
      },

      updateStudent: (id, patch) => {
        const state = get();
        const existing = state.students.find((s) => s.id === id);
        if (!existing) return { ok: false, message: 'Student not found.' };
        const updated: StudentEnrolment = { ...existing, ...patch, updatedAt: new Date().toISOString() };
        set({
          students: state.students.map((s) => (s.id === id ? updated : s)),
          activityLog: [makeLog(state, 'students', 'Updated Student', existing.refId, `Updated profile for ${updated.fullName}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Student ${existing.refId} updated.` };
      },

      transferStudentBatch: (studentId, toBatchId, reason) => {
        const state = get();
        const student = state.students.find((s) => s.id === studentId);
        const toBatch = state.batches.find((b) => b.id === toBatchId);
        if (!student || !toBatch) return { ok: false, message: 'Student or target batch not found.' };
        if (student.batchId === toBatchId) return { ok: false, message: 'Student is already in that batch.' };
        const seatsUsed = state.students.filter(
          (s) => !s.archived && s.batchId === toBatchId && s.status !== 'Withdrawn' && s.status !== 'Archived' && s.status !== 'Inquiry',
        ).length;
        if (seatsUsed >= toBatch.capacity) {
          return { ok: false, message: `Target batch "${toBatch.name}" is full.` };
        }
        const transferItem = {
          id: uid('tr'),
          fromBatchId: student.batchId,
          toBatchId,
          date: todayISO(),
          reason: reason.trim() || 'Coordinator batch transfer',
          byRole: state.settings.activeRole,
        };
        set({
          students: state.students.map((s) =>
            s.id === studentId
              ? {
                  ...s,
                  batchId: toBatchId,
                  courseId: toBatch.courseId,
                  branchId: toBatch.branchId,
                  transferHistory: [transferItem, ...s.transferHistory],
                  updatedAt: new Date().toISOString(),
                }
              : s,
          ),
          activityLog: [makeLog(state, 'students', 'Transferred Batch', student.refId, `Transferred ${student.fullName} to ${toBatch.name}`, studentId), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Transferred ${student.studentAlias} to ${toBatch.name}.` };
      },

      archiveStudent: (id, archive) => {
        const state = get();
        const existing = state.students.find((s) => s.id === id);
        if (!existing) return { ok: false, message: 'Student not found.' };
        set({
          students: state.students.map((s) =>
            s.id === id ? { ...s, archived: archive, status: archive ? 'Archived' : 'Active', updatedAt: new Date().toISOString() } : s,
          ),
          activityLog: [makeLog(state, 'students', archive ? 'Archived Student' : 'Restored Student', existing.refId, `${archive ? 'Archived' : 'Restored'} ${existing.fullName}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Student ${existing.refId} ${archive ? 'archived' : 'restored'}.` };
      },

      // Attendance
      addAttendance: (data) => {
        const state = get();
        const dup = state.attendance.find(
          (a) => !a.archived && a.sessionId === data.sessionId && a.studentId === data.studentId,
        );
        if (dup) {
          return { ok: false, message: 'Attendance already recorded for this student and session. Edit the existing row instead.' };
        }
        const now = new Date().toISOString();
        const id = uid('att');
        const refId = nextRefId(state.settings.formats.attendancePrefix, state.attendance.map((a) => a.refId));
        const rec: AttendanceProgress = { ...data, id, refId, createdAt: now, updatedAt: now };
        set({
          attendance: [rec, ...state.attendance],
          activityLog: [makeLog(state, 'attendance', 'Marked Attendance', refId, `Marked ${rec.attendanceStatus} (${rec.completionPercent}% progress)`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Attendance ${refId} saved.`, id };
      },

      updateAttendance: (id, patch) => {
        const state = get();
        const existing = state.attendance.find((a) => a.id === id);
        if (!existing) return { ok: false, message: 'Attendance record not found.' };
        set({
          attendance: state.attendance.map((a) =>
            a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a,
          ),
          activityLog: [makeLog(state, 'attendance', 'Updated Attendance', existing.refId, `Updated status/progress`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Attendance ${existing.refId} updated.` };
      },

      bulkMarkAttendance: (sessionId, entries) => {
        const state = get();
        const session = state.sessions.find((s) => s.id === sessionId);
        if (!session) return { ok: false, message: 'Session not found.' };
        const now = new Date().toISOString();
        let nextAttendance = [...state.attendance];
        let createdCount = 0;
        let updatedCount = 0;

        for (const entry of entries) {
          const existingIdx = nextAttendance.findIndex(
            (a) => !a.archived && a.sessionId === sessionId && a.studentId === entry.studentId,
          );
          if (existingIdx >= 0) {
            nextAttendance[existingIdx] = {
              ...nextAttendance[existingIdx],
              attendanceStatus: entry.status,
              remarks: entry.remarks ?? nextAttendance[existingIdx].remarks,
              updatedAt: now,
            };
            updatedCount++;
          } else {
            const refId = nextRefId(state.settings.formats.attendancePrefix, nextAttendance.map((a) => a.refId));
            nextAttendance.unshift({
              id: uid('att'),
              refId,
              sessionId,
              batchId: session.batchId,
              studentId: entry.studentId,
              moduleId: session.moduleId,
              attendanceStatus: entry.status,
              assignmentTitle: session.title,
              completionStatus: entry.status === 'Present' ? 'In Progress' : 'Not Started',
              completionPercent: entry.status === 'Present' ? 50 : 0,
              remarks: entry.remarks ?? '',
              createdAt: now,
              updatedAt: now,
            });
            createdCount++;
          }
        }

        set({
          attendance: nextAttendance,
          activityLog: [makeLog(state, 'attendance', 'Bulk Roll-Call', session.refId, `Marked ${createdCount} new, updated ${updatedCount} for ${session.title}`, sessionId), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Roll-call saved (${createdCount} created, ${updatedCount} updated).` };
      },

      // Assessments & Certificates
      addAssessment: (data) => {
        const state = get();
        const stats = computeStudentAttendanceStats(data.studentId, data.batchId, state.attendance);
        const evalRes = evaluateEligibility({
          marksAwarded: data.marksAwarded,
          marksMax: data.marksMax,
          passThreshold: data.passThreshold,
          attendancePercent: stats.attendancePercent,
          attendanceThreshold: data.attendanceThreshold,
        });
        const now = new Date().toISOString();
        const id = uid('asm');
        const refId = nextRefId(state.settings.formats.assessmentPrefix, state.assessments.map((a) => a.refId));
        const record: AssessmentRecord = {
          ...data,
          id,
          refId,
          computedAttendancePercent: stats.attendancePercent,
          computedScorePercent: evalRes.scorePercent,
          status: evalRes.eligible ? 'Eligible' : 'Not Eligible',
          createdAt: now,
          updatedAt: now,
        };
        set({
          assessments: [record, ...state.assessments],
          activityLog: [makeLog(state, 'assessments', 'Recorded Assessment', refId, `${record.testName}: ${evalRes.scorePercent}% (${record.status})`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Assessment ${refId} saved — ${record.status}.`, id };
      },

      updateAssessment: (id, patch) => {
        const state = get();
        const existing = state.assessments.find((a) => a.id === id);
        if (!existing) return { ok: false, message: 'Assessment not found.' };
        const merged = { ...existing, ...patch };
        const stats = computeStudentAttendanceStats(merged.studentId, merged.batchId, state.attendance);
        const evalRes = evaluateEligibility({
          marksAwarded: merged.marksAwarded,
          marksMax: merged.marksMax,
          passThreshold: merged.passThreshold,
          attendancePercent: stats.attendancePercent,
          attendanceThreshold: merged.attendanceThreshold,
        });
        const nextStatus =
          existing.status === 'Certificate Issued'
            ? 'Certificate Issued'
            : evalRes.eligible
              ? 'Eligible'
              : 'Not Eligible';
        set({
          assessments: state.assessments.map((a) =>
            a.id === id
              ? {
                  ...merged,
                  computedAttendancePercent: stats.attendancePercent,
                  computedScorePercent: evalRes.scorePercent,
                  status: nextStatus,
                  updatedAt: new Date().toISOString(),
                }
              : a,
          ),
          activityLog: [makeLog(state, 'assessments', 'Updated Assessment', existing.refId, `Re-evaluated: ${evalRes.scorePercent}% score, ${stats.attendancePercent}% att.`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Assessment ${existing.refId} updated (${nextStatus}).` };
      },

      recalculateAssessmentEligibility: (id) => {
        const state = get();
        const existing = state.assessments.find((a) => a.id === id);
        if (!existing) return { ok: false, message: 'Assessment not found.' };
        return get().updateAssessment(id, {});
      },

      issueCertificate: (id) => {
        const state = get();
        const existing = state.assessments.find((a) => a.id === id);
        if (!existing) return { ok: false, message: 'Assessment not found.' };
        if (existing.status === 'Certificate Issued') {
          return { ok: false, message: 'Demo certificate is already issued for this record.' };
        }
        if (existing.status !== 'Eligible') {
          return { ok: false, message: 'Student does not meet pass & attendance thresholds yet.' };
        }
        const certId = nextRefId(
          state.settings.formats.certificatePrefix,
          state.assessments.map((a) => a.certificateId ?? '').filter(Boolean),
        );
        const now = new Date().toISOString();
        set({
          assessments: state.assessments.map((a) =>
            a.id === id ? { ...a, certificateId: certId, issuedAt: now, status: 'Certificate Issued', updatedAt: now } : a,
          ),
          activityLog: [makeLog(state, 'assessments', 'Issued Demo Certificate', certId, `Issued fictional certificate for ${existing.refId}`, id), ...state.activityLog.slice(0, 199)],
          notifications: [makeNotif('Demo Certificate Issued', `${certId} generated and ready to print.`, 'success', '/assessments'), ...state.notifications.slice(0, 39)],
        });
        return { ok: true, message: `Demo Certificate ${certId} issued.`, id };
      },

      revokeCertificate: (id, reason) => {
        const state = get();
        const existing = state.assessments.find((a) => a.id === id);
        if (!existing) return { ok: false, message: 'Assessment not found.' };
        set({
          assessments: state.assessments.map((a) =>
            a.id === id
              ? { ...a, status: 'Revoked', remarks: `${a.remarks ? `${a.remarks} | ` : ''}Revoked: ${reason}`, updatedAt: new Date().toISOString() }
              : a,
          ),
          activityLog: [makeLog(state, 'assessments', 'Revoked Certificate', existing.certificateId ?? existing.refId, `Revoked: ${reason}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Certificate revoked (history preserved).` };
      },

      // Fees & Payouts
      addFeeReceipt: (data) => {
        const state = get();
        const now = new Date().toISOString();
        const id = uid('fee');
        const refId = nextRefId(state.settings.formats.feeReceiptPrefix, state.feeReceipts.map((r) => r.refId));
        const receipt: FeeReceipt = { ...data, id, refId, createdAt: now, updatedAt: now };
        set({
          feeReceipts: [receipt, ...state.feeReceipts],
          activityLog: [makeLog(state, 'fees', 'Created Receipt', refId, `Issued fee receipt for ₹${receipt.payable}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Fee receipt ${refId} created.`, id };
      },

      recordPayment: (receiptId, payment) => {
        const state = get();
        const receipt = state.feeReceipts.find((r) => r.id === receiptId);
        if (!receipt) return { ok: false, message: 'Receipt not found.' };
        if (receipt.status === 'Voided' || receipt.status === 'Refunded') {
          return { ok: false, message: 'Cannot record payment on a voided or refunded receipt.' };
        }
        if (payment.amount <= 0) return { ok: false, message: 'Payment amount must be greater than zero.' };
        if (payment.amount > receipt.due + 0.01) {
          return { ok: false, message: `Amount exceeds remaining due balance (₹${receipt.due}).` };
        }
        const entry: PaymentEntry = { ...payment, id: uid('pay') };
        const nextPaid = roundCurrency(receipt.paid + payment.amount);
        const nextDue = Math.max(0, roundCurrency(receipt.payable - nextPaid));
        const nextStatus: FeeReceipt['status'] = nextDue <= 0 ? 'Paid' : 'Partial';
        set({
          feeReceipts: state.feeReceipts.map((r) =>
            r.id === receiptId
              ? { ...r, payments: [...r.payments, entry], paid: nextPaid, due: nextDue, status: nextStatus, updatedAt: new Date().toISOString() }
              : r,
          ),
          activityLog: [makeLog(state, 'fees', 'Recorded Demo Payment', receipt.refId, `Logged ₹${payment.amount} (${payment.method}). Status: ${nextStatus}`, receiptId), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Demo payment of ₹${payment.amount} recorded (${nextStatus}).` };
      },

      voidReceipt: (receiptId, reason) => {
        const state = get();
        const receipt = state.feeReceipts.find((r) => r.id === receiptId);
        if (!receipt) return { ok: false, message: 'Receipt not found.' };
        if (receipt.paid > 0) {
          return { ok: false, message: 'Receipt has recorded payments. Issue a refund/reversal note instead of voiding.' };
        }
        set({
          feeReceipts: state.feeReceipts.map((r) =>
            r.id === receiptId
              ? { ...r, status: 'Voided', notes: `${r.notes ? `${r.notes} | ` : ''}Voided: ${reason}`, updatedAt: new Date().toISOString() }
              : r,
          ),
          activityLog: [makeLog(state, 'fees', 'Voided Receipt', receipt.refId, `Voided: ${reason}`, receiptId), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Receipt ${receipt.refId} voided.` };
      },

      addInstructorPayout: (data) => {
        const state = get();
        const now = new Date().toISOString();
        const id = uid('payo');
        const refId = nextRefId(state.settings.formats.payoutPrefix, state.instructorPayouts.map((p) => p.refId));
        const payout: InstructorPayout = { ...data, id, refId, createdAt: now, updatedAt: now };
        set({
          instructorPayouts: [payout, ...state.instructorPayouts],
          activityLog: [makeLog(state, 'fees', 'Created Payout Estimate', refId, `Payout ${refId} for ${payout.period}: ₹${payout.totalAmount}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Payout estimate ${refId} created.`, id };
      },

      updatePayoutStatus: (id, status) => {
        const state = get();
        const existing = state.instructorPayouts.find((p) => p.id === id);
        if (!existing) return { ok: false, message: 'Payout not found.' };
        set({
          instructorPayouts: state.instructorPayouts.map((p) =>
            p.id === id
              ? {
                  ...p,
                  status,
                  paidAmount: status === 'Paid' ? p.totalAmount : p.paidAmount,
                  updatedAt: new Date().toISOString(),
                }
              : p,
          ),
          activityLog: [makeLog(state, 'fees', `Payout ${status}`, existing.refId, `Updated instructor payout status to ${status}`, id), ...state.activityLog.slice(0, 199)],
        });
        return { ok: true, message: `Payout ${existing.refId} marked as ${status}.` };
      },

      // Backup / Restore / Reset
      exportBackupData: () => {
        const s = get();
        return {
          schemaVersion: SCHEMA_VERSION,
          branches: s.branches,
          instructors: s.instructors,
          rooms: s.rooms,
          courses: s.courses,
          batches: s.batches,
          sessions: s.sessions,
          students: s.students,
          attendance: s.attendance,
          assessments: s.assessments,
          feeReceipts: s.feeReceipts,
          instructorPayouts: s.instructorPayouts,
          activityLog: s.activityLog,
          notifications: s.notifications,
          settings: s.settings,
        };
      },

      restoreBackupData: (raw) => {
        if (!raw || typeof raw !== 'object') {
          return { ok: false, message: 'Invalid backup file format.' };
        }
        const parsed = raw as Partial<AcademyStateData>;
        if (!Array.isArray(parsed.courses) || !Array.isArray(parsed.batches) || !Array.isArray(parsed.students)) {
          return { ok: false, message: 'Backup JSON is missing required academy collections.' };
        }
        set({
          ...createSeedData(),
          ...parsed,
          schemaVersion: SCHEMA_VERSION,
        });
        return { ok: true, message: 'Backup restored successfully into browser storage.' };
      },

      resetDemoData: () => {
        set({ ...createSeedData() });
      },
    }),
    {
      name: 'leo-skillacademy-store-v1',
      storage: createJSONStorage(() => localStorage),
      version: SCHEMA_VERSION,
    },
  ),
);
