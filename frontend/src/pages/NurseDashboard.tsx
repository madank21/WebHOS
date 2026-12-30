import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { getErrorMessage } from '../services/errorMessage';

interface Patient {
  patient_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  ward_id: number | null;
  ward_name: string | null;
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

const emptyObservation = {
  temperature_c: '',
  heart_rate_bpm: '',
  respiratory_rate_bpm: '',
  systolic_bp_mmhg: '',
  diastolic_bp_mmhg: '',
  oxygen_saturation_pct: '',
  notes: '',
};

export const NurseDashboard: React.FC<{ wardId?: number }> = ({ wardId }) => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [observations, setObservations] = useState<NursingObservation[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [observationForm, setObservationForm] = useState(emptyObservation);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [patientResponse, prescriptionResponse, observationResponse] = await Promise.all([
        api.get<Patient[]>('/patients'),
        api.get<Prescription[]>('/prescriptions'),
        api.get<NursingObservation[]>('/nursing-observations'),
      ]);
        setPatients(patientResponse.data);
        setPrescriptions(prescriptionResponse.data);
        setObservations(observationResponse.data);
        setSelectedPatientId(current => current || patientResponse.data[0]?.patient_id || '');
        setError(null);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to load ward data.'));
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const saveObservation = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    const numberOrNull = (value: string) => value === '' ? null : Number(value);
    const payload = {
      patient_id: selectedPatientId,
      temperature_c: numberOrNull(observationForm.temperature_c),
      heart_rate_bpm: numberOrNull(observationForm.heart_rate_bpm),
      respiratory_rate_bpm: numberOrNull(observationForm.respiratory_rate_bpm),
      systolic_bp_mmhg: numberOrNull(observationForm.systolic_bp_mmhg),
      diastolic_bp_mmhg: numberOrNull(observationForm.diastolic_bp_mmhg),
      oxygen_saturation_pct: numberOrNull(observationForm.oxygen_saturation_pct),
      notes: observationForm.notes || null,
    };
    try {
      await api.post('/nursing-observations', payload);
      setObservationForm(emptyObservation);
      setNotice('Observation recorded and notes encrypted.');
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to record the observation.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-800">Nurse Ward Station</h2>
        <p className="mt-1 text-sm text-slate-500">Ward {wardId ?? 'unassigned'} · Patient and prescription access is restricted by database RLS.</p>
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 border-b pb-2 font-bold text-slate-800">Ward Patients ({patients.length})</h3>
          {patients.length === 0 ? <p className="text-sm text-slate-500">No patients are currently assigned to this ward.</p> : (
            <ul className="space-y-3">
              {patients.map(patient => (
                <li key={patient.patient_id} className="rounded-lg border border-slate-200 p-3">
                  <p className="font-semibold text-slate-800">{patient.first_name} {patient.last_name}</p>
                  <p className="text-xs text-slate-500">DOB: {patient.date_of_birth} · {patient.ward_name ?? `Ward ${patient.ward_id}`}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 border-b pb-2 font-bold text-slate-800">Record Ward Observation</h3>
          <p className="mb-3 text-xs text-slate-500">Record measurements as observed; this form does not interpret values or recommend treatment. Notes are encrypted at rest.</p>
          <form onSubmit={saveObservation} className="space-y-3">
            <select aria-label="Observation patient" required value={selectedPatientId} onChange={event => setSelectedPatientId(event.target.value)} className="w-full rounded-lg border p-2 text-sm">
              <option value="">Select a ward patient</option>
              {patients.map(patient => <option key={patient.patient_id} value={patient.patient_id}>{patient.first_name} {patient.last_name}</option>)}
            </select>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-600">Temperature °C
                <input aria-label="Temperature Celsius" type="number" step="0.1" min="20" max="50" value={observationForm.temperature_c} onChange={event => setObservationForm(current => ({ ...current, temperature_c: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm" />
              </label>
              <label className="text-xs text-slate-600">Heart rate / min
                <input aria-label="Heart rate" type="number" min="0" max="400" value={observationForm.heart_rate_bpm} onChange={event => setObservationForm(current => ({ ...current, heart_rate_bpm: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm" />
              </label>
              <label className="text-xs text-slate-600">Respiratory rate / min
                <input aria-label="Respiratory rate" type="number" min="0" max="200" value={observationForm.respiratory_rate_bpm} onChange={event => setObservationForm(current => ({ ...current, respiratory_rate_bpm: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm" />
              </label>
              <label className="text-xs text-slate-600">Systolic BP mmHg
                <input aria-label="Systolic blood pressure" type="number" min="0" max="400" value={observationForm.systolic_bp_mmhg} onChange={event => setObservationForm(current => ({ ...current, systolic_bp_mmhg: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm" />
              </label>
              <label className="text-xs text-slate-600">Diastolic BP mmHg
                <input aria-label="Diastolic blood pressure" type="number" min="0" max="300" value={observationForm.diastolic_bp_mmhg} onChange={event => setObservationForm(current => ({ ...current, diastolic_bp_mmhg: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm" />
              </label>
              <label className="text-xs text-slate-600">Oxygen saturation %
                <input aria-label="Oxygen saturation" type="number" step="0.01" min="0" max="100" value={observationForm.oxygen_saturation_pct} onChange={event => setObservationForm(current => ({ ...current, oxygen_saturation_pct: event.target.value }))} className="mt-1 w-full rounded-lg border p-2 text-sm" />
              </label>
            </div>
            <textarea aria-label="Nursing observation notes" maxLength={4000} value={observationForm.notes} onChange={event => setObservationForm(current => ({ ...current, notes: event.target.value }))} placeholder="Observation notes" rows={3} className="w-full rounded-lg border p-2 text-sm" />
            <button disabled={saving || !patients.length} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {saving ? 'Saving…' : 'Save observation'}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-4 border-b pb-2 font-bold text-slate-800">Recent Ward Observations ({observations.length})</h3>
          {observations.length === 0 ? <p className="text-sm text-slate-500">No observations recorded for this ward.</p> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {observations.map(observation => (
                <li key={observation.observation_id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="font-semibold text-slate-800">{observation.patient_name}</p>
                  <p className="text-xs text-slate-500">{new Date(observation.observed_at).toLocaleString()} · {observation.nurse_name}</p>
                  <p className="mt-2 text-xs text-slate-700">
                    {observation.temperature_c !== null && `Temp ${observation.temperature_c} °C · `}
                    {observation.heart_rate_bpm !== null && `HR ${observation.heart_rate_bpm} · `}
                    {observation.respiratory_rate_bpm !== null && `RR ${observation.respiratory_rate_bpm} · `}
                    {observation.systolic_bp_mmhg !== null && observation.diastolic_bp_mmhg !== null && `BP ${observation.systolic_bp_mmhg}/${observation.diastolic_bp_mmhg} · `}
                    {observation.oxygen_saturation_pct !== null && `SpO₂ ${observation.oxygen_saturation_pct}%`}
                  </p>
                  {observation.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">{observation.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 border-b pb-2 font-bold text-slate-800">Ward Prescriptions ({prescriptions.length})</h3>
          {prescriptions.length === 0 ? <p className="text-sm text-slate-500">No prescriptions are available for this ward.</p> : (
            <ul className="space-y-3">
              {prescriptions.map(prescription => (
                <li key={prescription.prescription_id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="font-semibold text-slate-800">{prescription.patient_name}</p>
                  <p className="text-slate-700">{prescription.medication_name} · {prescription.dosage}</p>
                  <p className="text-xs text-slate-500">{prescription.frequency} · {prescription.duration} · {prescription.prescription_date}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
