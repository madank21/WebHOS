import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { Users, FileText, Calendar, PlusCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { getErrorMessage } from '../services/errorMessage';

interface Patient {
  patient_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  phone: string | null;
  ward_name: string | null;
}

interface MedicalRecord {
  record_id: string;
  patient_id: string;
  patient_name: string;
  diagnosis: string;
  treatment: string;
  clinical_notes: string | null;
  record_date: string;
}

interface Appointment {
  appointment_id: string;
  patient_name: string;
  appointment_date: string;
  appointment_time: string;
  status: string;
}

interface Prescription {
  prescription_id: string;
  patient_id: string;
  patient_name: string;
  medication_name: string;
  dosage: string;
  frequency: string;
  duration: string;
  prescription_date: string;
  updated_at: string;
}

interface NursingObservation {
  observation_id: string;
  patient_id: string;
  patient_name: string;
  nurse_name: string;
  observed_at: string;
  temperature_c: number | null;
  heart_rate_bpm: number | null;
  respiratory_rate_bpm: number | null;
  systolic_bp_mmhg: number | null;
  diastolic_bp_mmhg: number | null;
  oxygen_saturation_pct: number | null;
  notes: string | null;
}

export const DoctorDashboard: React.FC = () => {
  const { user } = useAuth();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [observations, setObservations] = useState<NursingObservation[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [editingPrescriptionId, setEditingPrescriptionId] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [treatment, setTreatment] = useState('');
  const [notes, setNotes] = useState('');
  const [medicationName, setMedicationName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [duration, setDuration] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadData();
  }, []);

  const loadData = async () => {
    const results = await Promise.allSettled([
      api.get<Patient[]>('/patients'),
      api.get<MedicalRecord[]>('/medical-records'),
      api.get<Appointment[]>('/appointments'),
      api.get<Prescription[]>('/prescriptions'),
      api.get<NursingObservation[]>('/nursing-observations'),
    ]);
    const failures: string[] = [];
    if (results[0].status === 'fulfilled') setPatients(results[0].value.data);
    else failures.push(getErrorMessage(results[0].reason, 'Unable to load assigned patients.'));
    if (results[1].status === 'fulfilled') setRecords(results[1].value.data);
    else failures.push(getErrorMessage(results[1].reason, 'Unable to load clinical records.'));
    if (results[2].status === 'fulfilled') setAppointments(results[2].value.data);
    else failures.push(getErrorMessage(results[2].reason, 'Unable to load appointments.'));
    if (results[3].status === 'fulfilled') setPrescriptions(results[3].value.data);
    else failures.push(getErrorMessage(results[3].reason, 'Unable to load prescriptions.'));
    if (results[4].status === 'fulfilled') setObservations(results[4].value.data);
    else failures.push(getErrorMessage(results[4].reason, 'Unable to load nursing observations.'));
    setError(failures.length ? failures.join(' ') : null);
  };

  const saveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatient) return;
    setSaving(true);
    setError(null);
    setStatusMsg('');
    try {
      if (editingRecordId) {
        await api.put(`/medical-records/${editingRecordId}`, { diagnosis, treatment, notes: notes || null });
        setStatusMsg('Medical record updated and encrypted successfully.');
      } else {
        await api.post('/medical-records', {
          patient_id: selectedPatient.patient_id,
          diagnosis,
          treatment,
          notes,
        });
        setStatusMsg('Medical record created and encrypted successfully.');
      }
      setEditingRecordId(null);
      setDiagnosis('');
      setTreatment('');
      setNotes('');
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to create the clinical record.'));
    } finally {
      setSaving(false);
    }
  };

  const editRecord = (record: MedicalRecord) => {
    setEditingRecordId(record.record_id);
    setSelectedPatient(patients.find(patient => patient.patient_id === record.patient_id) ?? null);
    setDiagnosis(record.diagnosis);
    setTreatment(record.treatment);
    setNotes(record.clinical_notes ?? '');
  };

  const savePrescription = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPatient) return;
    setSaving(true);
    setError(null);
    setStatusMsg('');
    const payload = {
      medication_name: medicationName,
      dosage,
      frequency,
      duration,
    };
    try {
      if (editingPrescriptionId) {
        await api.put(`/prescriptions/${editingPrescriptionId}`, payload);
        setStatusMsg('Prescription updated.');
      } else {
        await api.post('/prescriptions', { ...payload, patient_id: selectedPatient.patient_id });
        setStatusMsg('Prescription created.');
      }
      setEditingPrescriptionId(null);
      setMedicationName('');
      setDosage('');
      setFrequency('');
      setDuration('');
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to save the prescription.'));
    } finally {
      setSaving(false);
    }
  };

  const editPrescription = (prescription: Prescription) => {
    setEditingPrescriptionId(prescription.prescription_id);
    setSelectedPatient(patients.find(patient => patient.patient_id === prescription.patient_id) ?? null);
    setMedicationName(prescription.medication_name);
    setDosage(prescription.dosage);
    setFrequency(prescription.frequency);
    setDuration(prescription.duration);
  };

  const completeAppointment = async (appointmentId: string) => {
    setError(null);
    try {
      await api.patch(`/appointments/${appointmentId}/status`, { status: 'Completed' });
      setStatusMsg('Appointment marked completed.');
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to update appointment status.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Physician Clinical Portal</h2>
          <p className="text-sm text-slate-500">Dr. {user?.first_name} {user?.last_name} | Role: {user?.role}</p>
        </div>
        <div className="flex items-center gap-2 text-xs bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-200 font-medium">
          <CheckCircle2 className="w-4 h-4" />
          <span>RLS Active: Assigned Patients Only</span>
        </div>
      </div>

      {statusMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm rounded-lg">
          {statusMsg}
        </div>
      )}
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Assigned Patients */}
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center gap-2 font-bold text-slate-800 mb-4 pb-2 border-b">
            <Users className="w-5 h-5 text-sky-600" />
            <span>Assigned Care Team Patients ({patients.length})</span>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-sky-600" />
              <span>My Appointments ({appointments.length})</span>
            </h3>
            {appointments.length === 0 ? <p className="text-sm text-slate-500">No appointments are scheduled.</p> : (
              <ul className="space-y-2 text-sm">
                {appointments.map(appointment => (
                  <li key={appointment.appointment_id} className="rounded-lg border border-slate-200 p-3">
                    <span className="font-semibold text-slate-800">{appointment.patient_name}</span>
                    <span className="ml-2 text-slate-500">{appointment.appointment_date} {appointment.appointment_time} · {appointment.status}</span>
                    {appointment.status === 'Scheduled' && (
                      <button type="button" onClick={() => { void completeAppointment(appointment.appointment_id); }} className="ml-2 rounded border px-2 py-1 text-[11px] font-medium text-sky-700">
                        Mark complete
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {patients.map(p => (
              <div
                key={p.patient_id}
                onClick={() => {
                  setSelectedPatient(p);
                  setEditingRecordId(null);
                  setEditingPrescriptionId(null);
                  setDiagnosis('');
                  setTreatment('');
                  setNotes('');
                  setMedicationName('');
                  setDosage('');
                  setFrequency('');
                  setDuration('');
                }}
                className={`p-3 rounded-lg border text-sm cursor-pointer transition ${
                  selectedPatient?.patient_id === p.patient_id
                    ? 'border-sky-500 bg-sky-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-semibold text-slate-800">{p.first_name} {p.last_name}</div>
                <div className="text-xs text-slate-500">DOB: {p.date_of_birth} | Ward: {p.ward_name || 'Outpatient'}</div>
                <div className="text-xs text-slate-400 mt-1">Contact: {p.phone}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Middle & Right Column: Add Record & Clinical History */}
        <div className="lg:col-span-2 space-y-6">
          {selectedPatient ? (
            <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-sky-600" />
                <span>{editingRecordId ? 'Edit' : 'Add'} Clinical Note for {selectedPatient.first_name} {selectedPatient.last_name}</span>
              </h3>
              <form onSubmit={saveRecord} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Diagnosis (Encrypted in DB via pgcrypto AES-256)</label>
                  <input
                    type="text"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="e.g. Acute Coronary Syndrome"
                    className="w-full border rounded-lg p-2 text-sm focus:border-sky-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Treatment Plan</label>
                  <input
                    type="text"
                    value={treatment}
                    onChange={(e) => setTreatment(e.target.value)}
                    placeholder="e.g. Aspirin 75mg daily, Telemetry monitoring"
                    className="w-full border rounded-lg p-2 text-sm focus:border-sky-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Clinical Progress Notes (Encrypted)</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Confidential observations and progress notes..."
                    rows={3}
                    className="w-full border rounded-lg p-2 text-sm focus:border-sky-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-sky-600 hover:bg-sky-700 text-white font-semibold px-4 py-2 rounded-lg text-sm transition disabled:opacity-50"
                >
                  {saving ? 'Saving…' : editingRecordId ? 'Save Clinical Note' : 'Save Encrypted Encounter Note'}
                </button>
                {editingRecordId && <button type="button" onClick={() => { setEditingRecordId(null); setDiagnosis(''); setTreatment(''); setNotes(''); }} className="ml-2 rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700">Cancel edit</button>}
              </form>

              <div className="mt-6 border-t pt-5">
                <h3 className="mb-3 font-bold text-slate-800">{editingPrescriptionId ? 'Edit' : 'Create'} Prescription</h3>
                <form onSubmit={savePrescription} className="grid gap-3 sm:grid-cols-2">
                  <input aria-label="Medication name" required maxLength={100} value={medicationName} onChange={event => setMedicationName(event.target.value)} placeholder="Medication" className="rounded-lg border p-2 text-sm" />
                  <input aria-label="Dosage" required maxLength={50} value={dosage} onChange={event => setDosage(event.target.value)} placeholder="Dosage" className="rounded-lg border p-2 text-sm" />
                  <input aria-label="Frequency" required maxLength={50} value={frequency} onChange={event => setFrequency(event.target.value)} placeholder="Frequency" className="rounded-lg border p-2 text-sm" />
                  <input aria-label="Duration" required maxLength={50} value={duration} onChange={event => setDuration(event.target.value)} placeholder="Duration" className="rounded-lg border p-2 text-sm" />
                  <div className="sm:col-span-2">
                    <button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                      {saving ? 'Saving…' : editingPrescriptionId ? 'Save Prescription' : 'Create Prescription'}
                    </button>
                    {editingPrescriptionId && <button type="button" onClick={() => { setEditingPrescriptionId(null); setMedicationName(''); setDosage(''); setFrequency(''); setDuration(''); }} className="ml-2 rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700">Cancel edit</button>}
                  </div>
                </form>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-8 text-center text-slate-500 text-sm">
              Select an assigned patient from the list to author clinical notes.
            </div>
          )}

          {/* History */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center gap-2 font-bold text-slate-800 mb-4 pb-2 border-b">
              <FileText className="w-5 h-5 text-sky-600" />
              <span>Decrypted Clinical Encounter History ({records.length})</span>
            </div>
            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {records.map(r => (
                <div key={r.record_id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-sm">
                  <div className="flex justify-between items-start mb-1">
                    <span className="font-semibold text-slate-800">{r.patient_name}</span>
                    <span className="text-xs text-slate-500">{r.record_date}</span>
                  </div>
                  <button type="button" onClick={() => editRecord(r)} className="float-right rounded border px-2 py-1 text-[11px] font-medium text-sky-700">Edit</button>
                  <div className="text-xs text-sky-700 font-medium">Diagnosis: {r.diagnosis}</div>
                  <div className="text-xs text-slate-600 mt-0.5">Treatment: {r.treatment}</div>
                  {r.clinical_notes && <div className="text-xs text-slate-500 italic mt-1">Notes: {r.clinical_notes}</div>}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="mb-4 flex items-center gap-2 border-b pb-2 font-bold text-slate-800">
              <FileText className="w-5 h-5 text-indigo-600" />
              <span>Prescriptions ({prescriptions.length})</span>
            </div>
            <div className="space-y-2">
              {prescriptions.map(prescription => (
                <div key={prescription.prescription_id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">{prescription.patient_name} · {prescription.medication_name}</p>
                    <p className="text-xs text-slate-500">{prescription.dosage} · {prescription.frequency} · {prescription.duration}</p>
                  </div>
                  <button type="button" onClick={() => editPrescription(prescription)} className="rounded border px-2 py-1 text-xs font-medium text-sky-700">Edit</button>
                </div>
              ))}
              {prescriptions.length === 0 && <p className="text-sm text-slate-500">No prescriptions are available for assigned patients.</p>}
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
            <div className="mb-4 flex items-center gap-2 border-b pb-2 font-bold text-slate-800">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <span>Nursing Observations ({observations.length})</span>
            </div>
            <div className="space-y-2">
              {observations.map(observation => (
                <div key={observation.observation_id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="font-semibold text-slate-800">{observation.patient_name}</p>
                  <p className="text-xs text-slate-500">{new Date(observation.observed_at).toLocaleString()} · {observation.nurse_name}</p>
                  <p className="mt-1 text-xs text-slate-700">
                    {observation.temperature_c !== null && `Temp ${observation.temperature_c} °C · `}
                    {observation.heart_rate_bpm !== null && `HR ${observation.heart_rate_bpm} · `}
                    {observation.respiratory_rate_bpm !== null && `RR ${observation.respiratory_rate_bpm} · `}
                    {observation.systolic_bp_mmhg !== null && observation.diastolic_bp_mmhg !== null && `BP ${observation.systolic_bp_mmhg}/${observation.diastolic_bp_mmhg} · `}
                    {observation.oxygen_saturation_pct !== null && `SpO₂ ${observation.oxygen_saturation_pct}%`}
                  </p>
                  {observation.notes && <p className="mt-1 text-xs text-slate-600">{observation.notes}</p>}
                </div>
              ))}
              {observations.length === 0 && <p className="text-sm text-slate-500">No observations are available for your assigned patients.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
