import { useMemo, useState } from 'react';
import { Plus, Download, IndianRupee, Printer, CheckCircle2, Ban, Wallet } from 'lucide-react';
import { useAcademyStore } from '@/store/useAcademyStore';
import { can } from '@/lib/permissions';
import { exportToCSV, formatDisplayDate, formatINR, roundCurrency, todayISO } from '@/lib/utils';
import type { FeeReceipt, PaymentEntry } from '@/types/models';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Logo } from '@/components/ui/Logo';
import { useToast } from '@/components/ui/ToastProvider';

export function FeesPage() {
  const {
    feeReceipts,
    instructorPayouts,
    students,
    courses,
    instructors,
    sessions,
    settings,
    recordPayment,
    voidReceipt,
    addInstructorPayout,
    updatePayoutStatus,
  } = useAcademyStore();
  const { toast } = useToast();
  const role = settings.activeRole;

  const [tab, setTab] = useState<'receipts' | 'payouts'>('receipts');
  const [statusFilter, setStatusFilter] = useState('all');

  const [payModal, setPayModal] = useState<FeeReceipt | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentEntry['method']>('UPI (Demo)');
  const [payRef, setPayRef] = useState('');

  const [printReceipt, setPrintReceipt] = useState<FeeReceipt | null>(null);
  const [voidTarget, setVoidTarget] = useState<FeeReceipt | null>(null);

  const [payoutModal, setPayoutModal] = useState(false);
  const [payoutInstructorId, setPayoutInstructorId] = useState(instructors[0]?.id ?? '');
  const [payoutPeriod, setPayoutPeriod] = useState('Dec 2026');
  const [payoutSessions, setPayoutSessions] = useState(8);
  const [payoutAdj, setPayoutAdj] = useState(0);

  const filteredReceipts = useMemo(() => {
    return feeReceipts.filter((r) => {
      if (r.archived) return false;
      if (settings.activeBranchId !== 'all' && r.branchId !== settings.activeBranchId) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [feeReceipts, settings.activeBranchId, statusFilter]);

  const filteredPayouts = useMemo(() => {
    return instructorPayouts.filter((p) => {
      if (settings.activeBranchId !== 'all' && p.branchId !== settings.activeBranchId) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      return true;
    });
  }, [instructorPayouts, settings.activeBranchId, statusFilter]);

  const totals = useMemo(() => {
    const valid = filteredReceipts.filter((r) => r.status !== 'Voided' && r.status !== 'Refunded');
    return {
      payable: roundCurrency(valid.reduce((s, r) => s + r.payable, 0)),
      paid: roundCurrency(valid.reduce((s, r) => s + r.paid, 0)),
      due: roundCurrency(valid.reduce((s, r) => s + r.due, 0)),
    };
  }, [filteredReceipts]);

  const handleRecordPayment = () => {
    if (!payModal) return;
    const res = recordPayment(payModal.id, {
      date: todayISO(),
      amount: Number(payAmount),
      method: payMethod,
      reference: payRef.trim() || `DEMO-${Date.now().toString().slice(-5)}`,
    });
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    toast(res.message, 'success');
    setPayModal(null);
  };

  const handleCreatePayout = () => {
    const ins = instructors.find((i) => i.id === payoutInstructorId);
    if (!ins) return;
    const total = roundCurrency(payoutSessions * ins.sessionRate + payoutAdj);
    const res = addInstructorPayout({
      instructorId: ins.id,
      branchId: ins.branchId,
      period: payoutPeriod,
      sessionsCompleted: payoutSessions,
      sessionRate: ins.sessionRate,
      adjustments: payoutAdj,
      totalAmount: total,
      paidAmount: 0,
      status: 'Draft',
      notes: 'Simulated estimate based on instructor session rate.',
    });
    toast(res.message, res.ok ? 'success' : 'error');
    setPayoutModal(false);
  };

  const handleExport = () => {
    if (tab === 'receipts') {
      exportToCSV(
        'leo-fee-receipts.csv',
        filteredReceipts.map((r) => ({
          RefID: r.refId,
          Student: students.find((s) => s.id === r.studentId)?.fullName ?? '',
          Subtotal: r.subtotal,
          Discount: r.discount,
          TaxRate: r.taxRate,
          TaxAmount: r.taxAmount,
          Payable: r.payable,
          Paid: r.paid,
          Due: r.due,
          Status: r.status,
        })),
      );
    } else {
      exportToCSV(
        'leo-instructor-payouts.csv',
        filteredPayouts.map((p) => ({
          RefID: p.refId,
          Instructor: instructors.find((i) => i.id === p.instructorId)?.name ?? '',
          Period: p.period,
          SessionsCompleted: p.sessionsCompleted,
          SessionRate: p.sessionRate,
          Adjustments: p.adjustments,
          TotalINR: p.totalAmount,
          Status: p.status,
        })),
      );
    }
    toast('Exported CSV successfully', 'info');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fees & Instructor Accounts"
        description="Student receipts with demo GST calculation, partial payments, and instructor payout estimates."
        badge="INR (₹) · Demo Only"
        actions={
          <>
            {can(role, 'fees', 'export') && (
              <button type="button" onClick={handleExport} className="btn-secondary text-xs">
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            )}
            {can(role, 'fees', 'create') && tab === 'payouts' && (
              <button
                type="button"
                onClick={() => {
                  const completed = sessions.filter((s) => s.instructorId === payoutInstructorId && s.status === 'Completed').length;
                  setPayoutSessions(Math.max(1, completed));
                  setPayoutModal(true);
                }}
                className="btn-primary text-xs"
              >
                <Plus className="h-3.5 w-3.5" /> New Payout Estimate
              </button>
            )}
          </>
        }
      />

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="card p-4">
          <div className="text-xs text-slate-500 font-medium">Total Billed (Payable)</div>
          <div className="text-2xl font-bold mt-1">{formatINR(totals.payable)}</div>
        </div>
        <div className="card p-4 border-l-4 border-l-teal-500">
          <div className="text-xs text-slate-500 font-medium">Collected (Demo)</div>
          <div className="text-2xl font-bold text-teal-700 dark:text-teal-400 mt-1">{formatINR(totals.paid)}</div>
        </div>
        <div className="card p-4 border-l-4 border-l-amber-500">
          <div className="text-xs text-slate-500 font-medium">Outstanding Balance</div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{formatINR(totals.due)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="card p-3.5 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 w-fit">
          <button
            type="button"
            onClick={() => {
              setTab('receipts');
              setStatusFilter('all');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'receipts' ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <IndianRupee className="h-3.5 w-3.5" /> Student Fee Receipts
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('payouts');
              setStatusFilter('all');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
              tab === 'payouts' ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" /> Instructor Payouts
          </button>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field !w-auto !py-1.5 text-xs"
        >
          <option value="all">All Status</option>
          {tab === 'receipts' ? (
            <>
              <option value="Paid">Paid</option>
              <option value="Partial">Partial</option>
              <option value="Posted">Posted</option>
              <option value="Voided">Voided</option>
            </>
          ) : (
            <>
              <option value="Draft">Draft</option>
              <option value="Approved">Approved</option>
              <option value="Paid">Paid</option>
            </>
          )}
        </select>
      </div>

      {tab === 'receipts' ? (
        <div className="card overflow-hidden">
          {filteredReceipts.length === 0 ? (
            <EmptyState title="No receipts found" description="Enrol a student to auto-generate a fee receipt." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Learner & Course</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Fee / Disc</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">GST (Demo)</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Payable</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Paid / Due</th>
                    <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredReceipts.map((r) => {
                    const stu = students.find((s) => s.id === r.studentId);
                    const crs = courses.find((c) => c.id === r.courseId);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap">
                          {r.refId}
                        </td>
                        <td className="px-4 py-3 min-w-[180px]">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{stu?.fullName ?? '—'}</div>
                          <div className="text-[11px] text-slate-500">{crs?.name ?? '—'}</div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div>{formatINR(r.subtotal)}</div>
                          {r.discount > 0 && <div className="text-[10px] text-emerald-600">−{formatINR(r.discount)}</div>}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap text-slate-500">
                          {formatINR(r.taxAmount)} ({r.taxRate}%)
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap font-bold">{formatINR(r.payable)}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="text-teal-700 dark:text-teal-400 font-semibold">{formatINR(r.paid)}</div>
                          {r.due > 0 && <div className="text-[11px] text-amber-600 font-semibold">Due {formatINR(r.due)}</div>}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <StatusBadge status={r.status} />
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {can(role, 'fees', 'create') && r.due > 0 && r.status !== 'Voided' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayModal(r);
                                  setPayAmount(r.due);
                                  setPayRef('');
                                }}
                                className="rounded-md bg-teal-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-teal-700"
                              >
                                Record Pay
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPrintReceipt(r)}
                              title="Print receipt"
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-600"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            {can(role, 'fees', 'archive') && r.paid === 0 && r.status !== 'Voided' && (
                              <button
                                type="button"
                                onClick={() => setVoidTarget(r)}
                                title="Void receipt"
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600"
                              >
                                <Ban className="h-3.5 w-3.5" />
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
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Instructor</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Period</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Sessions × Rate</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Adjustments</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Total Estimate</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPayouts.map((p) => {
                  const ins = instructors.find((i) => i.id === p.instructorId);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-brand-700 dark:text-brand-300">{p.refId}</td>
                      <td className="px-4 py-3 font-semibold">{ins?.name ?? '—'}</td>
                      <td className="px-4 py-3">{p.period}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {p.sessionsCompleted} × {formatINR(p.sessionRate)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">{formatINR(p.adjustments)}</td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-bold">{formatINR(p.totalAmount)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {can(role, 'fees', 'approve') && p.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => toast(updatePayoutStatus(p.id, 'Approved').message, 'success')}
                            className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Approve
                          </button>
                        )}
                        {can(role, 'fees', 'approve') && p.status === 'Approved' && (
                          <button
                            type="button"
                            onClick={() => toast(updatePayoutStatus(p.id, 'Paid').message, 'success')}
                            className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-2 py-1 text-[11px] font-semibold text-white"
                          >
                            Mark Paid (Demo)
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      <Modal
        open={!!payModal}
        onClose={() => setPayModal(null)}
        title={`Record Demo Payment — ${payModal?.refId ?? ''}`}
        subtitle="Simulated local payment entry only. No real bank or UPI transaction occurs."
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setPayModal(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleRecordPayment} className="btn-teal">
              Save Payment
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Remaining due: <strong>{formatINR(payModal?.due ?? 0)}</strong>
          </div>
          <div>
            <label className="label-text">Amount (INR) *</label>
            <input type="number" min={1} max={payModal?.due} className="input-field" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} />
          </div>
          <div>
            <label className="label-text">Simulated Method</label>
            <select className="input-field" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentEntry['method'])}>
              <option value="UPI (Demo)">UPI (Demo)</option>
              <option value="Bank Transfer (Demo)">Bank Transfer (Demo)</option>
              <option value="Cash (Demo)">Cash (Demo)</option>
              <option value="Card (Demo)">Card (Demo)</option>
            </select>
          </div>
          <div>
            <label className="label-text">Demo Reference</label>
            <input className="input-field" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Auto-generated if blank" />
          </div>
        </div>
      </Modal>

      {/* New Payout Modal */}
      <Modal
        open={payoutModal}
        onClose={() => setPayoutModal(false)}
        title="New Instructor Payout Estimate"
        size="sm"
        footer={
          <>
            <button type="button" onClick={() => setPayoutModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="button" onClick={handleCreatePayout} className="btn-primary">
              Create Estimate
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="label-text">Instructor</label>
            <select className="input-field" value={payoutInstructorId} onChange={(e) => setPayoutInstructorId(e.target.value)}>
              {instructors.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({formatINR(i.sessionRate)}/session)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label-text">Period</label>
            <input className="input-field" value={payoutPeriod} onChange={(e) => setPayoutPeriod(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-text">Sessions Completed</label>
              <input type="number" min={1} className="input-field" value={payoutSessions} onChange={(e) => setPayoutSessions(Number(e.target.value))} />
            </div>
            <div>
              <label className="label-text">Bonus / Adj (INR)</label>
              <input type="number" className="input-field" value={payoutAdj} onChange={(e) => setPayoutAdj(Number(e.target.value))} />
            </div>
          </div>
        </div>
      </Modal>

      {/* Printable Receipt Modal */}
      {printReceipt && (
        <Modal
          open={!!printReceipt}
          onClose={() => setPrintReceipt(null)}
          title={`Receipt Preview — ${printReceipt.refId}`}
          size="md"
          footer={
            <>
              <button type="button" onClick={() => setPrintReceipt(null)} className="btn-secondary">
                Close
              </button>
              <button type="button" onClick={() => window.print()} className="btn-primary">
                <Printer className="h-4 w-4" /> Print / PDF
              </button>
            </>
          }
        >
          {(() => {
            const stu = students.find((s) => s.id === printReceipt.studentId);
            return (
              <div className="print-area bg-white text-slate-900 p-6 rounded-xl border border-slate-200 space-y-4 text-xs">
                <div className="flex items-start justify-between border-b pb-4">
                  <div className="flex items-center gap-2.5">
                    <Logo className="h-10 w-10" />
                    <div>
                      <div className="font-extrabold text-sm text-brand-700">{settings.profile.instituteName}</div>
                      <div className="text-[11px] text-slate-500">{settings.profile.address}, {settings.profile.city}</div>
                      <div className="text-[10px] text-slate-400">{settings.profile.gstDemoLabel}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-sm">{printReceipt.refId}</div>
                    <div className="text-[11px] text-slate-500">Issued: {formatDisplayDate(printReceipt.issueDate, settings.policies.dateFormat)}</div>
                    <StatusBadge status={printReceipt.status} className="mt-1" />
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Billed To</div>
                  <div className="font-bold text-sm">{stu?.fullName ?? 'Demo Learner'}</div>
                  <div className="text-slate-500">{stu?.email} · {stu?.phone}</div>
                </div>
                <table className="w-full border-t border-b py-2">
                  <thead>
                    <tr className="text-left text-slate-500">
                      <th className="py-1.5">Item</th>
                      <th className="py-1.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printReceipt.lineItems.map((li) => (
                      <tr key={li.id}>
                        <td className="py-1.5">{li.label}</td>
                        <td className="py-1.5 text-right font-medium">{formatINR(li.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="space-y-1 text-right">
                  <div>Subtotal: {formatINR(printReceipt.subtotal)}</div>
                  <div>Discount: −{formatINR(printReceipt.discount)}</div>
                  <div>Demo Tax ({printReceipt.taxRate}%): {formatINR(printReceipt.taxAmount)}</div>
                  <div className="font-bold text-sm pt-1 border-t">Total Payable: {formatINR(printReceipt.payable)}</div>
                  <div className="text-teal-700 font-semibold">Paid: {formatINR(printReceipt.paid)}</div>
                  <div className="text-amber-700 font-semibold">Balance Due: {formatINR(printReceipt.due)}</div>
                </div>
                <div className="text-[10px] text-slate-400 text-center pt-2 border-t">
                  Simulated demonstration receipt — not valid for tax or legal compliance. Powered by Legendary One.
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      <ConfirmDialog
        open={!!voidTarget}
        onClose={() => setVoidTarget(null)}
        title="Void Unpaid Receipt?"
        description={`Void ${voidTarget?.refId}? History will be retained with status Voided.`}
        confirmLabel="Void Receipt"
        danger
        onConfirm={() => {
          if (!voidTarget) return;
          const r = voidReceipt(voidTarget.id, 'Voided by accountant');
          toast(r.message, r.ok ? 'warning' : 'error');
        }}
      />
    </div>
  );
}
