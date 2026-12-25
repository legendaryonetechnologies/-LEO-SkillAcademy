import { useMemo, useState } from 'react';
import { Plus, Search, Download, ClipboardCheck, CheckSquare } from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can } from '@/lib/permissions';
import { attendanceSchema } from '@/lib/validation';
import { computeStudentAttendanceStats } from '@/lib/calculations';
import { exportToCSV, formatDisplayDate } from '@/lib/utils';
import type { AttendanceStatus, CompletionStatus } from '@/types/models';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/ToastProvider';

const ATT_STATUSES: AttendanceStatus[] = ['Present', 'Absent', 'Late', 'Excused'];
const COMP_STATUSES: CompletionStatus[] = ['Not Started', 'In Progress', 'Submitted', 'Completed', 'Reviewed'];

export function AttendancePage() {
  const {
    attendance,
    sessions,
    students,
    batches,
    settings,
    addAttendance,
    bulkMarkAttendance,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;

  const [tab, setTab] = useState<'records' | 'rollcall'>('records');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [selectedSessionId, setSelectedSessionId] = useState(sessions[0]?.id ?? '');
  const [rollcallDraft, setRollcallDraft] = useState<Record<string, AttendanceStatus>>({});

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    sessionId: sessions[0]?.id ?? '',
    studentId: students[0]?.id ?? '',
    attendanceStatus: 'Present' as AttendanceStatus,
    assignmentTitle: 'Module Lab',
    completionStatus: 'In Progress' as CompletionStatus,
    completionPercent: 75,
    remarks: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attendance.filter((a) => {
      if (a.archived) return false;
      const batch = batches.find((b) => b.id === a.batchId);
      if (settings.activeBranchId !== 'all' && batch?.branchId !== settings.activeBranchId) return false;
      if (statusFilter !== 'all' && a.attendanceStatus !== statusFilter) return false;
      if (q) {
        const stu = students.find((s) => s.id === a.studentId);
        const ses = sessions.find((s) => s.id === a.sessionId);
        return (
          a.refId.toLowerCase().includes(q) ||
          (stu?.fullName ?? '').toLowerCase().includes(q) ||
          (ses?.title ?? '').toLowerCase().includes(q) ||
          a.assignmentTitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [attendance, batches, students, sessions, settings.activeBranchId, statusFilter, query]);

  const selectedSession = sessions.find((s) => s.id === selectedSessionId);
  const sessionStudents = useMemo(() => {
    if (!selectedSession) return [];
    return students.filter((s) => !s.archived && s.batchId === selectedSession.batchId && s.status !== 'Withdrawn' && s.status !== 'Inquiry');
  }, [selectedSession, students]);

  const handleSaveEntry = () => {
    const parsed = attendanceSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) nextErr[String(i.path[0])] = i.message;
      });
      setErrors(nextErr);
      return;
    }
    const ses = sessions.find((s) => s.id === parsed.data.sessionId);
    const res = addAttendance({
      ...parsed.data,
      batchId: ses?.batchId ?? '',
    });
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setModalOpen(false);
  };

  const handleSaveRollcall = () => {
    if (!selectedSession) return;
    const entries = sessionStudents.map((stu) => {
      const existing = attendance.find((a) => !a.archived && a.sessionId === selectedSession.id && a.studentId === stu.id);
      return {
        studentId: stu.id,
        status: rollcallDraft[stu.id] ?? existing?.attendanceStatus ?? 'Present',
      };
    });
    const res = bulkMarkAttendance(selectedSession.id, entries);
    toast(res.message, res.ok ? 'success' : 'error');
  };

  const handleExport = () => {
    const rows = filtered.map((a) => ({
      RefID: a.refId,
      Session: sessions.find((s) => s.id === a.sessionId)?.title ?? '',
      Student: students.find((s) => s.id === a.studentId)?.fullName ?? '',
      Status: a.attendanceStatus,
      Assignment: a.assignmentTitle,
      CompletionStatus: a.completionStatus,
      CompletionPct: a.completionPercent,
      Remarks: a.remarks,
    }));
    exportToCSV('leo-attendance-progress.csv', rows);
    toast('Exported attendance log to CSV', 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Attendance & Progress"
        description="Track session roll-calls, assignment completion, and derived attendance percentages."
        badge={`${filtered.length} records`}
        actions={
          <>
            {can(role, 'attendance', 'export') && (
              <button type="button" onClick={handleExport} className="btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
            {can(role, 'attendance', 'create') && (
              <button
                type="button"
                onClick={() => {
                  setErrors({});
                  setModalOpen(true);
                }}
                className="btn-primary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Log Entry
              </button>
            )}
          </>
        }
      />

      <div className="card p-3.5 flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('records')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'records' ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" /> Attendance Log
          </button>
          <button
            type="button"
            onClick={() => setTab('rollcall')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'rollcall' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CheckSquare className="h-3.5 w-3.5" /> Batch Roll-Call
          </button>
        </div>

        {tab === 'records' && (
          <div className="flex flex-1 gap-2 max-w-xl">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search student, session, assignment..."
                className="input-field pl-9 !py-1.5"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field !w-auto !py-1.5 text-xs"
            >
              <option value="all">All Status</option>
              {ATT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {tab === 'records' ? (
        <div className="card overflow-hidden">
          {filtered.length === 0 ? (
            <EmptyState title="No attendance records" description="Log attendance or use Batch Roll-Call to mark a session." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Session</th>
                    <th className="px-4 py-3 font-semibold">Student</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Attendance</th>
                    <th className="px-4 py-3 font-semibold">Assignment</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Completion</th>
                    <th className="px-4 py-3 font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((a) => {
                    const ses = sessions.find((s) => s.id === a.sessionId);
                    const stu = students.find((s) => s.id === a.studentId);
                    const overall = computeStudentAttendanceStats(a.studentId, a.batchId, attendance);
                    return (
                      <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {a.refId}
                        </td>
                        <td className="px-4 py-3 min-w-[180px]">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{ses?.title ?? '—'}</div>
                          <div className="text-[11px] text-slate-500">
                            {formatDisplayDate(ses?.date, settings.policies.dateFormat)}
                          </div>
                        </td>
                        <td className="px-4 py-3 min-w-[150px]">
                          <div className="font-semibold">{stu?.studentAlias ?? '—'}</div>
                          <div className="text-[11px] text-teal-600 dark:text-teal-400">
                            Cohort Att: {overall.attendancePercent}%
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={a.attendanceStatus} />
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{a.assignmentTitle}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <StatusBadge status={a.completionStatus} />
                            <span className="font-semibold text-[11px]">{a.completionPercent}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-500 max-w-[200px] truncate">{a.remarks || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="card p-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-end justify-between">
            <div className="max-w-md flex-1">
              <label className="label-text">Select Session for Roll-Call</label>
              <select
                className="input-field"
                value={selectedSessionId}
                onChange={(e) => {
                  setSelectedSessionId(e.target.value);
                  setRollcallDraft({});
                }}
              >
                {sessions.filter((s) => !s.archived).map((s) => {
                  const b = batches.find((bt) => bt.id === s.batchId);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.date} · {s.title} ({b?.name})
                    </option>
                  );
                })}
              </select>
            </div>
            {can(role, 'attendance', 'create') && sessionStudents.length > 0 && (
              <button type="button" onClick={handleSaveRollcall} className="btn-teal text-xs">
                Save Roll-Call ({sessionStudents.length})
              </button>
            )}
          </div>

          {sessionStudents.length === 0 ? (
            <EmptyState title="No enrolled students in this batch" description="Enrol learners into this cohort to mark attendance." />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl">
              {sessionStudents.map((stu) => {
                const existing = attendance.find(
                  (a) => !a.archived && a.sessionId === selectedSessionId && a.studentId === stu.id,
                );
                const value = rollcallDraft[stu.id] ?? existing?.attendanceStatus ?? 'Present';
                return (
                  <div key={stu.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold">{stu.fullName}</div>
                      <div className="text-[11px] text-slate-500">
                        {stu.refId} · {stu.studentAlias}
                      </div>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {ATT_STATUSES.map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={!can(role, 'attendance', 'create')}
                          onClick={() => setRollcallDraft((prev) => ({ ...prev, [stu.id]: st }))}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                            value === st
                              ? st === 'Present'
                                ? 'bg-teal-600 text-white border-teal-600'
                                : st === 'Absent'
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : st === 'Late'
                                    ? 'bg-amber-500 text-white border-amber-500'
                                    : 'bg-slate-700 text-white border-slate-700'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Log Attendance Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Log Attendance & Module Progress"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleSaveEntry} className="btn-primary">
              Save Record
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="label-text">Session *</label>
            <select className="input-field" value={form.sessionId} onChange={(e) => setForm({ ...form, sessionId: e.target.value })}>
              {sessions.filter((s) => !s.archived).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.date} — {s.title} ({s.refId})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Student *</label>
            <select className="input-field" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}>
              {students.filter((s) => !s.archived).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.refId})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Attendance Status</label>
              <select
                className="input-field"
                value={form.attendanceStatus}
                onChange={(e) => setForm({ ...form, attendanceStatus: e.target.value as AttendanceStatus })}
              >
                {ATT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Completion %</label>
              <input
                type="number"
                min={0}
                max={100}
                className="input-field"
                value={form.completionPercent}
                onChange={(e) => setForm({ ...form, completionPercent: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Assignment / Module *</label>
              <input
                className="input-field"
                value={form.assignmentTitle}
                onChange={(e) => setForm({ ...form, assignmentTitle: e.target.value })}
              />
              {errors.assignmentTitle && <p className="text-[11px] text-rose-600 mt-1">{errors.assignmentTitle}</p>}
            </div>
            <div>
              <label className="label-text">Completion Status</label>
              <select
                className="input-field"
                value={form.completionStatus}
                onChange={(e) => setForm({ ...form, completionStatus: e.target.value as CompletionStatus })}
              >
                {COMP_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Remarks</label>
            <textarea rows={2} className="input-field" value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
