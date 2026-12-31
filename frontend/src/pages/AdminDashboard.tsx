import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { Activity, ShieldCheck, CheckCircle2, AlertTriangle, RefreshCw, Building2, Users } from 'lucide-react';
import { getErrorMessage } from '../services/errorMessage';

interface AuditLogEntry {
  audit_id: number;
  table_name: string;
  operation: string;
  changed_by: string;
  changed_at: string;
  current_hash: string;
}

interface SecurityStatus {
  row_level_security: { table_name: string; rls_enabled: boolean; rls_forced: boolean }[];
  audit_rows_recorded: number;
}

interface RecoveryStatus {
  wal_archiving: {
    enabled: boolean;
    archive_mode: string;
    archive_command: string;
    archived_count: number;
    failed_count: number;
    last_archived_wal: string | null;
  };
  recent_pitr_rehearsals: {
    test_type: string;
    target_time: string;
    restored_row_count: number;
    recovery_duration_seconds: number;
    status: string;
    tested_at: string;
  }[];
  backup_manifest: {
    available: boolean;
    completed_at: string | null;
    duration_seconds: number | null;
    postgres_version: string | null;
  };
}

interface VerificationResult {
  is_valid: boolean;
  total_verified: number;
  error_message: string;
  verification_time_ms: number;
}

interface StaffProfile {
  staff_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  department: string;
  designation: string;
  role: 'doctor' | 'nurse' | 'receptionist' | 'admin';
  ward_id: number | null;
  ward_name: string | null;
  database_username: string | null;
  created_at: string;
}

interface Ward {
  ward_id: number;
  ward_name: string;
  department: string;
  capacity: number;
}

interface DoctorAccessAssignment {
  assignment_id: string;
  patient_id: string;
  doctor_id: string;
  doctor_name: string;
  assigned_at: string;
}

interface RlsPolicyTemplate {
  policy_key: string;
  policy_name: string;
  table_name: string;
  role_names: string[];
  policy_command: string;
  description: string;
  enabled: boolean;
  last_changed_at: string | null;
  last_changed_by: string | null;
}

interface TransactionCheck {
  passed: boolean;
  write_visible_inside_transaction: boolean;
  rollback_removed_probe: boolean;
  message: string;
}

const emptyStaffForm = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  department: '',
  designation: '',
  ward_id: '',
  role: 'doctor' as Exclude<StaffProfile['role'], 'admin'>,
};

const emptyWardForm = { ward_name: '', department: '', capacity: '1' };

