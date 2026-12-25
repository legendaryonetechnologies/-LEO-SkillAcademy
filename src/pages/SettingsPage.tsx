import React, { useRef, useState } from 'react';
import { Save, Download, Upload, RotateCcw, Shield, Building2, History } from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can, PERMISSION_MATRIX, ROLE_LIST } from '@/lib/permissions';
import { downloadJSON, formatDateTime } from '@/lib/utils';
import { PageHeader } from '@/components/ui/PageHeader';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import type { ModuleKey } from '@/types/models';

const MODULES: ModuleKey[] = [
  'dashboard',
  'courses',
  'batches',
  'students',
  'attendance',
  'assessments',
  'fees',
  'reports',
  'settings',
];

export function SettingsPage() {
  const {
    settings,
    branches,
    activityLog,
    updateSettings,
    exportBackupData,
    restoreBackupData,
    resetDemoData,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;
  const canEdit = can(role, 'settings', 'edit');

  const [tab, setTab] = useState<'profile' | 'policies' | 'roles' | 'data'>('profile');
  const [profile, setProfile] = useState(settings.profile);
  const [policies, setPolicies] = useState(settings.policies);
  const [formats, setFormats] = useState(settings.formats);
  const [confirmReset, setConfirmReset] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const saveProfile = () => {
    updateSettings({ profile });
    toast('Business profile saved locally (reflected on certificates & receipts).', 'success');
  };

  const savePolicies = () => {
    updateSettings({ policies, formats });
    toast('Policies & reference formats saved.', 'success');
  };

  const handleBackup = () => {
    downloadJSON(`leo-skillacademy-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackupData());
    toast('Downloaded JSON backup.', 'info');
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = restoreBackupData(parsed);
        toast(res.message, res.ok ? 'success' : 'error');
      } catch {
        toast('Could not parse backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Governance"
        description="Configure institute profile, policies, reference formats, simulated roles, backups, and demo data reset."
      />

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['profile', 'Business Profile'],
            ['policies', 'Policies & Formats'],
            ['roles', 'Roles & Permissions'],
            ['data', 'Backup, History & Reset'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              tab === key
                ? 'bg-brand-600 text-white border-brand-600'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Building2 className="h-4 w-4 text-brand-600" /> Institute Profile (Used on Printouts)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="label-text">Institute Name</label>
              <input className="input-field" disabled={!canEdit} value={profile.instituteName} onChange={(e) => setProfile({ ...profile, instituteName: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Tagline</label>
              <input className="input-field" disabled={!canEdit} value={profile.tagline} onChange={(e) => setProfile({ ...profile, tagline: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Email</label>
              <input className="input-field" disabled={!canEdit} value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Phone</label>
              <input className="input-field" disabled={!canEdit} value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label-text">Headquarters Address</label>
              <input className="input-field" disabled={!canEdit} value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Signatory Name (Certificates)</label>
              <input className="input-field" disabled={!canEdit} value={profile.signatoryName} onChange={(e) => setProfile({ ...profile, signatoryName: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Signatory Title</label>
              <input className="input-field" disabled={!canEdit} value={profile.signatoryTitle} onChange={(e) => setProfile({ ...profile, signatoryTitle: e.target.value })} />
            </div>
            <div>
              <label className="label-text">Demo GST Label</label>
              <input className="input-field font-mono" disabled={!canEdit} value={profile.gstDemoLabel} onChange={(e) => setProfile({ ...profile, gstDemoLabel: e.target.value })} />
            </div>
          </div>
          {canEdit && (
            <div className="pt-2">
              <button type="button" onClick={saveProfile} className="btn-primary text-xs">
                <Save className="h-3.5 w-3.5" /> Save Profile
              </button>
            </div>
          )}

          <div className="pt-4 border-t">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2">Active Tamil Nadu Campuses</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {branches.map((b) => (
                <div key={b.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border text-xs">
                  <div className="font-bold">{b.name}</div>
                  <div className="text-slate-500 mt-0.5">{b.address}</div>
                  <div className="text-teal-600 font-medium mt-1">{b.phone}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'policies' && (
        <div className="card p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="label-text">Default Demo Tax Rate (%)</label>
              <input type="number" min={0} max={50} disabled={!canEdit} className="input-field" value={policies.defaultTaxRate} onChange={(e) => setPolicies({ ...policies, defaultTaxRate: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Default Pass Threshold (%)</label>
              <input type="number" min={1} max={100} disabled={!canEdit} className="input-field" value={policies.defaultPassThreshold} onChange={(e) => setPolicies({ ...policies, defaultPassThreshold: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Default Attendance Threshold (%)</label>
              <input type="number" min={1} max={100} disabled={!canEdit} className="input-field" value={policies.defaultAttendanceThreshold} onChange={(e) => setPolicies({ ...policies, defaultAttendanceThreshold: Number(e.target.value) })} />
            </div>
            <div>
              <label className="label-text">Date Display Format</label>
              <select disabled={!canEdit} className="input-field" value={policies.dateFormat} onChange={(e) => setPolicies({ ...policies, dateFormat: e.target.value as typeof policies.dateFormat })}>
                <option value="dd MMM yyyy">25 Dec 2026</option>
                <option value="dd/MM/yyyy">25/12/2026</option>
                <option value="yyyy-MM-dd">2026-12-25</option>
              </select>
            </div>
            <div>
              <label className="label-text">Operating Hours</label>
              <input disabled={!canEdit} className="input-field" value={policies.operatingHours} onChange={(e) => setPolicies({ ...policies, operatingHours: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium mt-5 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={policies.enableConflictCheck}
                onChange={(e) => setPolicies({ ...policies, enableConflictCheck: e.target.checked })}
              />
              Enforce Timetable Conflict Checks
            </label>
          </div>

          <div className="pt-4 border-t">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">Reference ID Prefixes</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="label-text">Course</label>
                <input disabled={!canEdit} className="input-field font-mono" value={formats.coursePrefix} onChange={(e) => setFormats({ ...formats, coursePrefix: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <label className="label-text">Batch</label>
                <input disabled={!canEdit} className="input-field font-mono" value={formats.batchPrefix} onChange={(e) => setFormats({ ...formats, batchPrefix: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <label className="label-text">Student</label>
                <input disabled={!canEdit} className="input-field font-mono" value={formats.studentPrefix} onChange={(e) => setFormats({ ...formats, studentPrefix: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <label className="label-text">Certificate</label>
                <input disabled={!canEdit} className="input-field font-mono" value={formats.certificatePrefix} onChange={(e) => setFormats({ ...formats, certificatePrefix: e.target.value.toUpperCase() })} />
              </div>
            </div>
          </div>

          {canEdit && (
            <button type="button" onClick={savePolicies} className="btn-primary text-xs">
              <Save className="h-3.5 w-3.5" /> Save Policies & Formats
            </button>
          )}
        </div>
      )}

      {tab === 'roles' && (
        <div className="card p-5 space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 dark:bg-amber-900/20 dark:border-amber-800 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <Shield className="h-4 w-4 shrink-0" />
            <span>
              <strong>Frontend Demo Controls:</strong> Role permissions simulate visibility and actions locally and are not production-grade security.
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 border-b">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Module</th>
                  {ROLE_LIST.map((r) => (
                    <th key={r.key} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                      {r.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {MODULES.map((mod) => (
                  <tr key={mod}>
                    <td className="px-3 py-2 font-semibold capitalize">{mod}</td>
                    {ROLE_LIST.map((r) => {
                      const actions = PERMISSION_MATRIX[r.key][mod];
                      return (
                        <td key={r.key} className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {actions.length ? actions.join(', ') : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'data' && (
        <div className="space-y-4">
          <div className="card p-5 space-y-3">
            <h2 className="text-sm font-bold">Local Backup, Restore & Reset</h2>
            <p className="text-xs text-slate-500">
              All records live inside your browser&apos;s LocalStorage. Export a JSON snapshot anytime or reset to the realistic Tamil Nadu seed dataset.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleBackup} className="btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-secondary text-xs">
                <Upload className="h-3.5 w-3.5" /> Restore JSON Backup
              </button>
              <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleRestore} />
              <button type="button" onClick={() => setConfirmReset(true)} className="btn-danger text-xs">
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
              </button>
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2 text-sm font-bold mb-3">
              <History className="h-4 w-4 text-teal-600" /> Activity Audit History ({activityLog.length})
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
              {activityLog.map((act) => (
                <div key={act.id} className="flex items-start justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div>
                    <span className="font-semibold">{act.action}</span>{' '}
                    <span className="font-mono text-[11px] text-brand-600">{act.entityRef}</span>
                    <div className="text-slate-500 mt-0.5">{act.summary}</div>
                  </div>
                  <div className="text-right text-[11px] text-slate-400 whitespace-nowrap">
                    <div>{act.actorName}</div>
                    <div>{formatDateTime(act.timestamp)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset All Demo Data?"
        description="This replaces all changes in LocalStorage with the original realistic LEO SkillAcademy seed dataset."
        confirmLabel="Reset Data"
        danger
        onConfirm={() => {
          resetDemoData();
          toast('Demo dataset restored to initial seed.', 'warning');
        }}
      />
    </div>
  );
}
