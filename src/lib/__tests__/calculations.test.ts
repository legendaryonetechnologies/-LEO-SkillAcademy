import { describe, expect, it } from 'vitest';
import {
  computeBatchOccupancy,
  computeFeeTotals,
  computeStudentAttendanceStats,
  detectSessionConflicts,
  evaluateEligibility,
} from '../calculations';
import type { AttendanceProgress, Batch, ScheduledSession, StudentEnrolment } from '@/types/models';

describe('LEO SkillAcademy core calculations', () => {
  it('computes fee subtotal, discount, GST demo tax, payable, and due accurately', () => {
    const result = computeFeeTotals(
      [{ id: '1', label: 'Course Tuition', quantity: 1, rate: 32000, amount: 32000 }],
      2000,
      18,
      20000,
    );
    expect(result.subtotal).toBe(32000);
    expect(result.taxAmount).toBe(5400); // 18% of 30,000
    expect(result.payable).toBe(35400);
    expect(result.due).toBe(15400);
  });

  it('computes attendance percentage with Present=1, Late=0.75, Excused excluded', () => {
    const records: AttendanceProgress[] = [
      { id: '1', refId: 'ATT-1', sessionId: 's1', batchId: 'b1', studentId: 'st1', attendanceStatus: 'Present', assignmentTitle: 'A1', completionStatus: 'Completed', completionPercent: 100, remarks: '', createdAt: '', updatedAt: '' },
      { id: '2', refId: 'ATT-2', sessionId: 's2', batchId: 'b1', studentId: 'st1', attendanceStatus: 'Late', assignmentTitle: 'A2', completionStatus: 'In Progress', completionPercent: 60, remarks: '', createdAt: '', updatedAt: '' },
      { id: '3', refId: 'ATT-3', sessionId: 's3', batchId: 'b1', studentId: 'st1', attendanceStatus: 'Excused', assignmentTitle: 'A3', completionStatus: 'Not Started', completionPercent: 0, remarks: '', createdAt: '', updatedAt: '' },
    ];
    const stats = computeStudentAttendanceStats('st1', 'b1', records);
    expect(stats.attendancePercent).toBe(87.5); // (1 + 0.75) / 2 * 100
    expect(stats.avgCompletionPercent).toBe(53.33);
  });

  it('evaluates certificate eligibility against both score and attendance thresholds', () => {
    const pass = evaluateEligibility({
      marksAwarded: 42,
      marksMax: 50,
      passThreshold: 65,
      attendancePercent: 85,
      attendanceThreshold: 80,
    });
    expect(pass.eligible).toBe(true);
    expect(pass.scorePercent).toBe(84);

    const failAttendance = evaluateEligibility({
      marksAwarded: 90,
      marksMax: 100,
      passThreshold: 65,
      attendancePercent: 60,
      attendanceThreshold: 80,
    });
    expect(failAttendance.eligible).toBe(false);
    expect(failAttendance.passedScore).toBe(true);
    expect(failAttendance.passedAttendance).toBe(false);
  });

  it('detects room and instructor timetable overlaps', () => {
    const existing: ScheduledSession[] = [
      {
        id: 'ses_1',
        refId: 'SES-0001',
        batchId: 'b1',
        courseId: 'c1',
        instructorId: 'ins_1',
        roomId: 'rm_1',
        title: 'Existing Class',
        date: '2026-12-28',
        startTime: '10:00',
        endTime: '12:00',
        status: 'Scheduled',
        createdAt: '',
        updatedAt: '',
      },
    ];
    const conflicts = detectSessionConflicts(
      {
        date: '2026-12-28',
        startTime: '11:00',
        endTime: '13:00',
        roomId: 'rm_1',
        instructorId: 'ins_1',
      },
      existing,
    );
    expect(conflicts.length).toBe(2);
    expect(conflicts.map((c) => c.type)).toContain('room');
    expect(conflicts.map((c) => c.type)).toContain('instructor');
  });

  it('computes batch occupancy excluding inquiries and withdrawn learners', () => {
    const batch: Batch = {
      id: 'b1',
      refId: 'BAT-1',
      name: 'Test Batch',
      courseId: 'c1',
      instructorId: 'i1',
      roomId: 'r1',
      branchId: 'br1',
      startDate: '2026-12-01',
      endDate: '2027-01-31',
      scheduleDays: 'Mon-Wed',
      startTime: '10:00',
      endTime: '12:00',
      capacity: 10,
      status: 'Open',
      createdAt: '',
      updatedAt: '',
    };
    const makeStu = (id: string, status: StudentEnrolment['status']): StudentEnrolment => ({
      id,
      refId: id,
      studentAlias: id,
      fullName: id,
      email: `${id}@demo.in`,
      phone: '+91 98400 00001',
      city: 'Chennai',
      branchId: 'br1',
      courseId: 'c1',
      batchId: 'b1',
      enrolmentDate: '2026-12-01',
      status,
      feePlanAmount: 10000,
      discountAmount: 0,
      installments: 1,
      transferHistory: [],
      createdAt: '',
      updatedAt: '',
    });
    const occ = computeBatchOccupancy(batch, [
      makeStu('s1', 'Active'),
      makeStu('s2', 'Enrolled'),
      makeStu('s3', 'Inquiry'),
      makeStu('s4', 'Withdrawn'),
    ]);
    expect(occ.enrolledCount).toBe(2);
    expect(occ.occupancyPercent).toBe(20);
    expect(occ.seatsLeft).toBe(8);
  });
});