export const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [verifyResult, setVerifyResult] = useState<VerificationResult | null>(null);
  const [securityStatus, setSecurityStatus] = useState<SecurityStatus | null>(null);
  const [recoveryStatus, setRecoveryStatus] = useState<RecoveryStatus | null>(null);
  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [accessAssignments, setAccessAssignments] = useState<DoctorAccessAssignment[]>([]);
  const [rlsPolicyTemplates, setRlsPolicyTemplates] = useState<RlsPolicyTemplate[]>([]);
  const [staffForm, setStaffForm] = useState(emptyStaffForm);
  const [wardForm, setWardForm] = useState(emptyWardForm);
  const [assignmentPatientId, setAssignmentPatientId] = useState('');
  const [assignmentDoctorId, setAssignmentDoctorId] = useState('');
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editingWardId, setEditingWardId] = useState<number | null>(null);
  const [transactionCheck, setTransactionCheck] = useState<TransactionCheck | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [updatingRlsPolicyKey, setUpdatingRlsPolicyKey] = useState<string | null>(null);
  const [testingTransaction, setTestingTransaction] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadAdminData();
  }, []);

  const loadAccessAssignments = async (patientId = '') => {
    const response = await api.get<DoctorAccessAssignment[]>('/access-assignments', {
      params: { patient_id: patientId.trim() || undefined, limit: 100 },
    });
    setAccessAssignments(response.data);
  };

  const loadRlsPolicyTemplates = async () => {
    const response = await api.get<RlsPolicyTemplate[]>('/system/rls-policies');
    setRlsPolicyTemplates(response.data);
  };

  const loadAdminData = async () => {
    try {
      const [auditResponse, securityResponse, recoveryResponse, staffResponse, wardsResponse] = await Promise.all([
        api.get<AuditLogEntry[]>('/audit-logs?limit=25'),
        api.get<SecurityStatus>('/system/security-status'),
        api.get<RecoveryStatus>('/system/recovery-status'),
        api.get<StaffProfile[]>('/staff'),
        api.get<Ward[]>('/wards'),
      ]);
      setAuditLogs(auditResponse.data);
      setSecurityStatus(securityResponse.data);
      setRecoveryStatus(recoveryResponse.data);
      setStaff(staffResponse.data);
      setWards(wardsResponse.data);
      setError(null);
      try {
        await loadAccessAssignments();
      } catch (requestError: unknown) {
        setError(getErrorMessage(requestError, 'Unable to load doctor access assignments.'));
      }
      try {
        await loadRlsPolicyTemplates();
      } catch (requestError: unknown) {
        setError(getErrorMessage(requestError, 'Unable to load RLS policy templates.'));
      }
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to load administrator status.'));
    }
  };

  const handleVerifyAuditChain = async () => {
    setVerifying(true);
    try {
      const res = await api.post('/audit-logs/verify');
      setVerifyResult(res.data);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Audit verification failed.'));
    } finally {
      setVerifying(false);
    }
  };

  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffForm(emptyStaffForm);
  };

  const saveStaff = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const { role, ...profile } = staffForm;
    const payload = {
      ...profile,
      ward_id: profile.ward_id ? Number(profile.ward_id) : null,
    };
    try {
      if (editingStaffId) {
        await api.put(`/staff/${editingStaffId}`, payload);
        setNotice('Staff profile updated. Role and database login are managed separately.');
      } else {
        await api.post('/staff', { ...payload, role });
        setNotice('Staff profile created. Provision its PostgreSQL login separately before sign-in.');
      }
      resetStaffForm();
      await loadAdminData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to save the staff profile.'));
    } finally {
      setSaving(false);
    }
  };

  const editStaff = (profile: StaffProfile) => {
    if (profile.role === 'admin') return;
    setEditingStaffId(profile.staff_id);
    setStaffForm({
      first_name: profile.first_name,
      last_name: profile.last_name,
      email: profile.email,
      phone: profile.phone,
      department: profile.department,
      designation: profile.designation,
      ward_id: profile.ward_id === null ? '' : String(profile.ward_id),
      role: profile.role,
    });
  };

  const resetWardForm = () => {
    setEditingWardId(null);
    setWardForm(emptyWardForm);
  };

  const saveWard = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = { ...wardForm, capacity: Number(wardForm.capacity) };
    try {
      if (editingWardId !== null) {
        await api.put(`/wards/${editingWardId}`, payload);
        setNotice('Ward updated.');
      } else {
        await api.post('/wards', payload);
        setNotice('Ward created.');
      }
      resetWardForm();
      await loadAdminData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to save the ward.'));
    } finally {
      setSaving(false);
    }
  };

  const saveAccessAssignment = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/access-assignments', {
        patient_id: assignmentPatientId.trim(),
        doctor_id: assignmentDoctorId,
      });
      setNotice('Doctor access assignment added.');
      await loadAccessAssignments(assignmentPatientId);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to add the doctor access assignment.'));
    } finally {
      setSaving(false);
    }
  };

  const removeAccessAssignment = async (assignmentId: string) => {
    if (!window.confirm('Remove this doctor’s access assignment?')) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await api.delete(`/access-assignments/${assignmentId}`);
      setNotice('Doctor access assignment removed.');
      await loadAccessAssignments(assignmentPatientId);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to remove the doctor access assignment.'));
    } finally {
      setSaving(false);
    }
  };

  const updateRlsPolicy = async (policy: RlsPolicyTemplate, enabled: boolean) => {
    const action = enabled ? (policy.enabled ? 'Reapply' : 'Add') : 'Disable';
    const confirmation = enabled
      ? `${action} the approved ${policy.policy_name} policy template?`
      : `Disable ${policy.policy_name}? This can deny access for its assigned role.`;
    if (!window.confirm(confirmation)) return;

    setUpdatingRlsPolicyKey(policy.policy_key);
    setError(null);
    setNotice(null);
    try {
      await api.put(`/system/rls-policies/${encodeURIComponent(policy.policy_key)}`, { enabled });
      setNotice(`${policy.policy_name} ${enabled ? 'updated from its approved template' : 'disabled'}.`);
      await loadRlsPolicyTemplates();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to update the RLS policy template.'));
    } finally {
      setUpdatingRlsPolicyKey(null);
    }
  };

  const runTransactionCheck = async () => {
    setTestingTransaction(true);
    setError(null);
    setTransactionCheck(null);
    try {
      const response = await api.post<TransactionCheck>('/system/transaction-check');
      setTransactionCheck(response.data);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Transaction rollback verification failed.'));
    } finally {
      setTestingTransaction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Hospital Security & Database Administration</h2>
          <p className="text-sm text-slate-500">Administrator: {user?.first_name} {user?.last_name} | Role: {user?.role}</p>
        </div>
        <button
          onClick={handleVerifyAuditChain}
          disabled={verifying}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium text-sm transition shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
          <span>Verify Audit Hash Chain</span>
        </button>
      </div>

      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</div>}

      {/* Verification Result Banner */}
      {verifyResult && (
        <div className={`p-4 rounded-xl border flex items-start gap-3 ${
          verifyResult.is_valid
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          {verifyResult.is_valid ? <CheckCircle2 className="w-6 h-6 flex-shrink-0" /> : <AlertTriangle className="w-6 h-6 flex-shrink-0" />}
          <div>
            <div className="font-bold text-sm">
              {verifyResult.is_valid ? 'Cryptographic Audit Integrity Confirmed' : 'TAMPERING DETECTED!'}
            </div>
            <div className="text-xs mt-0.5">{verifyResult.error_message}</div>
            <div className="text-[11px] text-slate-500 mt-1">Verified {verifyResult.total_verified} chained records in {verifyResult.verification_time_ms} ms.</div>
          </div>
        </div>
      )}

      {/* Security Health & Disaster Recovery Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-800 mb-2">
            <ShieldCheck className="w-5 h-5 text-sky-600" />
            <span>Row-Level Security</span>
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {securityStatus ? `${securityStatus.row_level_security.filter(table => table.rls_forced).length}/${securityStatus.row_level_security.length}` : 'Loading'}
          </div>
          <p className="text-xs text-slate-500 mt-1">Tables with FORCE RLS, reported by PostgreSQL.</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-800 mb-2">
            <Activity className="w-5 h-5 text-emerald-600" />
            <span>WAL Continuous Archiving</span>
          </div>
          <div className={`text-2xl font-bold ${recoveryStatus?.wal_archiving.enabled ? 'text-emerald-600' : 'text-rose-600'}`}>
            {recoveryStatus ? (recoveryStatus.wal_archiving.enabled ? 'Enabled' : 'Disabled') : 'Loading'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Archive mode: {recoveryStatus?.wal_archiving.archive_mode ?? '—'} · WAL files archived: {recoveryStatus?.wal_archiving.archived_count ?? '—'} · PITR rehearsals: {recoveryStatus?.recent_pitr_rehearsals.length ?? '—'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-800 mb-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <span>Field Encryption</span>
          </div>
          <div className="text-2xl font-bold text-indigo-600">pgcrypto</div>
          <p className="text-xs text-slate-500 mt-1">Encryption configured for national ID, diagnosis, and notes.</p>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-800 mb-2">
            <ShieldCheck className="w-5 h-5 text-violet-600" />
            <span>Base Backup</span>
          </div>
          <div className={`text-lg font-bold ${recoveryStatus?.backup_manifest.available ? 'text-emerald-600' : 'text-amber-600'}`}>
            {recoveryStatus ? (recoveryStatus.backup_manifest.available ? 'Manifest found' : 'No backup manifest') : 'Loading'}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {recoveryStatus?.backup_manifest.available
              ? `Completed ${new Date(recoveryStatus.backup_manifest.completed_at ?? '').toLocaleString()} · PostgreSQL ${recoveryStatus.backup_manifest.postgres_version}`
              : 'Run the reviewed backup script; this dashboard does not launch OS backup commands.'}
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-2 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-slate-800">RLS Policy Manager</h3>
            <p className="mt-1 text-xs text-slate-500">
              Add, reapply, or disable approved policy templates. Editing uses fixed, reviewed predicates; custom SQL is not accepted. Owner and audit-ledger policies remain DBA-managed.
            </p>
          </div>
          <span className="whitespace-nowrap text-sm font-semibold text-slate-700">
            {rlsPolicyTemplates.filter(policy => policy.enabled).length}/{rlsPolicyTemplates.length} templates active
          </span>
        </div>
        <div className="max-h-[32rem] space-y-2 overflow-y-auto">
          {rlsPolicyTemplates.length === 0 && (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-slate-500">
              No approved policy templates are available. Apply the RLS template manager migration.
            </p>
          )}
          {rlsPolicyTemplates.map(policy => (
            <div key={policy.policy_key} className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-sm font-semibold text-slate-800">{policy.policy_name}</p>
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${policy.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                    {policy.enabled ? 'Active' : 'Not installed'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {policy.table_name} · {policy.policy_command} · {policy.role_names.join(', ')}
                </p>
                <p className="mt-1 text-xs text-slate-600">{policy.description}</p>
                {policy.last_changed_at && (
                  <p className="mt-1 text-[10px] text-slate-400">
                    Last changed by {policy.last_changed_by} · {new Date(policy.last_changed_at).toLocaleString()}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={updatingRlsPolicyKey !== null}
                  onClick={() => { void updateRlsPolicy(policy, true); }}
                  className="rounded border border-sky-200 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                >
                  {updatingRlsPolicyKey === policy.policy_key ? 'Saving…' : policy.enabled ? 'Edit / reapply template' : 'Add policy'}
                </button>
                {policy.enabled && (
                  <button
                    type="button"
                    disabled={updatingRlsPolicyKey !== null}
                    onClick={() => { void updateRlsPolicy(policy, false); }}
                    className="rounded border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                  >
                    Disable
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-slate-800">Transaction Integrity Check</h3>
            <p className="text-xs text-slate-500 mt-1">Creates a temporary probe inside a transaction, then rolls it back. No application rows are changed.</p>
          </div>
          <button
            type="button"
            onClick={() => { void runTransactionCheck(); }}
            disabled={testingTransaction}
            className="flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${testingTransaction ? 'animate-spin' : ''}`} />
            {testingTransaction ? 'Checking…' : 'Run rollback check'}
          </button>
        </div>
        {transactionCheck && (
          <div role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {transactionCheck.message} · visible inside transaction: {String(transactionCheck.write_visible_inside_transaction)} · removed on rollback: {String(transactionCheck.rollback_removed_probe)}
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between border-b pb-3">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <Users className="h-5 w-5 text-sky-600" />
              Staff Directory ({staff.length})
            </h3>
            {editingStaffId && <button type="button" onClick={resetStaffForm} className="text-xs text-sky-700 hover:underline">Cancel edit</button>}
          </div>
          <p className="mb-4 text-xs text-slate-500">Profiles only; database logins are provisioned separately. Hard deletion and role changes are disabled to preserve audit history and least privilege.</p>
          <form onSubmit={saveStaff} className="grid gap-3 sm:grid-cols-2">
            <input aria-label="Staff first name" required maxLength={50} value={staffForm.first_name} onChange={event => setStaffForm(current => ({ ...current, first_name: event.target.value }))} placeholder="First name" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Staff last name" required maxLength={50} value={staffForm.last_name} onChange={event => setStaffForm(current => ({ ...current, last_name: event.target.value }))} placeholder="Last name" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Staff email" required type="email" maxLength={100} value={staffForm.email} onChange={event => setStaffForm(current => ({ ...current, email: event.target.value }))} placeholder="Email" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Staff phone" required maxLength={20} value={staffForm.phone} onChange={event => setStaffForm(current => ({ ...current, phone: event.target.value }))} placeholder="Phone" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Department" required maxLength={50} value={staffForm.department} onChange={event => setStaffForm(current => ({ ...current, department: event.target.value }))} placeholder="Department" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Designation" required maxLength={50} value={staffForm.designation} onChange={event => setStaffForm(current => ({ ...current, designation: event.target.value }))} placeholder="Designation" className="rounded-lg border p-2 text-sm" />
            <select aria-label="Staff role" disabled={editingStaffId !== null} value={staffForm.role} onChange={event => setStaffForm(current => ({ ...current, role: event.target.value as Exclude<StaffProfile['role'], 'admin'> }))} className="rounded-lg border p-2 text-sm disabled:bg-slate-100">
              <option value="doctor">Doctor</option>
              <option value="nurse">Nurse</option>
              <option value="receptionist">Receptionist</option>
            </select>
            <select aria-label="Staff ward" required={staffForm.role === 'nurse'} value={staffForm.ward_id} onChange={event => setStaffForm(current => ({ ...current, ward_id: event.target.value }))} className="rounded-lg border p-2 text-sm">
              <option value="">No ward assignment</option>
              {wards.map(ward => <option key={ward.ward_id} value={ward.ward_id}>{ward.ward_name}</option>)}
            </select>
            <button disabled={saving} className="sm:col-span-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {editingStaffId ? 'Save staff changes' : 'Add staff profile'}
            </button>
          </form>
          <div className="mt-5 max-h-80 space-y-2 overflow-y-auto">
            {staff.map(profile => (
              <div key={profile.staff_id} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{profile.first_name} {profile.last_name} · {profile.role}</p>
                  <p className="text-xs text-slate-500">{profile.department} · {profile.ward_name ?? 'No ward'} · {profile.database_username ? `Login: ${profile.database_username}` : 'Login pending'}</p>
                  <p className="break-all font-mono text-[10px] text-slate-400">Staff ID: {profile.staff_id}</p>
                </div>
                {profile.role !== 'admin' && <button type="button" onClick={() => editStaff(profile)} className="rounded border px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Edit</button>}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between border-b pb-3">
            <h3 className="flex items-center gap-2 font-bold text-slate-800">
              <Building2 className="h-5 w-5 text-indigo-600" />
              Wards ({wards.length})
            </h3>
            {editingWardId !== null && <button type="button" onClick={resetWardForm} className="text-xs text-sky-700 hover:underline">Cancel edit</button>}
          </div>
          <p className="mb-4 text-xs text-slate-500">Create and edit ward directories. Deletion is intentionally unavailable while records may reference a ward.</p>
          <form onSubmit={saveWard} className="grid gap-3 sm:grid-cols-2">
            <input aria-label="Ward name" required maxLength={50} value={wardForm.ward_name} onChange={event => setWardForm(current => ({ ...current, ward_name: event.target.value }))} placeholder="Ward name" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Ward department" required maxLength={50} value={wardForm.department} onChange={event => setWardForm(current => ({ ...current, department: event.target.value }))} placeholder="Department" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Ward capacity" required type="number" min={1} value={wardForm.capacity} onChange={event => setWardForm(current => ({ ...current, capacity: event.target.value }))} placeholder="Capacity" className="rounded-lg border p-2 text-sm" />
            <button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {editingWardId !== null ? 'Save ward changes' : 'Add ward'}
            </button>
          </form>
          <div className="mt-5 space-y-2">
            {wards.map(ward => (
              <div key={ward.ward_id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{ward.ward_name}</p>
                  <p className="text-xs text-slate-500">{ward.department} · capacity {ward.capacity}</p>
                </div>
                <button type="button" onClick={() => {
                  setEditingWardId(ward.ward_id);
                  setWardForm({ ward_name: ward.ward_name, department: ward.department, capacity: String(ward.capacity) });
                }} className="rounded border px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Edit</button>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 border-b pb-3">
          <h3 className="font-bold text-slate-800">Doctor Patient Access Assignments</h3>
          <p className="mt-1 text-xs text-slate-500">
            These assignments are enforced by the existing PostgreSQL RLS policies. Admins can add or revoke doctor access, but cannot edit policy definitions or view patient demographics here. Nurse ward access is managed through the staff ward field above.
          </p>
        </div>
        <form onSubmit={saveAccessAssignment} className="grid gap-3 md:grid-cols-3">
          <input
            aria-label="Patient ID for access assignment"
            required
            pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
            value={assignmentPatientId}
            onChange={event => setAssignmentPatientId(event.target.value)}
            placeholder="Patient UUID"
            className="rounded-lg border p-2 text-sm"
          />
          <select
            aria-label="Doctor for access assignment"
            required
            value={assignmentDoctorId}
            onChange={event => setAssignmentDoctorId(event.target.value)}
            className="rounded-lg border p-2 text-sm"
          >
            <option value="">Select a provisioned doctor</option>
            {staff.filter(profile => profile.role === 'doctor' && profile.database_username).map(doctor => (
              <option key={doctor.staff_id} value={doctor.staff_id}>
                {doctor.first_name} {doctor.last_name} · {doctor.department}
              </option>
            ))}
          </select>
          <button disabled={saving} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            Add doctor access
          </button>
          <div className="flex flex-wrap gap-2 md:col-span-3">
            <button
              type="button"
              onClick={() => {
                void loadAccessAssignments(assignmentPatientId).catch(requestError => {
                  setError(getErrorMessage(requestError, 'Unable to search access assignments.'));
                });
              }}
              className="rounded border px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Search this patient
            </button>
            <button
              type="button"
              onClick={() => {
                void loadAccessAssignments().catch(requestError => {
                  setError(getErrorMessage(requestError, 'Unable to load recent access assignments.'));
                });
              }}
              className="rounded border px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Show latest 100
            </button>
            <span className="self-center text-xs text-slate-500">
              Patient UUIDs can be copied from the receptionist patient directory.
            </span>
          </div>
        </form>
        <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
          {accessAssignments.length === 0 && (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-slate-500">No doctor access assignments found.</p>
          )}
          {accessAssignments.map(assignment => (
            <div key={assignment.assignment_id} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-800">{assignment.doctor_name}</p>
                <p className="break-all font-mono text-xs text-slate-500">Patient ID: {assignment.patient_id}</p>
                <p className="text-[11px] text-slate-400">Assigned {new Date(assignment.assigned_at).toLocaleString()}</p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => { void removeAccessAssignment(assignment.assignment_id); }}
                className="rounded border border-rose-200 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              >
                Revoke access
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Audit Log Table */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <h3 className="font-bold text-slate-800 mb-4">Tamper-Evident SHA-256 Audit Ledger</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Table</th>
                <th className="py-2.5 px-3">Op</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Timestamp (UTC)</th>
                <th className="py-2.5 px-3">Current Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length === 0 && (
                <tr><td colSpan={6} className="p-4 text-center text-slate-500">No audit entries have been recorded.</td></tr>
              )}
              {auditLogs.map((log) => (
                <tr key={log.audit_id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-semibold text-slate-700">{log.audit_id}</td>
                  <td className="py-2 px-3">{log.table_name}</td>
                  <td className="py-2 px-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      log.operation === 'INSERT' ? 'bg-emerald-100 text-emerald-800' :
                      log.operation === 'UPDATE' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {log.operation}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-mono">{log.changed_by}</td>
                  <td className="py-2 px-3 text-slate-500">{new Date(log.changed_at).toLocaleString()}</td>
                  <td className="py-2 px-3 font-mono text-slate-400 text-[10px] truncate max-w-[150px]">{log.current_hash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
