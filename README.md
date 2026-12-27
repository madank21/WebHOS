# Secure Hospital Records System

PostgreSQL-backed hospital records demo with four least-privilege application
roles, row-level security, encrypted clinical columns, hash-chained auditing,
performance benchmarks, and point-in-time recovery scripts.

## Role scope

| Login role | Intended access |
| --- | --- |
| Doctor | Assigned patients, editable medical records and prescriptions, appointments, and read-only nursing observations |
| Nurse | Patients and prescriptions in the assigned ward; can record encrypted nursing observations, but cannot read medical records |
| Receptionist | Create/edit patient demographics, assign wards, and schedule/edit/cancel appointments; no clinical records |
| Admin | Staff profiles, wards, doctor-patient access assignments, approved RLS templates, audit ledger, and operational health checks; no patient demographics or clinical data |

Database grants and forced RLS are the enforcement boundary. API route guards
are an additional defense, not a replacement for database permissions.
The dashboards do not hard-delete staff, wards, patients, clinical records, or
appointments; changes are preserved in the audit ledger. New staff profiles are
created without a database login. Provision each login separately with the
secure PowerShell tool below.

## Safe setup

> **Warning:** `database/01_database/01_init_db.sql` drops the named database.
> Never run it against a database containing data you need. The PowerShell
> wrapper refuses to replace an existing database unless `-ResetDatabase` is
> given and the exact database name is typed at its confirmation prompt.

Create a new development database (10,000 synthetic patients and 100,000
medical records):

```powershell
.\create_secondary_db.ps1 -Database hospital_records_test -SkipRolePasswordSetup
```

Create a separate full-scale benchmark database (50,000 synthetic patients
and 1,000,000 medical records):

```powershell
.\create_secondary_db.ps1 -Database hospital_records_benchmark -BenchmarkDataset
```

Both commands ask for the encryption key through a hidden PowerShell prompt
and pass it to `psql` through a temporary process environment variable. The
development example preserves the existing login passwords. PostgreSQL login
passwords are cluster-wide, not database-specific; omit
`-SkipRolePasswordSetup` only if you intend to change all five role passwords
for every database on this PostgreSQL server. Store keys and passwords in a
secret manager. The benchmark setup should be run only on a disposable
database/cluster; it consumes substantial disk, CPU, and WAL space.

The API uses an opaque HttpOnly session cookie, a separate CSRF token, a
30-minute sliding idle timeout, and a process-local limit of five failed sign-in
attempts per client address in 15 minutes. Set `SESSION_COOKIE_SECURE=true`
when serving over HTTPS. The in-memory rate limit is not shared across multiple
API workers; production deployments with multiple workers should also enforce a
shared edge or gateway limit.

For an existing, intentionally retained database, do not run the initializer or
bulk data loaders. Review the SQL migrations and apply only the least-privilege
role-scope patch, security views/RLS, and audit setup as needed:

```powershell
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
& $psql -X -v ON_ERROR_STOP=1 -U postgres -d hospital_records_db -f "database\04_security\04_role_scope_patch.sql"
```

The migration expects the core roles, tables, audit ledger, and RLS policies to
exist. Back up the database before applying schema or privilege changes.

## Backend and frontend

1. Copy `.env.example` to `backend\.env`. Replace both placeholder secrets with
   independent random values of at least 32 characters. `HOSPITAL_DATA_KEY`
   must be the same key used to encrypt the existing database columns.
2. Start the API:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn main:app --reload --port 8000
   ```

3. Start the UI in another terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

The browser UI is available at `http://localhost:5173`; the API docs are at
`http://localhost:8000/docs`. Sign in with the role-specific password entered
during setup.

## Dashboard workflow migration

The staff/ward editor, patient demographic editing, nurse observations,
clinical-record and prescription editing, and admin transaction check require
the dashboard migration. The migration is deliberately restricted to
`hospital_records_app_test`. Back up that database first:

```powershell
.\database\07_backup_recovery\02_physical_basebackup.ps1
```

Enter the PostgreSQL administrator password only at the hidden prompt. Confirm
that `D:\pg_backups\base_latest.json` was written, then apply the migration:

```powershell
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
& $psql -X -v ON_ERROR_STOP=1 -U postgres -d hospital_records_app_test `
  -f "database\09_migrations\01_dashboard_workflows.sql"
```

The migration aborts if the connected database is not `hospital_records_app_test`.
Set `PGDATABASE=hospital_records_app_test` in `backend\.env` before restarting
the API to use the upgraded test database. It does not enable WAL archiving or
run backups; the admin dashboard reports WAL state and the latest backup
manifest, and provides a temporary-table transaction/rollback check only.
Create and restore backups with the reviewed scripts, not through a web command.

When an admin adds a staff profile, its login is shown as pending. Provision a
doctor, nurse, or receptionist login separately:

```powershell
$staffId = Read-Host "Staff ID from the admin dashboard"
.\database\01_database\03_provision_staff_login.ps1 `
  -StaffId $staffId `
  -LoginName doctor_003
