import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Eye,
  Edit2,
  Copy,
  Archive,
  RotateCcw,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can } from '@/lib/permissions';
import { courseSchema } from '@/lib/validation';
import { exportToCSV, exportToExcel, formatDisplayDate, formatINR, uid } from '@/lib/utils';
import type { AssessmentMethod, Course, CourseModuleItem } from '@/types/models';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal, Drawer } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useToast } from '@/components/ui/ToastProvider';

const ASSESSMENT_METHODS: AssessmentMethod[] = [
  'Written Exam',
  'Practical Lab',
  'Capstone Project',
  'Viva & Demo',
  'Mixed Evaluation',
];

export function CoursesPage() {
  const {
    courses,
    batches,
    students,
    branches,
    settings,
    addCourse,
    updateCourse,
    archiveCourse,
    duplicateCourse,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'refId' | 'name' | 'fee' | 'durationHours'>('updatedAt' as 'refId');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [viewing, setViewing] = useState<Course | null>(null);
  const [confirmArchive, setConfirmArchive] = useState<Course | null>(null);

  const [form, setForm] = useState({
    name: '',
    version: 'v1.0',
    category: 'Software Engineering',
    durationHours: 60,
    prerequisites: 'None',
    fee: 20000,
    assessmentMethod: 'Mixed Evaluation' as AssessmentMethod,
    passThreshold: settings.policies.defaultPassThreshold,
    attendanceThreshold: settings.policies.defaultAttendanceThreshold,
    branchId: branches[0]?.id ?? 'br_chn',
    description: '',
    active: true,
  });
  const [modules, setModules] = useState<CourseModuleItem[]>([
    { id: uid('m'), code: 'MOD-101', title: 'Core Foundations', hours: 20, order: 1, deliverable: 'Lab Exercise' },
  ]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses
      .filter((c) => {
        if (settings.activeBranchId !== 'all' && c.branchId !== settings.activeBranchId) return false;
        if (statusFilter === 'active' && (c.archived || !c.active)) return false;
        if (statusFilter === 'archived' && !c.archived && c.active) return false;
        if (methodFilter !== 'all' && c.assessmentMethod !== methodFilter) return false;
        if (q) {
          return (
            c.refId.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            c.category.toLowerCase().includes(q) ||
            c.prerequisites.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'fee') return b.fee - a.fee;
        if (sortBy === 'durationHours') return b.durationHours - a.durationHours;
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [courses, settings.activeBranchId, statusFilter, methodFilter, query, sortBy]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      version: 'v1.0',
      category: 'Software Engineering',
      durationHours: 60,
      prerequisites: 'None',
      fee: 20000,
      assessmentMethod: 'Mixed Evaluation',
      passThreshold: settings.policies.defaultPassThreshold,
      attendanceThreshold: settings.policies.defaultAttendanceThreshold,
      branchId: settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? 'br_chn',
      description: '',
      active: true,
    });
    setModules([
      { id: uid('m'), code: 'MOD-101', title: 'Introduction & Setup', hours: 16, order: 1, deliverable: 'Starter Project' },
    ]);
    setErrors({});
    setFormOpen(true);
  };

  const openEdit = (course: Course) => {
    setEditing(course);
    setForm({
      name: course.name,
      version: course.version,
      category: course.category,
      durationHours: course.durationHours,
      prerequisites: course.prerequisites,
      fee: course.fee,
      assessmentMethod: course.assessmentMethod,
      passThreshold: course.passThreshold,
      attendanceThreshold: course.attendanceThreshold,
      branchId: course.branchId,
      description: course.description,
      active: course.active,
    });
    setModules(course.modules.map((m) => ({ ...m })));
    setErrors({});
    setFormOpen(true);
  };

  const handleSave = () => {
    const parsed = courseSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) nextErr[String(i.path[0])] = i.message;
      });
      setErrors(nextErr);
      return;
    }
    const cleanModules = modules.filter((m) => m.title.trim().length > 0);
    if (cleanModules.length === 0) {
      setErrors({ modules: 'Add at least one syllabus module.' });
      return;
    }

    const res = editing
      ? updateCourse(editing.id, { ...parsed.data, modules: cleanModules })
      : addCourse({ ...parsed.data, modules: cleanModules });

    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setFormOpen(false);
  };

  const exportRows = () =>
    filtered.map((c) => ({
      RefID: c.refId,
      Course: c.name,
      Version: c.version,
      Category: c.category,
      ModulesCount: c.modules.length,
      DurationHours: c.durationHours,
      Prerequisites: c.prerequisites,
      FeeINR: c.fee,
      AssessmentMethod: c.assessmentMethod,
      PassThresholdPct: c.passThreshold,
      AttendanceThresholdPct: c.attendanceThreshold,
      Status: c.archived ? 'Archived' : c.active ? 'Active' : 'Inactive',
      LastUpdated: c.updatedAt,
    }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Courses & Curriculum"
        description="Manage versioned course catalogs, syllabus modules, fee baselines, and assessment thresholds."
        badge={`${filtered.length} shown`}
        actions={
          <>
            {can(role, 'courses', 'export') && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    exportToCSV('leo-courses.csv', exportRows());
                    toast('Exported filtered courses to CSV', 'info');
                  }}
                  className="btn-secondary text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportToExcel('leo-courses.xlsx', 'Courses', exportRows());
                    toast('Exported filtered courses to Excel', 'info');
                  }}
                  className="btn-secondary text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Excel
                </button>
              </>
            )}
            {can(role, 'courses', 'create') && (
              <button type="button" onClick={openCreate} className="btn-primary text-xs">
                <Plus className="h-3.5 w-3.5" /> New Course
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
            placeholder="Search reference ID, course name, category..."
            className="input-field pl-9 !py-1.5"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'archived')}
          className="input-field !w-auto !py-1.5 text-xs"
          aria-label="Filter by status"
        >
          <option value="all">All Status</option>
          <option value="active">Active Only</option>
          <option value="archived">Archived / Inactive</option>
        </select>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="input-field !w-auto !py-1.5 text-xs"
          aria-label="Filter by assessment method"
        >
          <option value="all">All Assessment Methods</option>
          {ASSESSMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="input-field !w-auto !py-1.5 text-xs"
          aria-label="Sort courses"
        >
          <option value="refId">Recently Updated</option>
          <option value="name">Name (A–Z)</option>
          <option value="fee">Fee (High–Low)</option>
          <option value="durationHours">Duration (High–Low)</option>
        </select>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            title="No courses match your filters"
            description="Try clearing search criteria or create a new versioned course."
            action={
              can(role, 'courses', 'create') ? (
                <button type="button" onClick={openCreate} className="btn-primary text-xs">
                  <Plus className="h-3.5 w-3.5" /> Create Course
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Course</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Modules</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Duration</th>
                  <th className="px-4 py-3 font-semibold">Prerequisites</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap text-right">Fee</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Assessment</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Updated</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((course) => (
                  <tr key={course.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap">
                      {course.refId}
                    </td>
                    <td className="px-4 py-3 min-w-[200px]">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{course.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {course.version} · {course.category}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 dark:bg-brand-900/30 px-2 py-0.5 font-semibold text-brand-700 dark:text-brand-300">
                        <BookOpen className="h-3 w-3" /> {course.modules.length}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium">{course.durationHours} hrs</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-[160px] truncate">
                      {course.prerequisites}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{formatINR(course.fee)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {course.assessmentMethod}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={course.archived ? 'Archived' : course.active ? 'Active' : 'Inactive'} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                      {formatDisplayDate(course.updatedAt, settings.policies.dateFormat)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(course)}
                          aria-label={`View ${course.name}`}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-600"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {can(role, 'courses', 'edit') && (
                          <button
                            type="button"
                            onClick={() => openEdit(course)}
                            aria-label={`Edit ${course.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-teal-600"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {can(role, 'courses', 'create') && (
                          <button
                            type="button"
                            onClick={() => {
                              const r = duplicateCourse(course.id);
                              toast(r.message, r.ok ? 'success' : 'error');
                            }}
                            aria-label={`Duplicate ${course.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-sky-600"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {can(role, 'courses', 'archive') && (
                          <button
                            type="button"
                            onClick={() => setConfirmArchive(course)}
                            aria-label={course.archived ? `Restore ${course.name}` : `Archive ${course.name}`}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-rose-600"
                          >
                            {course.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create/Edit Course Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Course — ${editing.refId}` : 'Create Course & Syllabus'}
        subtitle="Define course version, fee baseline, eligibility thresholds, and syllabus modules."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setFormOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleSave} className="btn-primary">
              {editing ? 'Save Changes' : 'Create Course'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="label-text">Course Name *</label>
              <input
                className="input-field"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Full-Stack React & TypeScript"
              />
              {errors.name && <p className="text-[11px] text-rose-600 mt-1">{errors.name}</p>}
            </div>
            <div>
              <label className="label-text">Version *</label>
              <input
                className="input-field"
                value={form.version}
                onChange={(e) => setForm({ ...form, version: e.target.value })}
              />
              {errors.version && <p className="text-[11px] text-rose-600 mt-1">{errors.version}</p>}
            </div>
            <div>
              <label className="label-text">Category *</label>
              <input
                className="input-field"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              />
            </div>
            <div>
              <label className="label-text">Duration (Hours) *</label>
              <input
                type="number"
                min={1}
                className="input-field"
                value={form.durationHours}
                onChange={(e) => setForm({ ...form, durationHours: Number(e.target.value) })}
              />
              {errors.durationHours && <p className="text-[11px] text-rose-600 mt-1">{errors.durationHours}</p>}
            </div>
            <div>
              <label className="label-text">Course Fee (INR) *</label>
              <input
                type="number"
                min={0}
                className="input-field"
                value={form.fee}
                onChange={(e) => setForm({ ...form, fee: Number(e.target.value) })}
              />
              {errors.fee && <p className="text-[11px] text-rose-600 mt-1">{errors.fee}</p>}
            </div>
            <div>
              <label className="label-text">Assessment Method</label>
              <select
                className="input-field"
                value={form.assessmentMethod}
                onChange={(e) => setForm({ ...form, assessmentMethod: e.target.value as AssessmentMethod })}
              >
                {ASSESSMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Primary Campus</label>
              <select
                className="input-field"
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-text">Pass Threshold (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                className="input-field"
                value={form.passThreshold}
                onChange={(e) => setForm({ ...form, passThreshold: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label-text">Attendance Threshold (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                className="input-field"
                value={form.attendanceThreshold}
                onChange={(e) => setForm({ ...form, attendanceThreshold: Number(e.target.value) })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Prerequisites</label>
              <input
                className="input-field"
                value={form.prerequisites}
                onChange={(e) => setForm({ ...form, prerequisites: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Description</label>
              <textarea
                rows={2}
                className="input-field"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium sm:col-span-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              Active for new batch enrolments
            </label>
          </div>

          {/* Syllabus Modules */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Syllabus Modules ({modules.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setModules((prev) => [
                    ...prev,
                    {
                      id: uid('m'),
                      code: `MOD-${101 + prev.length}`,
                      title: '',
                      hours: 12,
                      order: prev.length + 1,
                      deliverable: '',
                    },
                  ])
                }
                className="btn-secondary !py-1 !px-2.5 text-xs"
              >
                <Plus className="h-3 w-3" /> Add Module
              </button>
            </div>
            {errors.modules && <p className="text-[11px] text-rose-600 mb-2">{errors.modules}</p>}
            <div className="space-y-2">
              {modules.map((mod, idx) => (
                <div key={mod.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className="input-field col-span-2 !py-1.5 text-xs font-mono"
                    value={mod.code}
                    placeholder="Code"
                    onChange={(e) =>
                      setModules((prev) => prev.map((m, i) => (i === idx ? { ...m, code: e.target.value } : m)))
                    }
                  />
                  <input
                    className="input-field col-span-5 !py-1.5 text-xs"
                    value={mod.title}
                    placeholder="Module title"
                    onChange={(e) =>
                      setModules((prev) => prev.map((m, i) => (i === idx ? { ...m, title: e.target.value } : m)))
                    }
                  />
                  <input
                    type="number"
                    min={1}
                    className="input-field col-span-2 !py-1.5 text-xs"
                    value={mod.hours}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, hours: Number(e.target.value) } : m)),
                      )
                    }
                  />
                  <input
                    className="input-field col-span-2 !py-1.5 text-xs"
                    value={mod.deliverable}
                    placeholder="Deliverable"
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((m, i) => (i === idx ? { ...m, deliverable: e.target.value } : m)),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setModules((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove module"
                    className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Course Detail Drawer */}
      <Drawer
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.name ?? ''}
        subtitle={viewing ? `${viewing.refId} · ${viewing.version} · ${viewing.category}` : ''}
        footer={
          viewing && can(role, 'courses', 'edit') ? (
            <button
              type="button"
              onClick={() => {
                const c = viewing;
                setViewing(null);
                openEdit(c);
              }}
              className="btn-primary text-xs"
            >
              Edit Course
            </button>
          ) : undefined
        }
      >
        {viewing && (
          <div className="space-y-5 text-xs">
            <div className="flex items-center gap-2">
              <StatusBadge status={viewing.archived ? 'Archived' : viewing.active ? 'Active' : 'Inactive'} />
              <span className="text-slate-500">Method: {viewing.assessmentMethod}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{viewing.description || 'No description provided.'}</p>

            <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <div>
                <div className="text-slate-400">Fee Baseline</div>
                <div className="font-bold text-sm">{formatINR(viewing.fee)}</div>
              </div>
              <div>
                <div className="text-slate-400">Duration</div>
                <div className="font-bold text-sm">{viewing.durationHours} hours</div>
              </div>
              <div>
                <div className="text-slate-400">Pass Threshold</div>
                <div className="font-semibold">{viewing.passThreshold}%</div>
              </div>
              <div>
                <div className="text-slate-400">Attendance Threshold</div>
                <div className="font-semibold">{viewing.attendanceThreshold}%</div>
              </div>
            </div>

            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-2">
                Syllabus Modules ({viewing.modules.length})
              </h3>
              <div className="space-y-2">
                {viewing.modules.map((m) => (
                  <div key={m.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex justify-between gap-2">
                    <div>
                      <span className="font-mono text-brand-600 dark:text-brand-400 mr-2">{m.code}</span>
                      <span className="font-semibold">{m.title}</span>
                      {m.deliverable && <div className="text-[11px] text-slate-500 mt-0.5">Deliverable: {m.deliverable}</div>}
                    </div>
                    <span className="font-semibold text-slate-500 whitespace-nowrap">{m.hours}h</span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-2">Linked Batches</h3>
              {batches.filter((b) => b.courseId === viewing.id).length === 0 ? (
                <p className="text-slate-400">No batches created for this course yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {batches
                    .filter((b) => b.courseId === viewing.id)
                    .map((b) => (
                      <div key={b.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800/50">
                        <div>
                          <div className="font-semibold">{b.name}</div>
                          <div className="text-[11px] text-slate-500">{b.refId} · {b.scheduleDays}</div>
                        </div>
                        <StatusBadge status={b.status} />
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 mb-1">Enrolled Learners</h3>
              <p className="text-slate-500">
                {students.filter((s) => !s.archived && s.courseId === viewing.id).length} total learner records linked.
              </p>
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={!!confirmArchive}
        onClose={() => setConfirmArchive(null)}
        title={confirmArchive?.archived ? 'Restore Course?' : 'Archive Course?'}
        description={
          confirmArchive?.archived
            ? `Restore "${confirmArchive.name}" so new batches can be scheduled.`
            : `Archive "${confirmArchive?.name}"? Historical batches and certificates remain intact.`
        }
        confirmLabel={confirmArchive?.archived ? 'Restore' : 'Archive'}
        danger={!confirmArchive?.archived}
        onConfirm={() => {
          if (!confirmArchive) return;
          const r = archiveCourse(confirmArchive.id, !confirmArchive.archived);
          toast(r.message, r.ok ? 'success' : 'error');
        }}
      />
    </div>
  );
}
