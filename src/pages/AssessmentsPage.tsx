import { useMemo, useState } from 'react';
import { Plus, Search, Download, Award, Printer, RefreshCw, Ban } from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can } from '@/lib/permissions';
import { assessmentSchema } from '@/lib/validation';
import { computeStudentAttendanceStats, evaluateEligibility } from '@/lib/calculations';
import { exportToCSV, formatDisplayDate, todayISO } from '@/lib/utils';
import type { AssessmentRecord } from '@/types/models';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Logo } from '@/components/ui/Logo';
import { useToast } from '@/components/ui/ToastProvider';

export function AssessmentsPage() {
  const {
    assessments,
    courses,
    batches,
    students,
    attendance,
    settings,
    addAssessment,
    recalculateAssessmentEligibility,
    issueCertificate,
    revokeCertificate,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [printCert, setPrintCert] = useState<AssessmentRecord | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AssessmentRecord | null>(null);

  const defaultStudent = students.find((s) => !s.archived) ?? students[0];
  const defaultCourse = courses.find((c) => c.id === defaultStudent?.courseId) ?? courses[0];

  const [form, setForm] = useState({
    courseId: defaultCourse?.id ?? '',
    batchId: defaultStudent?.batchId ?? '',
    studentId: defaultStudent?.id ?? '',
    testName: 'Final Cohort Evaluation',
    assessmentDate: todayISO(),
    marksAwarded: 78,
    marksMax: 100,
    passThreshold: defaultCourse?.passThreshold ?? settings.policies.defaultPassThreshold,
    attendanceThreshold: defaultCourse?.attendanceThreshold ?? settings.policies.defaultAttendanceThreshold,
    remarks: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const liveStats = useMemo(() => {
    const att = computeStudentAttendanceStats(form.studentId, form.batchId, attendance);
    const ev = evaluateEligibility({
      marksAwarded: form.marksAwarded,
      marksMax: form.marksMax,
      passThreshold: form.passThreshold,
      attendancePercent: att.attendancePercent,
      attendanceThreshold: form.attendanceThreshold,
    });
    return { att, ev };
  }, [form, attendance]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assessments.filter((a) => {
      if (a.archived) return false;
      const b = batches.find((bt) => bt.id === a.batchId);
      if (settings.activeBranchId !== 'all' && b?.branchId !== settings.activeBranchId) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        const stu = students.find((s) => s.id === a.studentId);
        const crs = courses.find((c) => c.id === a.courseId);
        return (
          a.refId.toLowerCase().includes(q) ||
          a.testName.toLowerCase().includes(q) ||
          (a.certificateId ?? '').toLowerCase().includes(q) ||
          (stu?.fullName ?? '').toLowerCase().includes(q) ||
          (crs?.name ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [assessments, batches, students, courses, settings.activeBranchId, statusFilter, query]);

  const handleSave = () => {
    const parsed = assessmentSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) nextErr[String(i.path[0])] = i.message;
      });
      setErrors(nextErr);
      return;
    }
    const res = addAssessment(parsed.data);
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setModalOpen(false);
  };

  const handleExport = () => {
    const rows = filtered.map((a) => ({
      RefID: a.refId,
      Course: courses.find((c) => c.id === a.courseId)?.name ?? '',
      Student: students.find((s) => s.id === a.studentId)?.fullName ?? '',
      Test: a.testName,
      Marks: `${a.marksAwarded}/${a.marksMax}`,
      ScorePct: a.computedScorePercent,
      PassThresholdPct: a.passThreshold,
      AttendancePct: a.computedAttendancePercent,
      AttendanceThresholdPct: a.attendanceThreshold,
      CertificateID: a.certificateId ?? '',
      Status: a.status,
    }));
    exportToCSV('leo-assessments-certificates.csv', rows);
    toast('Exported assessments to CSV', 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Assessment & Certificates"
        description="Automated demo eligibility rules from attendance + test marks, with printable fictional certificates."
        badge={`${filtered.length} records`}
        actions={
          <>
            {can(role, 'assessments', 'export') && (
              <button type="button" onClick={handleExport} className="btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
            {can(role, 'assessments', 'create') && (
              <button
                type="button"
                onClick={() => {
                  setErrors({});
                  setModalOpen(true);
                }}
                className="btn-primary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> Record Assessment
              </button>
            )}
          </>
        }
      />

      {/* Disclaimer */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-900/20 dark:border-amber-800 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
        <strong>Demo Notice:</strong> All eligibility calculations and printable certificates are simulated local records for demonstration only and do not represent accredited or government-recognized credentials.
      </div>

      {/* Filters */}
      <div className="card p-3.5 flex flex-col sm:flex-row gap-3 sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reference ID, certificate ID, learner, test..."
            className="input-field pl-9 !py-1.5"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field !w-auto !py-1.5 text-xs"
        >
          <option value="all">All Status</option>
          <option value="Pending Evaluation">Pending Evaluation</option>
          <option value="Eligible">Eligible</option>
          <option value="Not Eligible">Not Eligible</option>
          <option value="Certificate Issued">Certificate Issued</option>
          <option value="Revoked">Revoked</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState title="No assessments found" description="Record test marks to evaluate certification eligibility." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Course & Learner</th>
                  <th className="px-4 py-3 font-semibold">Test</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Marks / Score</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Thresholds (Pass / Att.)</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Certificate ID</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((a) => {
                  const crs = courses.find((c) => c.id === a.courseId);
                  const stu = students.find((s) => s.id === a.studentId);
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap">
                        {a.refId}
                      </td>
                      <td className="px-4 py-3 min-w-[180px]">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{stu?.fullName ?? '—'}</div>
                        <div className="text-[11px] text-slate-500">{crs?.name ?? '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{a.testName}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatDisplayDate(a.assessmentDate, settings.policies.dateFormat)}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold">
                          {a.marksAwarded}/{a.marksMax}
                        </span>{' '}
                        <span className="text-slate-500">({a.computedScorePercent}%)</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-[11px]">
                        <div>
                          Score ≥ <strong>{a.passThreshold}%</strong>
                        </div>
                        <div>
                          Att. {a.computedAttendancePercent}% / <strong>{a.attendanceThreshold}%</strong>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-teal-700 dark:text-teal-400">
                        {a.certificateId ?? '—'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={a.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {can(role, 'assessments', 'edit') && a.status !== 'Certificate Issued' && (
                            <button
                              type="button"
                              onClick={() => {
                                const r = recalculateAssessmentEligibility(a.id);
                                toast(r.message, r.ok ? 'info' : 'error');
                              }}
                              title="Recompute eligibility from latest attendance"
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-sky-600"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {can(role, 'assessments', 'approve') && a.status === 'Eligible' && (
                            <button
                              type="button"
                              onClick={() => {
                                const r = issueCertificate(a.id);
                                toast(r.message, r.ok ? 'success' : 'error');
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                            >
                              <Award className="h-3 w-3" /> Issue
                            </button>
                          )}
                          {a.status === 'Certificate Issued' && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPrintCert(a)}
                                className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-brand-700"
                              >
                                <Printer className="h-3 w-3" /> Print
                              </button>
                              {can(role, 'assessments', 'archive') && (
                                <button
                                  type="button"
                                  onClick={() => setRevokeTarget(a)}
                                  title="Revoke certificate"
                                  className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </>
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

      {/* Record Assessment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Assessment & Evaluate Eligibility"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleSave} className="btn-primary">
              Save Assessment
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div>
            <label className="label-text">Learner *</label>
            <select
              className="input-field"
              value={form.studentId}
              onChange={(e) => {
                const stu = students.find((s) => s.id === e.target.value);
                const crs = courses.find((c) => c.id === stu?.courseId);
                setForm({
                  ...form,
                  studentId: e.target.value,
                  batchId: stu?.batchId ?? form.batchId,
                  courseId: stu?.courseId ?? form.courseId,
                  passThreshold: crs?.passThreshold ?? form.passThreshold,
                  attendanceThreshold: crs?.attendanceThreshold ?? form.attendanceThreshold,
                });
              }}
            >
              {students.filter((s) => !s.archived).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.refId})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Test / Exam Name *</label>
              <input className="input-field" value={form.testName} onChange={(e) => setForm({ ...form, testName: e.target.value })} />
              {errors.testName && <p className="text-[11px] text-rose-600 mt-1">{errors.testName}</p>}
            </div>
            <div>
              <label className="label-text">Assessment Date *</label>
              <input type="date" className="input-field" value={form.assessmentDate} onChange={(e) => setForm({ ...form, assessmentDate: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Marks Awarded *</label>
              <input type="number" min={0} className="input-field" value={form.marksAwarded} onChange={(e) => setForm({ ...form, marksAwarded: Number(e.target.value) })} />
              {errors.marksAwarded && <p className="text-[11px] text-rose-600 mt-1">{errors.marksAwarded}</p>}
            </div>
            <div>
              <label className="label-text">Max Marks *</label>
              <input type="number" min={1} className="input-field" value={form.marksMax} onChange={(e) => setForm({ ...form, marksMax: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Pass Threshold (%)</label>
              <input type="number" min={1} max={100} className="input-field" value={form.passThreshold} onChange={(e) => setForm({ ...form, passThreshold: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Attendance Threshold (%)</label>
              <input type="number" min={1} max={100} className="input-field" value={form.attendanceThreshold} onChange={(e) => setForm({ ...form, attendanceThreshold: Number(e.target.value) })} />
            </div>
          </div>

          <div
            className={`rounded-xl border p-3 text-xs ${
              liveStats.ev.eligible
                ? 'border-teal-200 bg-teal-50 text-teal-900 dark:bg-teal-900/20 dark:border-teal-800 dark:text-teal-200'
                : 'border-rose-200 bg-rose-50 text-rose-900 dark:bg-rose-900/20 dark:border-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="font-bold">
              Computed Eligibility: {liveStats.ev.eligible ? 'ELIGIBLE' : 'NOT ELIGIBLE'}
            </div>
            <div className="mt-1">
              Score: <strong>{liveStats.ev.scorePercent}%</strong> (req ≥ {form.passThreshold}%) · Attendance:{' '}
              <strong>{liveStats.att.attendancePercent}%</strong> (req ≥ {form.attendanceThreshold}%)
            </div>
            <div className="text-[11px] opacity-90 mt-0.5">{liveStats.ev.reason}</div>
          </div>
        </div>
      </Modal>

      {/* Printable Demo Certificate Modal */}
      {printCert && (
        <Modal
          open={!!printCert}
          onClose={() => setPrintCert(null)}
          title="Printable Demo Certificate Preview"
          size="xl"
          footer={
            <>
              <button type="button" onClick={() => setPrintCert(null)} className="btn-secondary">
                Close
              </button>
              <button type="button" onClick={() => window.print()} className="btn-primary">
                <Printer className="h-4 w-4" /> Print / Save PDF
              </button>
            </>
          }
        >
          {(() => {
            const stu = students.find((s) => s.id === printCert.studentId);
            const crs = courses.find((c) => c.id === printCert.courseId);
            return (
              <div className="print-area border-4 border-double border-brand-700 rounded-xl p-8 md:p-12 bg-white text-slate-900 text-center relative overflow-hidden">
                <div className="absolute top-3 right-3 rounded-full bg-amber-100 border border-amber-300 px-3 py-0.5 text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                  Fictional Demo Certificate
                </div>
                <div className="flex justify-center mb-3">
                  <Logo className="h-14 w-14" />
                </div>
                <div className="text-xs uppercase tracking-[0.25em] text-brand-700 font-bold">
                  {settings.profile.instituteName}
                </div>
                <div className="text-[11px] text-teal-700 font-medium mt-0.5">
                  {settings.profile.tagline}
                </div>
                <h2 className="text-3xl font-extrabold text-slate-900 mt-5 tracking-tight">
                  Certificate of Completion
                </h2>
                <p className="text-sm text-slate-500 mt-4">This demo record certifies that</p>
                <div className="text-2xl font-bold text-brand-800 mt-2 underline decoration-teal-500 decoration-2 underline-offset-4">
                  {stu?.fullName ?? 'Demo Learner'}
                </div>
                <p className="text-sm text-slate-600 mt-4 max-w-xl mx-auto leading-relaxed">
                  has successfully fulfilled the simulated course requirements for{' '}
                  <strong className="text-slate-900">{crs?.name ?? 'Training Program'}</strong> ({crs?.version}) with a score of{' '}
                  <strong>{printCert.computedScorePercent}%</strong> and cohort attendance of{' '}
                  <strong>{printCert.computedAttendancePercent}%</strong>.
                </p>

                <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs pt-6 border-t border-slate-200">
                  <div>
                    <div className="text-slate-400 uppercase tracking-wider text-[10px]">Certificate ID</div>
                    <div className="font-mono font-bold text-teal-700 mt-1">{printCert.certificateId}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 uppercase tracking-wider text-[10px]">Issued Date</div>
                    <div className="font-semibold mt-1">
                      {formatDisplayDate(printCert.issuedAt, settings.policies.dateFormat)}
                    </div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{settings.profile.signatoryName}</div>
                    <div className="text-slate-500 text-[11px]">{settings.profile.signatoryTitle}</div>
                  </div>
                </div>
                <p className="mt-6 text-[10px] text-slate-400">
                  Powered by Legendary One · Simulated demo output only — not an accredited or legally binding certificate.
                </p>
              </div>
            );
          })()}
        </Modal>
      )}

      <ConfirmDialog
        open={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        title="Revoke Demo Certificate?"
        description={`Revoke ${revokeTarget?.certificateId}? The assessment history will remain preserved as Revoked.`}
        confirmLabel="Revoke"
        danger
        onConfirm={() => {
          if (!revokeTarget) return;
          const r = revokeCertificate(revokeTarget.id, 'Administrative review');
          toast(r.message, r.ok ? 'warning' : 'error');
        }}
      />
    </div>
  );
}