```

This prompts for the PostgreSQL administrator password, creates a least-
privilege PostgreSQL login for the profile's role, and stores its generated
password in a DPAPI-protected file under `D:\WebHos_test_secrets`. Passwords
are cluster-wide credentials; do not share the protected file or display
plaintext passwords in shared logs.

Admins can also add or revoke doctor-to-patient access assignments in the
dashboard. These rows are checked by the existing RLS policies; admins cannot
create or alter policy definitions or read patient demographics through this
assignment view. Nurse ward access is managed through the staff profile's ward
assignment. The patient UUID needed for an assignment is shown in the
receptionist patient directory.

Apply the test-database-only assignment grant after the dashboard workflow
migration and before using these controls:

```powershell
& $psql -X -v ON_ERROR_STOP=1 -U postgres -d hospital_records_app_test `
  -f "database\09_migrations\02_admin_care_team_assignments.sql"
```

The migration grants only doctor-assignment SELECT/INSERT/DELETE on
`care_team` to `admin_role`, adds an RLS policy restricted to doctor
assignments, and records changes through the existing audit trigger. It does
not grant policy-management privileges or access to patient records.

To enable the dashboard RLS Policy Manager, apply the allowlisted template
migration after migrations 01 and 02:

```powershell
& $psql -X -v ON_ERROR_STOP=1 -U postgres -d hospital_records_app_test `
  -f "database\09_migrations\03_admin_rls_template_manager.sql"
```

The manager can add, reapply, or disable only the fixed policy templates listed
in the dashboard. It does not accept SQL or custom predicates; database-owner
and audit-ledger policies remain DBA-managed. Disabling a template can deny
access to its role, so use the confirmation prompt and rerun the real-login
matrix after policy changes.

## Verification

To prepare direct-login test credentials, explicitly run the password setup
script against the disposable verification database:

```powershell
.\database\08_testing\06_prepare_real_login_accounts.ps1 `
  -Database hospital_records_app_test
```

This resets the five existing application login passwords cluster-wide and
creates `nurse_002` plus a synthetic second-ward staff profile if absent. It
prompts for the PostgreSQL administrator password without echoing it and saves
new role passwords encrypted with Windows DPAPI at
`D:\WebHos_test_secrets\role_passwords.clixml`, restricted to the current
Windows account. Do not copy this credential file to another account or
machine. Never run this password-reset script unless you accept its
cluster-wide impact.

Then run integrity, crypto, audit-chain, and **62 independent role-login**
assertions:

```powershell
.\database\08_testing\04_test_runner.ps1 `
  -Database hospital_records_app_test
```

The direct-login matrix uses six separate PostgreSQL login identities and
records results outside the project at
`D:\WebHos_test_evidence\real_login_access_matrix.csv`. It does not use
`SET ROLE`; the older `01_access_test_matrix.sql` remains a simulated-role
diagnostic and is not direct-login evidence.

Run the backend HTTP/auth regression suite with its test-only dependency:

```powershell
cd backend
pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

To demonstrate tamper detection without leaving changes behind:

```powershell
& $psql -X -v ON_ERROR_STOP=1 -U postgres -d hospital_records_test -f "database\05_audit\04_tamper_demo.sql"
```

The demo inserts and tampers with synthetic rows inside a transaction, verifies
that tampering is detected, then rolls the transaction back.

For a real parallel-writer check, use a separate disposable database and
configured `.pgpass` entries for `postgres` and `reception_001`:

```powershell
.\database\08_testing\02_audit_concurrency_test.ps1 `
  -Database hospital_records_audit_test `
  -ConcurrentSessions 16 `
  -WritesPerSession 4
```

The harness inserts and removes uniquely tagged synthetic appointments through
concurrent receptionist connections, checks the resulting append-only audit
events and hash chain, then writes a JSON result. It refuses database names
without a `test` or `benchmark` suffix.

## Benchmark evidence

The source report intentionally contains no unverified latency figures. Prepare
the benchmark database using `-BenchmarkDataset`, then run:

```powershell
.\database\06_performance\03_run_benchmarks.ps1 `
  -Database hospital_records_benchmark `
  -Repetitions 5
```

The script checks the required dataset scale, captures baseline and optimized
`EXPLAIN (ANALYZE, BUFFERS)` plans, computes median speedups, and writes a
timestamped report and raw plans under
`database\06_performance\results`. Its optimization phase modifies indexes, so
use a disposable benchmark database. The requirement of at least 5x speedup on
three queries is only met when the resulting measurements demonstrate it.

## Backup and PITR

The WAL configuration script is preview-only unless passed `-Apply`. Applying
it changes `postgresql.conf` and restarts the selected PostgreSQL service.
Never apply it to a shared cluster without approval. Use an isolated cluster,
verify `pg_stat_archiver` is advancing, create a physical base backup, and
follow [the PITR runbook](database/07_backup_recovery/04_pitr_runbook.md).

PITR is not demonstrated until the script has recovered the synthetic canary at
an explicitly recorded timestamp and produced `pitr-result.json` plus the
recovery log. The measured startup-and-verification duration is not a full RTO.

## Repository layout

- `database/04_security`: role grants, security-invoker views, RLS, and a
  migration for existing installations.
- `database/05_audit`: append-only audit ledger, serialized hash chain,
  verifier, and rollback-safe tamper demonstration.
- `database/06_performance`: baseline workload, index optimizations, capture
  script, and report procedure.
- `database/07_backup_recovery`: WAL configuration, physical backup, isolated
  PITR restore, and runbook.
- `database/08_testing`: role-access matrix, audit test, encryption test, and
  PowerShell test runner.
#   W e b H O S  
 