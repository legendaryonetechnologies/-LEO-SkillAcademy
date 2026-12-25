import type {
  AcademyStateData,
  AssessmentRecord,
  AttendanceProgress,
  Batch,
  FeeLineItem,
  FeeReceipt,
  ScheduledSession,
  StudentEnrolment,
} from '@/types/models';
import { roundCurrency } from './utils';

export function computeFeeTotals(
  lineItems: FeeLineItem[],
  discount: number,
  taxRate: number,
  paid: number,
): {
  subtotal: number;
  taxAmount: number;
  payable: number;
  due: number;
} {
  const subtotal = roundCurrency(
    lineItems.reduce((sum, item) => sum + roundCurrency(item.quantity * item.rate), 0),
  );
  const safeDiscount = Math.max(0, Math.min(discount, subtotal));
  const taxable = Math.max(0, roundCurrency(subtotal - safeDiscount));
  const taxAmount = roundCurrency((taxable * Math.max(0, taxRate)) / 100);
  const payable = roundCurrency(taxable + taxAmount);
  const due = Math.max(0, roundCurrency(payable - Math.max(0, paid)));
  return { subtotal, taxAmount, payable, due };
}

export function computeStudentAttendanceStats(
  studentId: string,
  batchId: string | undefined,
  attendance: AttendanceProgress[],
): {
  totalMarked: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  excusedCount: number;
  attendancePercent: number;
  avgCompletionPercent: number;
} {
  const records = attendance.filter(
    (a) => !a.archived && a.studentId === studentId && (!batchId || a.batchId === batchId),
  );
  const totalMarked = records.length;
  const presentCount = records.filter((r) => r.attendanceStatus === 'Present').length;
  const lateCount = records.filter((r) => r.attendanceStatus === 'Late').length;
  const absentCount = records.filter((r) => r.attendanceStatus === 'Absent').length;
  const excusedCount = records.filter((r) => r.attendanceStatus === 'Excused').length;

  // Present = 1.0, Late = 0.75, Excused excluded from denominator if present elsewhere
  const effectiveDenominator = Math.max(0, totalMarked - excusedCount);
  const attendancePercent =
    effectiveDenominator === 0
      ? 0
      : roundCurrency(((presentCount + lateCount * 0.75) / effectiveDenominator) * 100);

  const avgCompletionPercent =
    totalMarked === 0
      ? 0
      : roundCurrency(records.reduce((s, r) => s + r.completionPercent, 0) / totalMarked);

  return {
    totalMarked,
    presentCount,
    lateCount,
    absentCount,
    excusedCount,
    attendancePercent: Math.min(100, attendancePercent),
    avgCompletionPercent: Math.min(100, avgCompletionPercent),
  };
}

export function evaluateEligibility(params: {
  marksAwarded: number;
  marksMax: number;
  passThreshold: number;
  attendancePercent: number;
  attendanceThreshold: number;
}): {
  scorePercent: number;
  passedScore: boolean;
  passedAttendance: boolean;
  eligible: boolean;
  reason: string;
} {
  const scorePercent =
    params.marksMax > 0 ? roundCurrency((params.marksAwarded / params.marksMax) * 100) : 0;
  const passedScore = scorePercent >= params.passThreshold;
  const passedAttendance = params.attendancePercent >= params.attendanceThreshold;
  const eligible = passedScore && passedAttendance;

  let reason = 'Meets both assessment and attendance criteria';
  if (!passedScore && !passedAttendance) {
    reason = `Below score (${scorePercent}% < ${params.passThreshold}%) and attendance (${params.attendancePercent}% < ${params.attendanceThreshold}%) thresholds`;
  } else if (!passedScore) {
    reason = `Below pass score threshold (${scorePercent}% < ${params.passThreshold}%)`;
  } else if (!passedAttendance) {
    reason = `Below attendance threshold (${params.attendancePercent}% < ${params.attendanceThreshold}%)`;
  }

  return { scorePercent, passedScore, passedAttendance, eligible, reason };
}

