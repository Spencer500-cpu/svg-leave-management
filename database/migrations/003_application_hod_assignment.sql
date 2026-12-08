ALTER TABLE leave_applications
  ADD COLUMN IF NOT EXISTS hod_user_id uuid REFERENCES users(id);

UPDATE leave_applications a
   SET hod_user_id = (
     SELECT u.id
       FROM users u
      WHERE u.role = 'HOD'
        AND u.department_id = a.department_id
        AND u.active = true
      ORDER BY u.name, u.id
      LIMIT 1
   )
 WHERE a.employee_category = 'NON_EXECUTIVE'
   AND a.hod_user_id IS NULL;

CREATE INDEX IF NOT EXISTS applications_hod_queue_idx
  ON leave_applications(hod_user_id, status, created_at DESC);
