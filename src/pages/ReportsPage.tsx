import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAcademyStore } from '@/store/useAcademyStore';
import { computeBatchOccupancy, computeDashboardKPIs } from '@/lib/calculations';
import { exportToCSV, exportToExcel, formatINR } from '@/lib/utils';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/ToastProvider';

type ReportTab = 'occupancy' | 'collections' | 'attendance' | 'assessments';

export function ReportsPage() {
  const state = useAcademyStore();
  const { branches, courses, batches, students, attendance, assessments, feeReceipts, settings } = state;
  const { toast } = useToast();

  const [tab, setTab] = useState<ReportTab>('occupancy');
  const [branchFilter, setBranchFilter] = useState(settings.activeBranchId);

  const effectiveBranch = settings.activeBranchId !== 'all' ? settings.activeBranchId : branchFilter;
  const kpis = useMemo(() => computeDashboardKPIs(state, effectiveBranch), [state, effectiveBranch]);

  const occupancyRows = useMemo(() => {
    return batches
      .filter((b) => !b.archived && (effectiveBranch === 'all' || b.branchId === effectiveBranch))
      .map((b) => {
        const occ = computeBatchOccupancy(b, students);
        const crs = courses.find((c) => c.id === b.courseId);
        return {
          RefID: b.refId,
          Batch: b.name,
          Course: crs?.name ?? '—',
          Branch: branches.find((br) => br.id === b.branchId)?.city ?? '—',
          Enrolled: occ.enrolledCount,
          Capacity: occ.capacity,
          SeatsLeft: occ.seatsLeft,
          OccupancyPct: occ.occupancyPercent,
          Status: b.status,
        };
      });
  }, [batches, students, courses, branches, effectiveBranch]);

  const collectionRows = useMemo(() => {
    return feeReceipts
      .filter((r) => !r.archived && r.status !== 'Voided' && (effectiveBranch === 'all' || r.branchId === effectiveBranch))
      .map((r) => ({
        RefID: r.refId,
        Student: students.find((s) => s.id === r.studentId)?.fullName ?? '—',
        Branch: branches.find((br) => br.id === r.branchId)?.city ?? '—',
        SubtotalINR: r.subtotal,
        DiscountINR: r.discount,
        TaxINR: r.taxAmount,
        PayableINR: r.payable,
        PaidINR: r.paid,
        DueINR: r.due,
        Status: r.status,
      }));
  }, [feeReceipts, students, branches, effectiveBranch]);

  const attendanceRows = useMemo(() => {
    return batches
      .filter((b) => !b.archived && (effectiveBranch === 'all' || b.branchId === effectiveBranch))
      .map((b) => {
        const recs = attendance.filter((a) => !a.archived && a.batchId === b.id);
        const present = recs.filter((a) => a.attendanceStatus === 'Present').length;
        const late = recs.filter((a) => a.attendanceStatus === 'Late').length;
        const absent = recs.filter((a) => a.attendanceStatus === 'Absent').length;
        const pct = recs.length ? Math.round(((present + late * 0.75) / recs.length) * 100) : 0;
        return {
          RefID: b.refId,
          Batch: b.name,
          MarkedEntries: recs.length,
          Present: present,
          Late: late,
          Absent: absent,
          AttendancePct: pct,
        };
      });
  }, [batches, attendance, effectiveBranch]);

  const assessmentRows = useMemo(() => {
    return assessments
      .filter((a) => !a.archived)
      .filter((a) => {
        const b = batches.find((bt) => bt.id === a.batchId);
        return effectiveBranch === 'all' || b?.branchId === effectiveBranch;
      })
      .map((a) => ({
        RefID: a.refId,
        Student: students.find((s) => s.id === a.studentId)?.fullName ?? '—',
        Course: courses.find((c) => c.id === a.courseId)?.name ?? '—',
        Test: a.testName,
        ScorePct: a.computedScorePercent,
        AttendancePct: a.computedAttendancePercent,
        CertificateID: a.certificateId ?? '—',
        Status: a.status,
      }));
  }, [assessments, batches, students, courses, effectiveBranch]);

  const activeRows =
    tab === 'occupancy'
      ? occupancyRows
      : tab === 'collections'
        ? collectionRows
        : tab === 'attendance'
          ? attendanceRows
          : assessmentRows;

  const handleExportCSV = () => {
    exportToCSV(`leo-report-${tab}.csv`, activeRows);
    toast(`Exported ${tab} report to CSV`, 'info');
  };

  const handleExportExcel = () => {
    exportToExcel(`leo-report-${tab}.xlsx`, tab, activeRows);
    toast(`Exported ${tab} report to Excel`, 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & Analytics"
        description="Operational, occupancy, attendance, collection, and assessment completion reports from live stored data."
        actions={
          <>
            {settings.activeBranchId === 'all' && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="input-field !w-auto !py-1.5 text-xs"
                aria-label="Filter report by campus"
              >
                <option value="all">All Campuses</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.city}
                  </option>
                ))}
              </select>
            )}
            <button type="button" onClick={handleExportCSV} className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button type="button" onClick={handleExportExcel} className="btn-secondary text-xs">
              <Download className="h-3.5 w-3.5" /> Excel
            </button>
            <button type="button" onClick={() => window.print()} className="btn-primary text-xs">
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Enrolments</div>
          <div className="text-xl font-bold mt-0.5">{kpis.totalEnrolments}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Batch Occupancy</div>
          <div className="text-xl font-bold text-brand-700 dark:text-brand-300 mt-0.5">{kpis.batchOccupancyPercent}%</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Attendance</div>
          <div className="text-xl font-bold text-teal-600 mt-0.5">{kpis.attendancePercent}%</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Collected</div>
          <div className="text-xl font-bold text-emerald-600 mt-0.5">{formatINR(kpis.totalCollected)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Assessment Completion</div>
          <div className="text-xl font-bold text-amber-600 mt-0.5">{kpis.assessmentCompletionPercent}%</div>
        </div>
      </div>

      {/* Report Selector Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {(
          [
            ['occupancy', 'Batch Occupancy'],
            ['collections', 'Fee Collections'],
            ['attendance', 'Attendance Summary'],
            ['assessments', 'Assessment & Certs'],
          ] as Array<[ReportTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              tab === key
                ? 'bg-brand-600 text-white border-brand-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Chart Preview */}
      {tab === 'occupancy' && occupancyRows.length > 0 && (
        <div className="card p-4 print-area">
          <h2 className="text-sm font-bold mb-3">Batch Occupancy (%)</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={occupancyRows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="RefID" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="OccupancyPct" name="Occupancy %" fill="#6d28d9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {tab === 'attendance' && attendanceRows.length > 0 && (
        <div className="card p-4 print-area">
          <h2 className="text-sm font-bold mb-3">Attendance Rate by Cohort (%)</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceRows}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="RefID" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="AttendancePct" name="Attendance %" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Report Data Table */}
      <div className="card overflow-hidden print-area">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold capitalize">{tab} Report Data</h3>
          <span className="text-xs text-slate-500">{activeRows.length} rows</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b">
              <tr>
                {activeRows[0] &&
                  Object.keys(activeRows[0]).map((col) => (
                    <th key={col} className="px-4 py-2.5 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeRows.map((row, idx) => (
                <tr key={idx}>
                  {Object.values(row).map((val, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 whitespace-nowrap">
                      {String(val)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
