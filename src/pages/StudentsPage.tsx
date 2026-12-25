import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Eye,
  Edit2,
  ArrowRightLeft,
  Archive,
  RotateCcw,
} from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can } from '@/lib/permissions';
import { studentSchema } from '@/lib/validation';
import { computeStudentAttendanceStats } from '@/lib/calculations';
import { exportToCSV, formatDisplayDate, formatINR, todayISO } from '@/lib/utils';
import type { StudentEnrolment, StudentStatus } from '@/types/models';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal, Drawer } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/ToastProvider';

const STUDENT_STATUSES: StudentStatus[] = [
  'Inquiry',
  'Enrolled',
  'Active',
  'On Hold',
  'Completed',
  'Withdrawn',
  'Archived',
];

export function StudentsPage() {
  const {
    students,
    courses,
    batches,
    branches,
    attendance,
    assessments,
    feeReceipts,
    settings,
    addStudent,
    updateStudent,
    transferStudentBatch,
    archiveStudent,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StudentEnrolment | null>(null);
  const [viewing, setViewing] = useState<StudentEnrolment | null>(null);
  const [transferTarget, setTransferTarget] = useState<StudentEnrolment | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<StudentEnrolment | null>(null);

  const [autoReceipt, setAutoReceipt] = useState(true);
  const [toBatchId, setToBatchId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const [form, setForm] = useState({
    studentAlias: '',
    fullName: '',
    email: '',
    phone: '',
    city: 'Chennai',
    branchId: branches[0]?.id ?? 'br_chn',
    courseId: courses[0]?.id ?? '',
    batchId: batches[0]?.id ?? '',
    enrolmentDate: todayISO(),
    status: 'Enrolled' as StudentStatus,
    feePlanAmount: courses[0]?.fee ?? 0,
    discountAmount: 0,
    installments: 2,
    notes: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (settings.activeBranchId !== 'all' && s.branchId !== settings.activeBranchId) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (batchFilter !== 'all' && s.batchId !== batchFilter) return false;
      if (q) {
        return (
          s.refId.toLowerCase().includes(q) ||
          s.studentAlias.toLowerCase().includes(q) ||
          s.fullName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [students, settings.activeBranchId, statusFilter, batchFilter, query]);

  const openCreate = () => {
    setEditing(null);
    const defaultBatch = batches.find((b) => !b.archived && (b.status === 'Open' || b.status === 'In Progress')) ?? batches[0];
    const defaultCourse = courses.find((c) => c.id === defaultBatch?.courseId) ?? courses[0];
    setForm({
      studentAlias: '',
      fullName: '',
      email: '',
      phone: '+91 98400 00000',
      city: 'Chennai',
      branchId: defaultBatch?.branchId ?? branches[0]?.id ?? 'br_chn',
      courseId: defaultCourse?.id ?? '',
      batchId: defaultBatch?.id ?? '',
      enrolmentDate: todayISO(),
      status: 'Enrolled',
      feePlanAmount: defaultCourse?.fee ?? 0,
      discountAmount: 0,
      installments: 2,
      notes: '',
    });
    setAutoReceipt(true);
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (s: StudentEnrolment) => {
    setEditing(s);
    setForm({
      studentAlias: s.studentAlias,
      fullName: s.fullName,
      email: s.email,
      phone: s.phone,
      city: s.city,
      branchId: s.branchId,
      courseId: s.courseId,
      batchId: s.batchId,
      enrolmentDate: s.enrolmentDate,
      status: s.status,
      feePlanAmount: s.feePlanAmount,
      discountAmount: s.discountAmount,
      installments: s.installments,
      notes: s.notes ?? '',
    });
    setErrors({});
    setFormOpen(true);
  };

  const handleSave = () => {
    const parsed = studentSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) nextErr[String(i.path[0])] = i.message;
      });
      setErrors(nextErr);
      return;
    }
    const res = editing ? updateStudent(editing.id, parsed.data) : addStudent(parsed.data, autoReceipt);
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setFormOpen(false);
  };

  const handleTransfer = () => {
    if (!transferTarget || !toBatchId) return;
    const res = transferStudentBatch(transferTarget.id, toBatchId, transferReason);
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setTransferTarget(null);
    setTransferReason('');
  };

  const exportStudents = () => {
    const rows = filtered.map((s) => ({
      RefID: s.refId,
      Alias: s.studentAlias,
      FullName: s.fullName,
      Email: s.email,
      Phone: s.phone,
      City: s.city,
      Course: courses.find((c) => c.id === s.courseId)?.name ?? '',
      Batch: batches.find((b) => b.id === s.batchId)?.name ?? '',
      EnrolmentDate: s.enrolmentDate,
      FeePlanINR: s.feePlanAmount,
      DiscountINR: s.discountAmount,
      Status: s.status,
    }));
    exportToCSV('leo-students.csv', rows);
    toast('Exported students to CSV', 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Students & Enrolment"
        description="Fictional learner profiles, batch transfers with history, and linked fee/progress snapshots."
        badge={`${filtered.length} learners`}
        actions={
          <>
            {can(role, 'students', 'export') && (
              <button type="button" onClick={exportStudents} className="btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
            {can(role, 'students', 'create') && (
              <button type="button" onClick={openCreate} className="btn-primary text-xs">
                <Plus className="h-3.5 w-3.5" /> Enrol Student
              </button>
            )}
          </>
        }
      />

      {/* Toolbar */}
      <div className="card p-3.5 flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference ID, student alias, name, city, email..."
            className="input-field pl-9 !py-1.5"
          />
        </div>
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          className="input-field !w-auto !py-1.5 text-xs"
          aria-label="Filter by batch"
        >
          <option value="all">All Batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field !w-auto !py-1.5 text-xs"
          aria-label="Filter by status"
        >
          <option value="all">All Status</option>
          {STUDENT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No learners match filters"
            description="Try adjusting your search or enrol a new fictional learner."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Student Alias</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold">Course & Batch</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Enrolment Date</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Fee Plan</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => {
                  const course = courses.find((c) => c.id === s.courseId);
                  const batch = batches.find((b) => b.id === s.batchId);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap">
                        {s.refId}
                      </td>
                      <td className="px-4 py-3 min-w-[160px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{s.studentAlias}</div>
                        <div className="text-[11px] text-slate-500">
                          {s.fullName} · {s.city}
                        </div>
                      </td>
                      <td className="px-4 py-3 min-w-[180px]">
                        <div className="text-slate-700 dark:text-slate-300">{s.email}</div>
                        <div className="text-[11px] text-slate-500">{s.phone}</div>
                      </td>
                      <td className="px-4 py-3 min-w-[180px]">
                        <div className="font-medium text-slate-800 dark:text-slate-200">{course?.name ?? '—'}</div>
                        <div className="text-[11px] text-teal-600 dark:text-teal-400">{batch?.name ?? '—'}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatDisplayDate(s.enrolmentDate, settings.policies.dateFormat)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-semibold">
                        {formatINR(s.feePlanAmount - s.discountAmount)}
                        {s.discountAmount > 0 && (
                          <div className="text-[10px] font-normal text-emerald-600">
                            −{formatINR(s.discountAmount)} disc.
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewing(s)}
                            aria-label={`View ${s.fullName}`}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {can(role, 'students', 'edit') && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(s)}
                                aria-label={`Edit ${s.fullName}`}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-600"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setTransferTarget(s);
                                  const alt = batches.find((b) => !b.archived && b.id !== s.batchId);
                                  setToBatchId(alt?.id ?? '');
                                }}
                                title="Transfer batch"
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-sky-600"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {can(role, 'students', 'archive') && (
                            <button
                              type="button"
                              onClick={() => setConfirmArchive(s)}
                              aria-label={s.archived ? 'Restore student' : 'Archive student'}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600"
                            >
                              {s.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Learner — ${editing.refId}` : 'Enrol Fictional Learner'}
        subtitle="Selecting a batch auto-populates campus, course, and the historical fee plan snapshot."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setFormOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleSave} className="btn-primary">
              {editing ? 'Save Changes' : 'Complete Enrolment'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="label-text">Student Alias *</label>
            <input
              className="input-field"
              value={form.studentAlias}
              onChange={(e) => setForm({ ...form, studentAlias: e.target.value })}
              placeholder="e.g., Arjun K."
            />
            {errors.studentAlias && <p className="text-[11px] text-rose-600 mt-1">{errors.studentAlias}</p>}
          </div>
          <div>
            <label className="label-text">Full Name *</label>
            <input
              className="input-field"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              placeholder="e.g., Arjun Karthikeyan"
            />
            {errors.fullName && <p className="text-[11px] text-rose-600 mt-1">{errors.fullName}</p>}
          </div>
          <div>
            <label className="label-text">Email *</label>
            <input
              type="email"
              className="input-field"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="name@demo-learner.in"
            />
            {errors.email && <p className="text-[11px] text-rose-600 mt-1">{errors.email}</p>}
          </div>
          <div>
            <label className="label-text">Mobile Number *</label>
            <input
              className="input-field"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="+91 98400 12345"
            />
            {errors.phone && <p className="text-[11px] text-rose-600 mt-1">{errors.phone}</p>}
          </div>
          <div>
            <label className="label-text">Target Batch *</label>
            <select
              className="input-field"
              value={form.batchId}
              onChange={(e) => {
                const b = batches.find((bt) => bt.id === e.target.value);
                const c = courses.find((cr) => cr.id === b?.courseId);
                setForm({
                  ...form,
                  batchId: e.target.value,
                  courseId: b?.courseId ?? form.courseId,
                  branchId: b?.branchId ?? form.branchId,
                  feePlanAmount: c?.fee ?? form.feePlanAmount,
                });
              }}
            >
              {batches.filter((b) => !b.archived).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.refId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">City *</label>
            <input
              className="input-field"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </div>
          <div>
            <label className="label-text">Enrolment Date *</label>
            <input
              type="date"
              className="input-field"
              value={form.enrolmentDate}
              onChange={(e) => setForm({ ...form, enrolmentDate: e.target.value })}
            />
          </div>
          <div>
            <label className="label-text">Status</label>
            <select
              className="input-field"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as StudentStatus })}
            >
              {STUDENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Fee Plan Snapshot (INR)</label>
            <input
              type="number"
              min={0}
              className="input-field"
              value={form.feePlanAmount}
              onChange={(e) => setForm({ ...form, feePlanAmount: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label-text">Discount (INR)</label>
            <input
              type="number"
              min={0}
              className="input-field"
              value={form.discountAmount}
              onChange={(e) => setForm({ ...form, discountAmount: Number(e.target.value) })}
            />
          </div>
          {!editing && (
            <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={autoReceipt}
                onChange={(e) => setAutoReceipt(e.target.checked)}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Auto-generate posted Fee Receipt in Fees & Accounts (demo GST {settings.policies.defaultTaxRate}%)
            </label>
          )}
          <div className="sm:col-span-2">
            <label className="label-text">Notes</label>
            <textarea
              rows={2}
              className="input-field"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </div>
      </Modal>

      {/* Transfer Batch Modal */}
      <Modal
        open={!!transferTarget}
        onClose={() => setTransferTarget(null)}
        title={`Transfer Batch — ${transferTarget?.studentAlias ?? ''}`}
        subtitle="Moves the learner to another cohort and records an immutable transfer history entry."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setTransferTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleTransfer} className="btn-teal">
              Confirm Transfer
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="label-text">Destination Batch</label>
            <select className="input-field" value={toBatchId} onChange={(e) => setToBatchId(e.target.value)}>
              {batches
                .filter((b) => !b.archived && b.id !== transferTarget?.batchId)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.refId})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="label-text">Reason</label>
            <textarea
              rows={2}
              className="input-field"
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="Schedule preference, campus relocation..."
            />
          </div>
        </div>
      </Modal>

      {/* Learner Detail Drawer */}
      <Drawer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.fullName ?? ''}
        subtitle={viewing ? `${viewing.refId} · ${viewing.studentAlias} · ${viewing.city}` : ''}
      >
        {viewing && (() => {
          const stats = computeStudentAttendanceStats(viewing.id, viewing.batchId, attendance);
          const studentReceipts = feeReceipts.filter((r) => r.studentId === viewing.id);
          const studentAssessments = assessments.filter((a) => a.studentId === viewing.id);
          return (
            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between">
                <StatusBadge status={viewing.status} />
                <span className="text-slate-500">Enrolled {formatDisplayDate(viewing.enrolmentDate, settings.policies.dateFormat)}</span>
              </div>
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <div>
                  <div className="text-slate-400">Attendance Rate</div>
                  <div className="font-bold text-base text-teal-600">{stats.attendancePercent}%</div>
                </div>
                <div>
                  <div className="text-slate-400">Avg Completion</div>
                  <div className="font-bold text-base text-brand-600">{stats.avgCompletionPercent}%</div>
                </div>
                <div>
                  <div className="text-slate-400">Email</div>
                  <div className="font-medium truncate">{viewing.email}</div>
                </div>
                <div>
                  <div className="text-slate-400">Phone</div>
                  <div className="font-medium">{viewing.phone}</div>
                </div>
              </div>

              <div>
                <h3 className="font-bold mb-1.5">Assessments ({studentAssessments.length})</h3>
                {studentAssessments.length === 0 ? (
                  <p className="text-slate-400">No assessments recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {studentAssessments.map((a) => (
                      <div key={a.id} className="p-2.5 rounded-lg border flex items-center justify-between">
                        <div>
                          <div className="font-semibold">{a.testName}</div>
                          <div className="text-[11px] text-slate-500">
                            {a.marksAwarded}/{a.marksMax} ({a.computedScorePercent}%)
                          </div>
                        </div>
                        <StatusBadge status={a.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-bold mb-1.5">Fee Receipts ({studentReceipts.length})</h3>
                {studentReceipts.length === 0 ? (
                  <p className="text-slate-400">No fee receipts generated.</p>
                ) : (
                  <div className="space-y-1.5">
                    {studentReceipts.map((r) => (
                      <div key={r.id} className="p-2.5 rounded-lg border flex items-center justify-between">
                        <div>
                          <div className="font-mono font-semibold">{r.refId}</div>
                          <div className="text-[11px] text-slate-500">
                            Paid {formatINR(r.paid)} / {formatINR(r.payable)}
                          </div>
                        </div>
                        <StatusBadge status={r.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {viewing.transferHistory.length > 0 && (
                <div>
                  <h3 className="font-bold mb-1.5">Transfer History</h3>
                  <div className="space-y-1.5">
                    {viewing.transferHistory.map((t) => (
                      <div key={t.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-[11px]">
                        <div className="font-semibold">{formatDisplayDate(t.date, settings.policies.dateFormat)}</div>
                        <div className="text-slate-500">{t.reason}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Drawer>

      <ConfirmDialog
        open={!!confirmArchive}
        onClose={() => setConfirmArchive(null)}
        title={confirmArchive?.archived ? 'Restore Learner?' : 'Archive Learner?'}
        description={`Confirm ${confirmArchive?.archived ? 'restoring' : 'archiving'} ${confirmArchive?.fullName}. Financial and assessment history stays intact.`}
        confirmLabel={confirmArchive?.archived ? 'Restore' : 'Archive'}
        danger={!confirmArchive?.archived}
        onConfirm={() => {
          if (!confirmArchive) return;
          const r = archiveStudent(confirmArchive.id, !confirmArchive.archived);
          toast(r.message, r.ok ? 'success' : 'error');
        }}
      />
    </div>
  );
}