export function computeBatchOccupancy(
  batch: Batch,
  students: StudentEnrolment[],
): {
  enrolledCount: number;
  capacity: number;
  occupancyPercent: number;
  seatsLeft: number;
} {
  const enrolledCount = students.filter(
    (s) =>
      !s.archived &&
      s.batchId === batch.id &&
      s.status !== 'Withdrawn' &&
      s.status !== 'Archived' &&
      s.status !== 'Inquiry',
  ).length;
  const occupancyPercent =
    batch.capacity > 0 ? Math.min(100, roundCurrency((enrolledCount / batch.capacity) * 100)) : 0;
  const seatsLeft = Math.max(0, batch.capacity - enrolledCount);
  return { enrolledCount, capacity: batch.capacity, occupancyPercent, seatsLeft };
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export interface ConflictDetail {
  type: 'room' | 'instructor';
  conflictingSession: ScheduledSession;
  message: string;
}

export function detectSessionConflicts(
  candidate: Pick<ScheduledSession, 'date' | 'startTime' | 'endTime' | 'roomId' | 'instructorId'> & {
    id?: string;
  },
  existingSessions: ScheduledSession[],
): ConflictDetail[] {
  const conflicts: ConflictDetail[] = [];
  const startA = timeToMinutes(candidate.startTime);
  const endA = timeToMinutes(candidate.endTime);

  for (const s of existingSessions) {
    if (s.archived || s.status === 'Cancelled') continue;
    if (candidate.id && s.id === candidate.id) continue;
    if (s.date !== candidate.date) continue;

    const startB = timeToMinutes(s.startTime);
    const endB = timeToMinutes(s.endTime);
    const overlaps = startA < endB && startB < endA;
    if (!overlaps) continue;

    if (s.roomId === candidate.roomId) {
      conflicts.push({
        type: 'room',
        conflictingSession: s,
        message: `Room conflict with "${s.title}" (${s.refId}) from ${s.startTime} to ${s.endTime}`,
      });
    }
    if (s.instructorId === candidate.instructorId) {
      conflicts.push({
        type: 'instructor',
        conflictingSession: s,
        message: `Instructor conflict with "${s.title}" (${s.refId}) from ${s.startTime} to ${s.endTime}`,
      });
    }
  }
  return conflicts;
}

export function computeDashboardKPIs(
  state: AcademyStateData,
  branchFilter: string,
  dateFrom?: string,
  dateTo?: string,
) {
  const matchBranch = (branchId?: string) => branchFilter === 'all' || branchId === branchFilter;
  const inDateRange = (date?: string) => {
    if (!date) return true;
    if (dateFrom && date < dateFrom) return false;
    if (dateTo && date > dateTo) return false;
    return true;
  };

  const activeStudents = state.students.filter(
    (s) => !s.archived && matchBranch(s.branchId) && inDateRange(s.enrolmentDate),
  );
  const activeEnrolments = activeStudents.filter(
    (s) => s.status !== 'Withdrawn' && s.status !== 'Archived' && s.status !== 'Inquiry',
  );

  const activeBatches = state.batches.filter(
    (b) => !b.archived && matchBranch(b.branchId) && b.status !== 'Cancelled' && b.status !== 'Archived',
  );
  const totalCapacity = activeBatches.reduce((sum, b) => sum + b.capacity, 0);
  const totalSeatsUsed = activeBatches.reduce(
    (sum, b) => sum + computeBatchOccupancy(b, state.students).enrolledCount,
    0,
  );
  const batchOccupancyPercent =
    totalCapacity > 0 ? roundCurrency((totalSeatsUsed / totalCapacity) * 100) : 0;

  const branchStudentIds = new Set(activeStudents.map((s) => s.id));
  const filteredAttendance = state.attendance.filter((a) => {
    if (a.archived) return false;
    if (!branchStudentIds.has(a.studentId) && branchFilter !== 'all') return false;
    const session = state.sessions.find((s) => s.id === a.sessionId);
    return inDateRange(session?.date);
  });
  const presentOrLate = filteredAttendance.filter(
    (a) => a.attendanceStatus === 'Present' || a.attendanceStatus === 'Late',
  ).length;
  const excused = filteredAttendance.filter((a) => a.attendanceStatus === 'Excused').length;
  const denom = Math.max(0, filteredAttendance.length - excused);
  const attendancePercent = denom > 0 ? roundCurrency((presentOrLate / denom) * 100) : 0;

  const filteredReceipts = state.feeReceipts.filter(
    (r) =>
      !r.archived &&
      matchBranch(r.branchId) &&
      r.status !== 'Voided' &&
      r.status !== 'Refunded' &&
      inDateRange(r.issueDate),
  );
  const totalBilled = roundCurrency(filteredReceipts.reduce((s, r) => s + r.payable, 0));
  const totalCollected = roundCurrency(filteredReceipts.reduce((s, r) => s + r.paid, 0));
  const totalOutstanding = roundCurrency(filteredReceipts.reduce((s, r) => s + r.due, 0));
  const collectionPercent = totalBilled > 0 ? roundCurrency((totalCollected / totalBilled) * 100) : 0;

  const filteredAssessments = state.assessments.filter((a: AssessmentRecord) => {
    if (a.archived) return false;
    const batch = state.batches.find((b) => b.id === a.batchId);
    if (!matchBranch(batch?.branchId)) return false;
    return inDateRange(a.assessmentDate);
  });
  const completedAssessments = filteredAssessments.filter(
    (a) => a.status === 'Eligible' || a.status === 'Certificate Issued' || a.status === 'Evaluated',
  ).length;
  const certificatesIssued = filteredAssessments.filter(
    (a) => a.status === 'Certificate Issued',
  ).length;
  const assessmentCompletionPercent =
    filteredAssessments.length > 0
      ? roundCurrency((completedAssessments / filteredAssessments.length) * 100)
      : 0;

  return {
    totalEnrolments: activeEnrolments.length,
    totalStudentsAll: activeStudents.length,
    activeBatchesCount: activeBatches.length,
    totalCapacity,
    totalSeatsUsed,
    batchOccupancyPercent,
    attendancePercent,
    attendanceRecordsCount: filteredAttendance.length,
    totalBilled,
    totalCollected,
    totalOutstanding,
    collectionPercent,
    assessmentsTotal: filteredAssessments.length,
    completedAssessments,
    certificatesIssued,
    assessmentCompletionPercent,
    pendingReceipts: state.feeReceipts.filter(
      (r: FeeReceipt) => !r.archived && matchBranch(r.branchId) && (r.status === 'Partial' || r.status === 'Posted'),
    ).length,
    pendingAssessments: state.assessments.filter(
      (a) => !a.archived && a.status === 'Pending Evaluation',
    ).length,
    eligiblePendingIssue: state.assessments.filter(
      (a) => !a.archived && a.status === 'Eligible',
    ).length,
  };
}
