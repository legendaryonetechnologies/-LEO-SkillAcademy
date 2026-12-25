import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  CalendarClock,
  List,
  Edit2,
  Archive,
  RotateCcw,
  Clock,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can } from '@/lib/permissions';
import { batchSchema, sessionSchema } from '@/lib/validation';
import { computeBatchOccupancy, detectSessionConflicts } from '@/lib/calculations';
import { exportToCSV, formatDisplayDate, todayISO } from '@/lib/utils';
import type { Batch, BatchStatus, ScheduledSession, SessionStatus } from '@/types/models';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/ToastProvider';

export function BatchesPage() {
  const {
    batches,
    sessions,
    courses,
    instructors,
    rooms,
    branches,
    students,
    settings,
    addBatch,
    updateBatch,
    archiveBatch,
    addSession,
    updateSession,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;

  const [tab, setTab] = useState<'batches' | 'timeline'>('batches');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [batchModal, setBatchModal] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<Batch | null>(null);

  const [sessionModal, setSessionModal] = useState(false);
  const [batchForm, setBatchForm] = useState({
    name: '',
    courseId: courses[0]?.id ?? '',
    instructorId: instructors[0]?.id ?? '',
    roomId: rooms[0]?.id ?? '',
    branchId: branches[0]?.id ?? '',
    startDate: todayISO(),
    endDate: '2027-02-28',
    scheduleDays: 'Mon, Wed, Fri',
    startTime: '10:00',
    endTime: '12:00',
    capacity: 15,
    status: 'Open' as BatchStatus,
    notes: '',
  });
  const [batchErrors, setBatchErrors] = useState<Record<string, string>>({});

  const [sessionForm, setSessionForm] = useState({
    batchId: batches[0]?.id ?? '',
    title: '',
    moduleId: '',
    instructorId: instructors[0]?.id ?? '',
    roomId: rooms[0]?.id ?? '',
    date: todayISO(),
    startTime: '10:00',
    endTime: '12:00',
    status: 'Scheduled' as SessionStatus,
    topicNotes: '',
  });
  const [sessionErrors, setSessionErrors] = useState<Record<string, string>>({});

  const liveConflicts = useMemo(() => {
    if (!sessionModal || sessionForm.status === 'Cancelled') return [];
    return detectSessionConflicts(sessionForm, sessions);
  }, [sessionModal, sessionForm, sessions]);

  const filteredBatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return batches.filter((b) => {
      if (settings.activeBranchId !== 'all' && b.branchId !== settings.activeBranchId) return false;
      if (statusFilter === 'active' && (b.archived || b.status === 'Archived' || b.status === 'Cancelled')) return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && b.status !== statusFilter) return false;
      if (q) {
        const course = courses.find((c) => c.id === b.courseId)?.name ?? '';
        const ins = instructors.find((i) => i.id === b.instructorId)?.name ?? '';
        return (
          b.refId.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q) ||
          course.toLowerCase().includes(q) ||
          ins.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, settings.activeBranchId, statusFilter, query, courses, instructors]);

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...sessions]
      .filter((s) => {
        const batch = batches.find((b) => b.id === s.batchId);
        if (settings.activeBranchId !== 'all' && batch?.branchId !== settings.activeBranchId) return false;
        if (statusFilter !== 'all' && statusFilter !== 'active' && s.status !== statusFilter) return false;
        if (q) {
          return (
            s.refId.toLowerCase().includes(q) ||
            s.title.toLowerCase().includes(q) ||
            (batch?.name ?? '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
  }, [sessions, batches, settings.activeBranchId, statusFilter, query]);

  const openCreateBatch = () => {
    setEditingBatch(null);
    const defaultBranch = settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? 'br_chn';
    setBatchForm({
      name: '',
      courseId: courses.find((c) => !c.archived)?.id ?? '',
      instructorId: instructors[0]?.id ?? '',
      roomId: rooms.find((r) => r.branchId === defaultBranch)?.id ?? rooms[0]?.id ?? '',
      branchId: defaultBranch,
      startDate: todayISO(),
      endDate: '2027-02-28',
      scheduleDays: 'Mon, Wed, Fri',
      startTime: '10:00',
      endTime: '12:00',
      capacity: 15,
      status: 'Open',
      notes: '',
    });
    setBatchErrors({});
    setBatchModal(true);
  };

  const openEditBatch = (batch: Batch) => {
    setEditingBatch(batch);
    setBatchForm({
      name: batch.name,
      courseId: batch.courseId,
      instructorId: batch.instructorId,
      roomId: batch.roomId,
      branchId: batch.branchId,
      startDate: batch.startDate,
      endDate: batch.endDate,
      scheduleDays: batch.scheduleDays,
      startTime: batch.startTime,
      endTime: batch.endTime,
      capacity: batch.capacity,
      status: batch.status,
      notes: batch.notes ?? '',
    });
    setBatchErrors({});
    setBatchModal(true);
  };

  const saveBatch = () => {
    const parsed = batchSchema.safeParse(batchForm);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) nextErr[String(i.path[0])] = i.message;
      });
      setBatchErrors(nextErr);
      return;
    }
    const res = editingBatch ? updateBatch(editingBatch.id, parsed.data) : addBatch(parsed.data);
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setBatchModal(false);
  };

  const openScheduleSession = (batch?: Batch) => {
    const b = batch ?? batches.find((bt) => !bt.archived);
    setSessionForm({
      batchId: b?.id ?? '',
      title: '',
      moduleId: '',
      instructorId: b?.instructorId ?? instructors[0]?.id ?? '',
      roomId: b?.roomId ?? rooms[0]?.id ?? '',
      date: todayISO(),
      startTime: b?.startTime ?? '10:00',
      endTime: b?.endTime ?? '12:00',
      status: 'Scheduled',
      topicNotes: '',
    });
    setSessionErrors({});
    setSessionModal(true);
  };

  const saveSession = () => {
    const parsed = sessionSchema.safeParse(sessionForm);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) nextErr[String(i.path[0])] = i.message;
      });
      setSessionErrors(nextErr);
      return;
    }
    const batch = batches.find((b) => b.id === parsed.data.batchId);
    const res = addSession({
      ...parsed.data,
      courseId: batch?.courseId ?? '',
    });
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setSessionModal(false);
  };

  const handleMarkSessionCompleted = (s: ScheduledSession) => {
    const res = updateSession(s.id, { status: 'Completed' });
    toast(res.message, res.ok ? 'success' : 'error');
  };

  const exportBatches = () => {
    const rows = filteredBatches.map((b) => {
      const occ = computeBatchOccupancy(b, students);
      return {
        RefID: b.refId,
        Batch: b.name,
        Course: courses.find((c) => c.id === b.courseId)?.name ?? '',
        Instructor: instructors.find((i) => i.id === b.instructorId)?.name ?? '',
        Room: rooms.find((r) => r.id === b.roomId)?.name ?? '',
        StartDate: b.startDate,
        EndDate: b.endDate,
        Schedule: `${b.scheduleDays} (${b.startTime}-${b.endTime})`,
        Enrolled: occ.enrolledCount,
        Capacity: occ.capacity,
        OccupancyPct: occ.occupancyPercent,
        Status: b.status,
      };
    });
    exportToCSV('leo-batches.csv', rows);
    toast('Exported batches to CSV', 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Batches & Sessions"
        description="Cohort schedules, seat capacity tracking, room/instructor conflict checks, and class timeline."
        badge={tab === 'batches' ? `${filteredBatches.length} batches` : `${filteredSessions.length} sessions`}
        actions={
          <>
            {can(role, 'batches', 'export') && (
              <button type="button" onClick={exportBatches} className="btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
            {can(role, 'batches', 'create') && (
              <>
                <button type="button" onClick={() => openScheduleSession()} className="btn-teal text-xs">
                  <Clock className="h-3.5 w-3.5" /> Schedule Session
                </button>
                <button type="button" onClick={openCreateBatch} className="btn-primary text-xs">
                  <Plus className="h-3.5 w-3.5" /> New Batch
                </button>
              </>
            )}
          </>
        }
      />

      {/* Tabs & Filters */}
      <div className="card p-3.5 flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
          <button
            type="button"
            onClick={() => {
              setTab('batches');
              setStatusFilter('all');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'batches'
                ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <List className="h-3.5 w-3.5" /> Cohorts / Batches
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('timeline');
              setStatusFilter('all');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'timeline'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" /> Class Timeline
          </button>
        </div>

        <div className="flex flex-1 gap-2 max-w-xl">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'batches' ? 'Search batch, course, instructor...' : 'Search session title or batch...'}
              className="input-field pl-9 !py-1.5"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field !w-auto !py-1.5 text-xs"
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            {tab === 'batches' ? (
              <>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Draft">Draft</option>
                <option value="Archived">Archived</option>
              </>
            ) : (
              <>
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Rescheduled">Rescheduled</option>
                <option value="Cancelled">Cancelled</option>
              </>
            )}
          </select>
        </div>
      </div>

      {tab === 'batches' ? (
        <div className="card overflow-hidden">
          {filteredBatches.length === 0 ? (
            <EmptyState
              title="No batches found"
              description="Create a new cohort batch or adjust your search filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Batch & Course</th>
                    <th className="px-4 py-3 font-semibold">Instructor & Room</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Start / End</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Capacity</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Sessions</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredBatches.map((batch) => {
                    const course = courses.find((c) => c.id === batch.courseId);
                    const ins = instructors.find((i) => i.id === batch.instructorId);
                    const room = rooms.find((r) => r.id === batch.roomId);
                    const occ = computeBatchOccupancy(batch, students);
                    const sesCount = sessions.filter((s) => !s.archived && s.batchId === batch.id).length;
                    return (
                      <tr key={batch.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {batch.refId}
                        </td>
                        <td className="px-4 py-3 min-w-[200px]">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{batch.name}</div>
                          <div className="text-[11px] text-slate-500">{course?.name ?? '—'}</div>
                        </td>
                        <td className="px-4 py-3 min-w-[160px]">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{ins?.name ?? '—'}</div>
                          <div className="text-[11px] text-slate-500">{room?.name ?? '—'}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div>{formatDisplayDate(batch.startDate, settings.policies.dateFormat)}</div>
                          <div className="text-[11px] text-slate-500">
                            to {formatDisplayDate(batch.endDate, settings.policies.dateFormat)}
                          </div>
                        </td>
                        <td className="px-4 py-3 min-w-[130px]">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-semibold">
                              {occ.enrolledCount}/{occ.capacity}
                            </span>
                            <span className="text-slate-500">{occ.occupancyPercent}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                occ.occupancyPercent >= 90 ? 'bg-amber-500' : 'bg-teal-500'
                              }`}
                              style={{ width: `${occ.occupancyPercent}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-600 dark:text-slate-300">
                          {sesCount}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={batch.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {can(role, 'batches', 'create') && (
                              <button
                                type="button"
                                onClick={() => openScheduleSession(batch)}
                                title="Schedule session for this batch"
                                className="p-1.5 rounded-md text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/30"
                              >
                                <Clock className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {can(role, 'batches', 'edit') && (
                              <button
                                type="button"
                                onClick={() => openEditBatch(batch)}
                                aria-label={`Edit ${batch.name}`}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-600"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {can(role, 'batches', 'archive') && (
                              <button
                                type="button"
                                onClick={() => setConfirmArchive(batch)}
                                aria-label={batch.archived ? 'Restore batch' : 'Archive batch'}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600"
                              >
                                {batch.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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
      ) : (
        <div className="space-y-3">
          {filteredSessions.length === 0 ? (
            <div className="card">
              <EmptyState title="No scheduled sessions" description="Schedule a class session to populate the timeline." />
            </div>
          ) : (
            filteredSessions.map((ses) => {
              const batch = batches.find((b) => b.id === ses.batchId);
              const ins = instructors.find((i) => i.id === ses.instructorId);
              const room = rooms.find((r) => r.id === ses.roomId);
              return (
                <div
                  key={ses.id}
                  className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-teal-300 dark:hover:border-teal-800 transition-colors"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="rounded-xl bg-brand-50 dark:bg-brand-900/40 px-3 py-2 text-center shrink-0 min-w-[76px]">
                      <div className="text-[11px] font-bold text-brand-700 dark:text-brand-300">
                        {formatDisplayDate(ses.date, 'dd MMM yyyy').slice(0, 6)}
                      </div>
                      <div className="text-[10px] font-medium text-teal-600 dark:text-teal-400">
                        {ses.startTime}
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] text-slate-400">{ses.refId}</span>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{ses.title}</h3>
                        <StatusBadge status={ses.status} />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {batch?.name ?? '—'} · {ses.startTime}–{ses.endTime} · {room?.name ?? '—'} · {ins?.name ?? '—'}
                      </p>
                      {ses.topicNotes && (
                        <p className="text-[11px] text-slate-500 mt-1">{ses.topicNotes}</p>
                      )}
                    </div>
                  </div>
                  {can(role, 'batches', 'edit') && ses.status === 'Scheduled' && (
                    <button
                      type="button"
                      onClick={() => handleMarkSessionCompleted(ses)}
                      className="btn-secondary text-xs !py-1.5 shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" /> Mark Completed
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Batch Modal */}
      <Modal
        open={batchModal}
        onClose={() => setBatchModal(false)}
        title={editingBatch ? `Edit Batch — ${editingBatch.refId}` : 'Create New Cohort Batch'}
        subtitle="Configure course, instructor, classroom, schedule, and seat capacity."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setBatchModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={saveBatch} className="btn-primary">
              {editingBatch ? 'Save Batch' : 'Create Batch'}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="label-text">Batch Name *</label>
            <input
              className="input-field"
              value={batchForm.name}
              onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
              placeholder="e.g., FS-Jan27 Evening Cohort"
            />
            {batchErrors.name && <p className="text-[11px] text-rose-600 mt-1">{batchErrors.name}</p>}
          </div>
          <div>
            <label className="label-text">Course *</label>
            <select
              className="input-field"
              value={batchForm.courseId}
              onChange={(e) => setBatchForm({ ...batchForm, courseId: e.target.value })}
            >
              {courses.filter((c) => !c.archived).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.version})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Campus / Branch *</label>
            <select
              className="input-field"
              value={batchForm.branchId}
              onChange={(e) => setBatchForm({ ...batchForm, branchId: e.target.value })}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Instructor *</label>
            <select
              className="input-field"
              value={batchForm.instructorId}
              onChange={(e) => setBatchForm({ ...batchForm, instructorId: e.target.value })}
            >
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} — {i.specialization}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Room / Lab *</label>
            <select
              className="input-field"
              value={batchForm.roomId}
              onChange={(e) => setBatchForm({ ...batchForm, roomId: e.target.value })}
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} (Cap {r.capacity})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Start Date *</label>
            <input
              type="date"
              className="input-field"
              value={batchForm.startDate}
              onChange={(e) => setBatchForm({ ...batchForm, startDate: e.target.value })}
            />
          </div>
          <div>
            <label className="label-text">End Date *</label>
            <input
              type="date"
              className="input-field"
              value={batchForm.endDate}
              onChange={(e) => setBatchForm({ ...batchForm, endDate: e.target.value })}
            />
            {batchErrors.endDate && <p className="text-[11px] text-rose-600 mt-1">{batchErrors.endDate}</p>}
          </div>
          <div>
            <label className="label-text">Start Time *</label>
            <input
              type="time"
              className="input-field"
              value={batchForm.startTime}
              onChange={(e) => setBatchForm({ ...batchForm, startTime: e.target.value })}
            />
          </div>
          <div>
            <label className="label-text">End Time *</label>
            <input
              type="time"
              className="input-field"
              value={batchForm.endTime}
              onChange={(e) => setBatchForm({ ...batchForm, endTime: e.target.value })}
            />
            {batchErrors.endTime && <p className="text-[11px] text-rose-600 mt-1">{batchErrors.endTime}</p>}
          </div>
          <div>
            <label className="label-text">Schedule Days</label>
            <input
              className="input-field"
              value={batchForm.scheduleDays}
              onChange={(e) => setBatchForm({ ...batchForm, scheduleDays: e.target.value })}
              placeholder="Mon, Wed, Fri"
            />
          </div>
          <div>
            <label className="label-text">Seat Capacity *</label>
            <input
              type="number"
              min={1}
              className="input-field"
              value={batchForm.capacity}
              onChange={(e) => setBatchForm({ ...batchForm, capacity: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label-text">Status</label>
            <select
              className="input-field"
              value={batchForm.status}
              onChange={(e) => setBatchForm({ ...batchForm, status: e.target.value as BatchStatus })}
            >
              {(['Draft', 'Open', 'In Progress', 'Completed', 'Cancelled'] as BatchStatus[]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label-text">Notes</label>
            <textarea
              rows={2}
              className="input-field"
              value={batchForm.notes}
              onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })}
            />
          </div>
        </div>
      </Modal>

      {/* Schedule Session Modal */}
      <Modal
        open={sessionModal}
        onClose={() => setSessionModal(false)}
        title="Schedule Class Session"
        subtitle="Real-time conflict checking prevents overlapping room or instructor bookings."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setSessionModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={saveSession} className="btn-teal">
              Save Session
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          {liveConflicts.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Timetable Conflict Detected</div>
                <div>{liveConflicts[0].message}</div>
              </div>
            </div>
          )}
          <div>
            <label className="label-text">Batch *</label>
            <select
              className="input-field"
              value={sessionForm.batchId}
              onChange={(e) => {
                const b = batches.find((bt) => bt.id === e.target.value);
                setSessionForm({
                  ...sessionForm,
                  batchId: e.target.value,
                  instructorId: b?.instructorId ?? sessionForm.instructorId,
                  roomId: b?.roomId ?? sessionForm.roomId,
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
            <label className="label-text">Session Title *</label>
            <input
              className="input-field"
              value={sessionForm.title}
              onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
              placeholder="e.g., Hooks Workshop & Code Review"
            />
            {sessionErrors.title && <p className="text-[11px] text-rose-600 mt-1">{sessionErrors.title}</p>}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label-text">Date *</label>
              <input
                type="date"
                className="input-field"
                value={sessionForm.date}
                onChange={(e) => setSessionForm({ ...sessionForm, date: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Start *</label>
              <input
                type="time"
                className="input-field"
                value={sessionForm.startTime}
                onChange={(e) => setSessionForm({ ...sessionForm, startTime: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">End *</label>
              <input
                type="time"
                className="input-field"
                value={sessionForm.endTime}
                onChange={(e) => setSessionForm({ ...sessionForm, endTime: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Instructor</label>
              <select
                className="input-field"
                value={sessionForm.instructorId}
                onChange={(e) => setSessionForm({ ...sessionForm, instructorId: e.target.value })}
              >
                {instructors.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Room</label>
              <select
                className="input-field"
                value={sessionForm.roomId}
                onChange={(e) => setSessionForm({ ...sessionForm, roomId: e.target.value })}
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label-text">Topic Notes</label>
            <textarea
              rows={2}
              className="input-field"
              value={sessionForm.topicNotes}
              onChange={(e) => setSessionForm({ ...sessionForm, topicNotes: e.target.value })}
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmArchive}
        onClose={() => setConfirmArchive(null)}
        title={confirmArchive?.archived ? 'Restore Batch?' : 'Archive Batch?'}
        description={`Confirm ${confirmArchive?.archived ? 'restoring' : 'archiving'} batch "${confirmArchive?.name}". Linked student records and history are preserved.`}
        confirmLabel={confirmArchive?.archived ? 'Restore' : 'Archive'}
        danger={!confirmArchive?.archived}
        onConfirm={() => {
          if (!confirmArchive) return;
          const r = archiveBatch(confirmArchive.id, !confirmArchive.archived);
          toast(r.message, r.ok ? 'success' : 'error');
        }}
      />
    </div>
  );
}
