import React, { FormEvent, useEffect, useState } from 'react';
import api from '../services/api';
import { getErrorMessage } from '../services/errorMessage';

interface Patient {
  patient_id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: 'Female' | 'Male' | 'Other';
  phone: string | null;
  email: string | null;
  address: string | null;
  emergency_contact: string;
  ward_id: number | null;
  ward_name: string | null;
}

interface Ward {
  ward_id: number;
  ward_name: string;
}

interface Doctor {
  staff_id: string;
  first_name: string;
  last_name: string;
  department: string;
}

interface Appointment {
  appointment_id: string;
  patient_id: string;
  patient_name: string;
  doctor_id: string;
  doctor_name: string;
  appointment_date: string;
  appointment_time: string;
  status: string;
  reason: string | null;
}

const emptyPatient = {
  first_name: '',
  last_name: '',
  date_of_birth: '',
  gender: 'Female',
  phone: '',
  email: '',
  address: '',
  national_id: '',
  emergency_contact: '',
  ward_id: '',
};

export const ReceptionistDashboard: React.FC = () => {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [patientForm, setPatientForm] = useState(emptyPatient);
  const [editingPatientId, setEditingPatientId] = useState<string | null>(null);
  const [patientId, setPatientId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [appointmentTime, setAppointmentTime] = useState('');
  const [editingAppointmentId, setEditingAppointmentId] = useState<string | null>(null);
  const [patientSearch, setPatientSearch] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    const [patientResponse, appointmentResponse, doctorResponse, wardResponse] = await Promise.all([
      api.get<Patient[]>('/patients'),
      api.get<Appointment[]>('/appointments'),
      api.get<Doctor[]>('/appointments/doctors'),
      api.get<Ward[]>('/wards'),
    ]);
    setPatients(patientResponse.data);
    setAppointments(appointmentResponse.data);
    setDoctors(doctorResponse.data);
    setWards(wardResponse.data);
    setPatientId(current => current || patientResponse.data[0]?.patient_id || '');
    setDoctorId(current => current || doctorResponse.data[0]?.staff_id || '');
  };

  useEffect(() => {
    loadData().catch(requestError => setError(getErrorMessage(requestError, 'Unable to load reception data.')));
  }, []);

  const savePatient = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const { national_id, ward_id, ...demographics } = patientForm;
      const payload = {
        ...demographics,
        email: demographics.email || null,
        ward_id: ward_id ? Number(ward_id) : null,
      };
      if (editingPatientId) {
        await api.put(`/patients/${editingPatientId}`, payload);
        setNotice('Patient demographics updated.');
      } else {
        await api.post('/patients', { ...payload, national_id });
        setNotice('Patient registered successfully.');
      }
      setPatientForm(emptyPatient);
      setEditingPatientId(null);
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Patient registration failed.'));
    } finally {
      setSaving(false);
    }
  };

  const scheduleAppointment = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingAppointmentId) {
        await api.patch(`/appointments/${editingAppointmentId}`, {
          appointment_date: appointmentDate,
          appointment_time: appointmentTime,
          reason: reason || null,
        });
        setNotice('Appointment updated.');
      } else {
        await api.post('/appointments', {
          patient_id: patientId,
          doctor_id: doctorId,
          appointment_date: appointmentDate,
          appointment_time: appointmentTime,
          reason: reason || null,
        });
        setNotice('Appointment scheduled successfully.');
      }
      setReason('');
      setEditingAppointmentId(null);
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Appointment scheduling failed.'));
    } finally {
      setSaving(false);
    }
  };

  const updatePatientField = (field: keyof typeof emptyPatient, value: string) => {
    setPatientForm(current => ({ ...current, [field]: value }));
  };

  const searchPatients = async () => {
    setError(null);
    try {
      const response = await api.get<Patient[]>('/patients', {
        params: { search: patientSearch },
      });
      setPatients(response.data);
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to search patients.'));
    }
  };

  const editPatient = (patient: Patient) => {
    setEditingPatientId(patient.patient_id);
    setPatientForm({
      first_name: patient.first_name,
      last_name: patient.last_name,
      date_of_birth: patient.date_of_birth,
      gender: patient.gender,
      phone: patient.phone ?? '',
      email: patient.email ?? '',
      address: patient.address ?? '',
      national_id: '',
      emergency_contact: patient.emergency_contact,
      ward_id: patient.ward_id === null ? '' : String(patient.ward_id),
    });
  };

  const cancelAppointment = async (appointmentId: string) => {
    setError(null);
    setNotice(null);
    try {
      await api.patch(`/appointments/${appointmentId}`, { status: 'Cancelled' });
      setNotice('Appointment cancelled.');
      await loadData();
    } catch (requestError: unknown) {
      setError(getErrorMessage(requestError, 'Unable to cancel the appointment.'));
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-800">Receptionist Desk</h2>
        <p className="mt-1 text-sm text-slate-500">Register and edit patient demographics, assign wards, and manage appointments. Clinical records are not available.</p>
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={savePatient} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="border-b pb-2 font-bold text-slate-800">{editingPatientId ? 'Edit Patient Demographics' : 'Register Patient'}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <input aria-label="First name" required value={patientForm.first_name} onChange={event => updatePatientField('first_name', event.target.value)} placeholder="First name" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Last name" required value={patientForm.last_name} onChange={event => updatePatientField('last_name', event.target.value)} placeholder="Last name" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Date of birth" required type="date" value={patientForm.date_of_birth} onChange={event => updatePatientField('date_of_birth', event.target.value)} className="rounded-lg border p-2 text-sm" />
            <select aria-label="Gender" value={patientForm.gender} onChange={event => updatePatientField('gender', event.target.value)} className="rounded-lg border p-2 text-sm">
              <option>Female</option><option>Male</option><option>Other</option>
            </select>
            <input aria-label="Phone" required value={patientForm.phone} onChange={event => updatePatientField('phone', event.target.value)} placeholder="Phone" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Email" type="email" value={patientForm.email} onChange={event => updatePatientField('email', event.target.value)} placeholder="Email (optional)" className="rounded-lg border p-2 text-sm" />
            <input aria-label="Address" required value={patientForm.address} onChange={event => updatePatientField('address', event.target.value)} placeholder="Address" className="rounded-lg border p-2 text-sm sm:col-span-2" />
            {!editingPatientId && <input aria-label="National ID" required value={patientForm.national_id} onChange={event => updatePatientField('national_id', event.target.value)} placeholder="National ID (encrypted)" className="rounded-lg border p-2 text-sm" />}
            <input aria-label="Emergency contact" required value={patientForm.emergency_contact} onChange={event => updatePatientField('emergency_contact', event.target.value)} placeholder="Emergency contact" className="rounded-lg border p-2 text-sm" />
            <select aria-label="Patient ward" value={patientForm.ward_id} onChange={event => updatePatientField('ward_id', event.target.value)} className="rounded-lg border p-2 text-sm">
              <option value="">Outpatient / unassigned</option>
              {wards.map(ward => <option key={ward.ward_id} value={ward.ward_id}>{ward.ward_name}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button disabled={saving} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              {editingPatientId ? 'Save patient changes' : 'Register Patient'}
            </button>
            {editingPatientId && <button type="button" onClick={() => { setEditingPatientId(null); setPatientForm(emptyPatient); }} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700">Cancel</button>}
          </div>
        </form>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b pb-2">
            <h3 className="font-bold text-slate-800">Patient Directory ({patients.length})</h3>
            <div className="flex gap-2">
              <input aria-label="Search patients" value={patientSearch} onChange={event => setPatientSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void searchPatients(); } }} placeholder="Name or phone" className="w-36 rounded-lg border p-2 text-xs" />
              <button type="button" onClick={() => { void searchPatients(); }} className="rounded-lg border px-3 py-1 text-xs font-medium">Search</button>
            </div>
          </div>
          <p className="text-xs text-slate-500">National ID remains encrypted and cannot be viewed or changed here.</p>
          <div className="max-h-96 space-y-2 overflow-y-auto">
            {patients.map(patient => (
              <div key={patient.patient_id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{patient.first_name} {patient.last_name}</p>
                  <p className="text-xs text-slate-500">{patient.phone ?? 'No phone'} · {patient.ward_name ?? 'Outpatient'}</p>
                  <p className="break-all font-mono text-[10px] text-slate-400">Patient ID: {patient.patient_id}</p>
                </div>
                <button type="button" onClick={() => editPatient(patient)} className="rounded border px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">Edit</button>
              </div>
            ))}
          </div>
        </section>

        <div className="space-y-6">
          <form onSubmit={scheduleAppointment} className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="border-b pb-2 font-bold text-slate-800">Schedule Appointment</h3>
            <select aria-label="Patient" required disabled={editingAppointmentId !== null} value={patientId} onChange={event => setPatientId(event.target.value)} className="w-full rounded-lg border p-2 text-sm disabled:bg-slate-100">
              {patients.map(patient => <option key={patient.patient_id} value={patient.patient_id}>{patient.first_name} {patient.last_name}</option>)}
            </select>
            <select aria-label="Doctor" required disabled={editingAppointmentId !== null} value={doctorId} onChange={event => setDoctorId(event.target.value)} className="w-full rounded-lg border p-2 text-sm disabled:bg-slate-100">
              {doctors.map(doctor => <option key={doctor.staff_id} value={doctor.staff_id}>{doctor.first_name} {doctor.last_name} · {doctor.department}</option>)}
            </select>
            <div className="grid gap-3 sm:grid-cols-2">
              <input aria-label="Appointment date" required type="date" value={appointmentDate} onChange={event => setAppointmentDate(event.target.value)} className="rounded-lg border p-2 text-sm" />
              <input aria-label="Appointment time" required type="time" value={appointmentTime} onChange={event => setAppointmentTime(event.target.value)} className="rounded-lg border p-2 text-sm" />
            </div>
            <input aria-label="Appointment reason" value={reason} onChange={event => setReason(event.target.value)} placeholder="Reason (optional)" className="w-full rounded-lg border p-2 text-sm" />
            <div className="flex gap-2">
              <button disabled={saving || !patients.length || !doctors.length} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {editingAppointmentId ? 'Update appointment' : 'Schedule'}
              </button>
              {editingAppointmentId && <button type="button" onClick={() => setEditingAppointmentId(null)} className="rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700">Cancel edit</button>}
            </div>
          </form>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 border-b pb-2 font-bold text-slate-800">Appointments ({appointments.length})</h3>
            {appointments.length === 0 ? <p className="text-sm text-slate-500">No appointments found.</p> : (
              <ul className="space-y-2 text-sm">
                {appointments.map(appointment => (
                  <li key={appointment.appointment_id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                    <div>
                    <p className="font-semibold text-slate-800">{appointment.patient_name} · Dr. {appointment.doctor_name}</p>
                    <p className="text-xs text-slate-500">{appointment.appointment_date} {appointment.appointment_time} · {appointment.status}{appointment.reason ? ` · ${appointment.reason}` : ''}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button type="button" onClick={() => {
                        setEditingAppointmentId(appointment.appointment_id);
                        setPatientId(appointment.patient_id);
                        setDoctorId(appointment.doctor_id);
                        setAppointmentDate(appointment.appointment_date);
                        setAppointmentTime(appointment.appointment_time.slice(0, 5));
                        setReason(appointment.reason ?? '');
                      }} className="rounded border px-2 py-1 text-xs font-medium text-slate-700">Edit</button>
                      {appointment.status === 'Scheduled' && <button type="button" onClick={() => { void cancelAppointment(appointment.appointment_id); }} className="rounded border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700">Cancel</button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
