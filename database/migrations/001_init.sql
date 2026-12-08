CREATE TABLE IF NOT EXISTS departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_no text NOT NULL UNIQUE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('EMPLOYEE', 'HOD', 'HR', 'EXECUTIVE_CHAIRPERSON')),
  employee_category text NOT NULL DEFAULT 'NON_EXECUTIVE'
    CHECK (employee_category IN ('NON_EXECUTIVE', 'EXECUTIVE_MANAGEMENT')),
  department_id uuid REFERENCES departments(id),
  job_title text NOT NULL DEFAULT '',
  national_id text NOT NULL DEFAULT '',
  work_location text NOT NULL DEFAULT '',
  supervisor_name text NOT NULL DEFAULT '',
  contact_number text NOT NULL DEFAULT '',
  must_change_password boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  email_hash text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leave_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_year integer NOT NULL,
  leave_category text NOT NULL CHECK (leave_category IN ('ANNUAL','SICK','SPECIAL','MATERNITY','UNPAID','STUDY','OTHER')),
  balance_days numeric(7,2) NOT NULL DEFAULT 0 CHECK (balance_days >= 0),
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, leave_year, leave_category)
);
CREATE TABLE IF NOT EXISTS leave_balance_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  leave_year integer NOT NULL,
  leave_category text NOT NULL,
  previous_balance numeric(7,2),
  new_balance numeric(7,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_admin_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES users(id),
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leave_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  applicant_id uuid NOT NULL REFERENCES users(id),
  department_id uuid REFERENCES departments(id),
  employee_category text NOT NULL CHECK (employee_category IN ('NON_EXECUTIVE', 'EXECUTIVE_MANAGEMENT')),
  leave_category text NOT NULL CHECK (leave_category IN ('ANNUAL','SICK','SPECIAL','MATERNITY','UNPAID','STUDY','OTHER')),
  start_date date NOT NULL,
  end_date date NOT NULL,
  resumption_date date NOT NULL,
  days_requested numeric(7,2) NOT NULL CHECK (days_requested > 0),
  balance_before numeric(7,2),
  projected_balance numeric(7,2),
  reason text NOT NULL DEFAULT '',
  contact_address text NOT NULL DEFAULT '',
  contact_number text NOT NULL DEFAULT '',
  status text NOT NULL CHECK (status IN (
    'AWAITING_HOD_RECOMMENDATION', 'HOD_RECOMMENDED', 'HOD_NOT_RECOMMENDED',
    'AWAITING_HR_REVIEW', 'HR_APPROVED', 'HR_DECLINED',
    'AWAITING_EXECUTIVE_APPROVAL', 'EXECUTIVE_APPROVED', 'EXECUTIVE_DECLINED',
    'PENDING_HR_PROCESSING', 'RECORDED_IN_BELINA'
  )),
  belina_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (start_date <= end_date),
  CHECK (end_date < resumption_date)
);
CREATE INDEX IF NOT EXISTS applications_owner_idx ON leave_applications(applicant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS applications_queue_idx ON leave_applications(status, created_at);
CREATE INDEX IF NOT EXISTS applications_department_idx ON leave_applications(department_id, status);

CREATE TABLE IF NOT EXISTS application_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES leave_applications(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  decision text,
  comments text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_actions_app_idx ON application_actions(application_id, created_at);

CREATE TABLE IF NOT EXISTS leave_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES leave_applications(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES users(id),
  file_name text NOT NULL,
  content_type text NOT NULL,
  file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
  content bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient text NOT NULL,
  subject text NOT NULL,
  body text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_outbox_pending_idx ON email_outbox(created_at) WHERE sent_at IS NULL;

CREATE TABLE IF NOT EXISTS belina_sync_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES leave_applications(id),
  status text NOT NULL CHECK (status IN ('PENDING','SUCCEEDED','FAILED')),
  vendor_reference text,
  message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
