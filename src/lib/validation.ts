import { z } from 'zod';

export const courseSchema = z.object({
  name: z.string().trim().min(3, 'Course name must be at least 3 characters'),
  version: z.string().trim().min(1, 'Version is required (e.g., v1.0)'),
  category: z.string().trim().min(2, 'Category is required'),
  durationHours: z.coerce.number().min(1, 'Duration must be at least 1 hour').max(2000),
  prerequisites: z.string().trim().default('None'),
  fee: z.coerce.number().min(0, 'Fee cannot be negative').max(1000000),
  assessmentMethod: z.enum([
    'Written Exam',
    'Practical Lab',
    'Capstone Project',
    'Viva & Demo',
    'Mixed Evaluation',
  ]),
  passThreshold: z.coerce.number().min(1).max(100),
  attendanceThreshold: z.coerce.number().min(1).max(100),
  branchId: z.string().min(1, 'Branch is required'),
  description: z.string().trim().default(''),
  active: z.boolean().default(true),
});

export const batchSchema = z
  .object({
    name: z.string().trim().min(3, 'Batch name is required'),
    courseId: z.string().min(1, 'Select a course'),
    instructorId: z.string().min(1, 'Select an instructor'),
    roomId: z.string().min(1, 'Select a room'),
    branchId: z.string().min(1, 'Select a branch'),
    startDate: z.string().min(1, 'Start date is required'),
    endDate: z.string().min(1, 'End date is required'),
    scheduleDays: z.string().trim().min(2, 'Schedule days required'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
    capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(500),
    status: z.enum(['Draft', 'Open', 'In Progress', 'Completed', 'Cancelled', 'Archived']),
    notes: z.string().optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const sessionSchema = z
  .object({
    batchId: z.string().min(1, 'Select a batch'),
    title: z.string().trim().min(3, 'Session title is required'),
    moduleId: z.string().optional(),
    instructorId: z.string().min(1, 'Select an instructor'),
    roomId: z.string().min(1, 'Select a room'),
    date: z.string().min(1, 'Date is required'),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
    status: z.enum(['Scheduled', 'Completed', 'Cancelled', 'Rescheduled']),
    topicNotes: z.string().optional(),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const studentSchema = z.object({
  studentAlias: z.string().trim().min(2, 'Student alias is required'),
  fullName: z.string().trim().min(2, 'Full name is required'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z
    .string()
    .trim()
    .regex(/^(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/, 'Enter a valid 10-digit Indian mobile number'),
  city: z.string().trim().min(2, 'City is required'),
  branchId: z.string().min(1, 'Select a branch'),
  courseId: z.string().min(1, 'Select a course'),
  batchId: z.string().min(1, 'Select a batch'),
  enrolmentDate: z.string().min(1, 'Enrolment date is required'),
  status: z.enum(['Inquiry', 'Enrolled', 'Active', 'On Hold', 'Completed', 'Withdrawn', 'Archived']),
  feePlanAmount: z.coerce.number().min(0, 'Fee cannot be negative'),
  discountAmount: z.coerce.number().min(0, 'Discount cannot be negative'),
  installments: z.coerce.number().int().min(1).max(12),
  notes: z.string().optional(),
});

export const attendanceSchema = z.object({
  sessionId: z.string().min(1, 'Select a session'),
  studentId: z.string().min(1, 'Select a student'),
  moduleId: z.string().optional(),
  attendanceStatus: z.enum(['Present', 'Absent', 'Late', 'Excused']),
  assignmentTitle: z.string().trim().min(2, 'Assignment/module label required'),
  completionStatus: z.enum(['Not Started', 'In Progress', 'Submitted', 'Completed', 'Reviewed']),
  completionPercent: z.coerce.number().min(0).max(100),
  remarks: z.string().trim().default(''),
});

export const assessmentSchema = z
  .object({
    courseId: z.string().min(1, 'Select a course'),
    batchId: z.string().min(1, 'Select a batch'),
    studentId: z.string().min(1, 'Select a student'),
    testName: z.string().trim().min(3, 'Test name is required'),
    assessmentDate: z.string().min(1, 'Assessment date is required'),
    marksAwarded: z.coerce.number().min(0, 'Marks cannot be negative'),
    marksMax: z.coerce.number().min(1, 'Max marks must be at least 1'),
    passThreshold: z.coerce.number().min(1).max(100),
    attendanceThreshold: z.coerce.number().min(1).max(100),
    remarks: z.string().optional(),
  })
  .refine((d) => d.marksAwarded <= d.marksMax, {
    message: 'Marks awarded cannot exceed max marks',
    path: ['marksAwarded'],
  });
