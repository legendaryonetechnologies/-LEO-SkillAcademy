import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  CalendarClock,
  ClipboardCheck,
  IndianRupee,
  Award,
  ArrowUpRight,
  Plus,
  Clock,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useAcademyStore } from '@/store/useAcademyStore';
import { computeBatchOccupancy, computeDashboardKPIs } from '@/lib/calculations';
import { formatDisplayDate, formatDateTime, formatINR } from '@/lib/utils';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PageHeader } from '@/components/ui/PageHeader';
import { can } from '@/lib/permissions';

const PIE_COLORS = ['#6d28d9', '#0d9488', '#f59e0b', '#e11d48', '#64748b'];

export function DashboardPage() {
  const state = useAcademyStore();
  const navigate = useNavigate();
  const { settings, branches, courses, batches, sessions, instructors, rooms, assessments, activityLog } = state;
  const role = settings.activeRole;

  const [branchFilter, setBranchFilter] = useState(settings.activeBranchId);
  const [dateRange, setDateRange] = useState<'all' | '90d' | '30d'>('all');

  const effectiveBranch = settings.activeBranchId !== 'all' ? settings.activeBranchId : branchFilter;

  const { dateFrom, dateTo } = useMemo(() => {
    if (dateRange === 'all') return { dateFrom: undefined, dateTo: undefined };
    const end = new Date('2026-12-25');
    const start = new Date(end);
    start.setDate(end.getDate() - (dateRange === '30d' ? 30 : 90));
    return {
      dateFrom: start.toISOString().slice(0, 10),
      dateTo: end.toISOString().slice(0, 10),
    };
  }, [dateRange]);

  const kpis = useMemo(
    () => computeDashboardKPIs(state, effectiveBranch, dateFrom, dateTo),
    [state, effectiveBranch, dateFrom, dateTo],
  );

  const occupancyChartData = useMemo(() => {
    return batches
      .filter((b) => !b.archived && (effectiveBranch === 'all' || b.branchId === effectiveBranch) && b.status !== 'Cancelled')
      .slice(0, 7)
      .map((b) => {
        const occ = computeBatchOccupancy(b, state.students);
        return {
          name: b.refId,
          fullName: b.name,
          Enrolled: occ.enrolledCount,
          Capacity: occ.capacity,
          pct: occ.occupancyPercent,
        };
      });
  }, [batches, state.students, effectiveBranch]);

  const collectionsChartData = useMemo(() => {
    return branches
      .filter((br) => effectiveBranch === 'all' || br.id === effectiveBranch)
      .map((br) => {
        const recs = state.feeReceipts.filter(
          (r) => !r.archived && r.branchId === br.id && r.status !== 'Voided' && r.status !== 'Refunded',
        );
        return {
          name: br.city,
          Collected: recs.reduce((s, r) => s + r.paid, 0),
          Outstanding: recs.reduce((s, r) => s + r.due, 0),
        };
      });
  }, [branches, state.feeReceipts, effectiveBranch]);

  const assessmentPieData = useMemo(() => {
    const counts: Record<string, number> = {};
    assessments
      .filter((a) => !a.archived)
      .forEach((a) => {
        const b = batches.find((bt) => bt.id === a.batchId);
        if (effectiveBranch !== 'all' && b?.branchId !== effectiveBranch) return;
        counts[a.status] = (counts[a.status] ?? 0) + 1;
      });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [assessments, batches, effectiveBranch]);

  const upcomingSessions = useMemo(() => {
    return sessions
      .filter((s) => !s.archived && s.status === 'Scheduled')
      .filter((s) => {
        const b = batches.find((bt) => bt.id === s.batchId);
        return effectiveBranch === 'all' || b?.branchId === effectiveBranch;
      })
      .sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`))
      .slice(0, 5);
  }, [sessions, batches, effectiveBranch]);

  const kpiCards = [
    {
      label: 'Active Enrolments',
      value: kpis.totalEnrolments.toString(),
      sub: `${kpis.totalStudentsAll} total learner records`,
      icon: Users,
      accent: 'text-brand-600 dark:text-brand-300 bg-brand-50 dark:bg-brand-900/40',
      to: '/students',
    },
    {
      label: 'Batch Occupancy',
      value: `${kpis.batchOccupancyPercent}%`,
      sub: `${kpis.totalSeatsUsed} / ${kpis.totalCapacity} seats filled`,
      icon: CalendarClock,
      accent: 'text-teal-600 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/40',
      to: '/batches',
    },
    {
      label: 'Attendance Rate',
      value: `${kpis.attendancePercent}%`,
      sub: `From ${kpis.attendanceRecordsCount} marked entries`,
      icon: ClipboardCheck,
      accent: 'text-sky-600 dark:text-sky-300 bg-sky-50 dark:bg-sky-900/40',
      to: '/attendance',
    },
    {
      label: 'Fee Collections',
      value: formatINR(kpis.totalCollected),
      sub: `${kpis.collectionPercent}% of ${formatINR(kpis.totalBilled)}`,
      icon: IndianRupee,
      accent: 'text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/40',
      to: '/fees',
    },
    {
      label: 'Assessment Completion',
      value: `${kpis.assessmentCompletionPercent}%`,
      sub: `${kpis.certificatesIssued} demo certs issued`,
      icon: Award,
      accent: 'text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/40',
      to: '/assessments',
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cohort Dashboard"
        description="Live operational overview computed from stored academy records across Tamil Nadu campuses."
        badge={`${settings.activeBranchId === 'all' ? 'All Branches' : branches.find((b) => b.id === settings.activeBranchId)?.city ?? ''}`}
        actions={
          <>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as 'all' | '90d' | '30d')}
              aria-label="Dashboard date range"
              className="input-field !w-auto !py-1.5 text-xs"
            >
              <option value="all">All Time</option>
              <option value="90d">Last 90 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
            {settings.activeBranchId === 'all' && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Dashboard branch filter"
                className="input-field !w-auto !py-1.5 text-xs"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.city}
                  </option>
                ))}
              </select>
            )}
            {can(role, 'students', 'create') && (
              <button type="button" onClick={() => navigate('/students')} className="btn-primary text-xs !py-1.5">
                <Plus className="h-3.5 w-3.5" />
                Enrol Learner
              </button>
            )}
          </>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => navigate(card.to)}
              className="card p-4 text-left hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-elevated transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${card.accent}`}>
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <ArrowUpRight className="h-4 w-4 text-slate-300 group-hover:text-brand-600 transition-colors" />
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {card.value}
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mt-0.5">{card.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{card.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Quick Workflow Actions */}
      <div className="card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-teal-500" />
          End-to-End Lifecycle: Course → Batch → Enrol → Attendance → Assessment → Certificate
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate('/courses')} className="btn-secondary text-xs !py-1.5">
            <BookOpen className="h-3.5 w-3.5 text-brand-600" /> Courses ({courses.filter((c) => !c.archived).length})
          </button>
          <button type="button" onClick={() => navigate('/batches')} className="btn-secondary text-xs !py-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-teal-600" /> Timetable
          </button>
          <button type="button" onClick={() => navigate('/attendance')} className="btn-secondary text-xs !py-1.5">
            <ClipboardCheck className="h-3.5 w-3.5 text-sky-600" /> Mark Roll-Call
          </button>
          <button type="button" onClick={() => navigate('/assessments')} className="btn-teal text-xs !py-1.5">
            <Award className="h-3.5 w-3.5" /> Issue Certs ({kpis.eligiblePendingIssue})
          </button>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Batch Occupancy Chart */}
        <div className="card p-4 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Batch Occupancy vs Capacity</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active seats filled across cohorts</p>
            </div>
            <button type="button" onClick={() => navigate('/batches')} className="text-xs font-semibold text-brand-600 hover:underline">
              View Batches
            </button>
          </div>
          {occupancyChartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">No batches in selected filter</div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={occupancyChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: number, name: string) => [val, name]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                  />
                  <Bar dataKey="Capacity" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Enrolled" fill="#6d28d9" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Assessment Status Pie */}
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Assessment Stages</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Eligibility & certification funnel</p>
            </div>
          </div>
          {assessmentPieData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-400">No assessment data</div>
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={assessmentPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={3}
                    >
                      {assessmentPieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mt-2">
                {assessmentPieData.map((item, i) => (
                  <div key={item.name} className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="truncate">{item.name}</span>
                    <span className="font-bold ml-auto">{item.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row: Class Timeline + Collections Chart + Pending & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Upcoming Class Timeline */}
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-teal-600" />
              Class Timeline
            </h2>
            <button type="button" onClick={() => navigate('/batches')} className="text-xs font-semibold text-teal-600 hover:underline">
              Full Schedule
            </button>
          </div>
          {upcomingSessions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No upcoming scheduled sessions.</div>
          ) : (
            <div className="space-y-3">
              {upcomingSessions.map((ses) => {
                const batch = batches.find((b) => b.id === ses.batchId);
                const ins = instructors.find((i) => i.id === ses.instructorId);
                const room = rooms.find((r) => r.id === ses.roomId);
                return (
                  <div
                    key={ses.id}
                    className="relative pl-4 border-l-2 border-brand-200 dark:border-brand-800 pb-1"
                  >
                    <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-brand-600" />
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {ses.title}
                      </div>
                      <StatusBadge status={ses.status} />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatDisplayDate(ses.date, settings.policies.dateFormat)} · {ses.startTime}–{ses.endTime}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {batch?.name} · {room?.name} · {ins?.name}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Collections by Campus */}
        <div className="card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Collections vs Due (INR)</h2>
            <button type="button" onClick={() => navigate('/fees')} className="text-xs font-semibold text-brand-600 hover:underline">
              Accounts
            </button>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={collectionsChartData} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="Collected" fill="#0d9488" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Outstanding" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                <AlertTriangle className="h-3.5 w-3.5" /> Open / Partial Receipts
              </span>
              <span className="font-bold">{kpis.pendingReceipts}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-teal-700 dark:text-teal-400 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5" /> Eligible Certs Awaiting Issue
              </span>
              <span className="font-bold">{kpis.eligiblePendingIssue}</span>
            </div>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="card p-4">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Recent Activity</h2>
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {activityLog.slice(0, 7).map((act) => (
              <div key={act.id} className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{act.action}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {act.entityRef}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{act.summary}</p>
                <div className="text-[10px] text-slate-400 mt-1">
                  {act.actorName} · {formatDateTime(act.timestamp)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
