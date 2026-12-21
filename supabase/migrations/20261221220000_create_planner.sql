CREATE OR REPLACE FUNCTION public.planner_can_manage()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(auth.uid(), 'developer'::public.app_role)
    OR public.has_role(auth.uid(), 'secretary'::public.app_role)
$$;

CREATE OR REPLACE FUNCTION public.planner_notify_event_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  event_action text := CASE WHEN TG_OP = 'INSERT' THEN 'event_scheduled' ELSE 'event_updated' END;
BEGIN
  INSERT INTO public.planner_notifications (user_id, event_id, notification_type, message, dedupe_key)
  SELECT p.user_id, NEW.id, event_action,
    CASE WHEN TG_OP = 'INSERT' THEN 'Planner event scheduled: ' || NEW.title ELSE 'Planner event changed: ' || NEW.title END,
    'event:' || NEW.id::text || ':' || event_action || ':' || NEW.updated_at::text || ':' || p.user_id::text
  FROM public.profiles p
  WHERE p.approval_status = 'approved'
    AND p.user_id <> NEW.created_by
    AND (cardinality(NEW.participant_ids) = 0 OR p.user_id = ANY(NEW.participant_ids))
  ON CONFLICT (dedupe_key) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_protect_notification_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS DISTINCT FROM OLD.user_id
    OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.task_id IS DISTINCT FROM OLD.task_id
    OR NEW.event_id IS DISTINCT FROM OLD.event_id
    OR NEW.notification_type IS DISTINCT FROM OLD.notification_type
    OR NEW.message IS DISTINCT FROM OLD.message
    OR NEW.dedupe_key IS DISTINCT FROM OLD.dedupe_key
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Only the notification read state can be updated';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_can_oversee()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.planner_can_manage()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
$$;

CREATE TABLE IF NOT EXISTS public.planner_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.planner_categories (name) VALUES
  ('Administration'), ('Operations'), ('Management'), ('Finance'),
  ('Marketing'), ('Media and Communications'), ('Technology and Development'),
  ('Customer Relations'), ('General Company Duties'), ('Other')
ON CONFLICT (name) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.planner_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.planner_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General Company Duties',
  department text NOT NULL DEFAULT 'General',
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  starts_at date,
  deadline date,
  start_time time,
  end_time time,
  instructions text NOT NULL DEFAULT '',
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recurrence text,
  attachment_paths text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'assigned' CHECK (
    status IN ('created', 'assigned', 'pending', 'in_progress', 'submitted', 'completed', 'returned')
  ),
  archived_at timestamptz,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deadline IS NULL OR starts_at IS NULL OR deadline >= starts_at),
  CHECK (end_time IS NULL OR start_time IS NULL OR end_time >= start_time)
);

CREATE TABLE IF NOT EXISTS public.planner_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.planner_tasks(id) ON DELETE CASCADE,
  assignee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  responsibility text NOT NULL DEFAULT '',
  primary_accountable boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'in_progress', 'submitted', 'completed', 'returned')
  ),
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  submitted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_id, assignee_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS planner_one_accountable_per_task
  ON public.planner_assignments (task_id) WHERE primary_accountable;
CREATE INDEX IF NOT EXISTS planner_assignments_assignee_status
  ON public.planner_assignments (assignee_id, status);
CREATE INDEX IF NOT EXISTS planner_tasks_deadline_status
  ON public.planner_tasks (deadline, status);

CREATE TABLE IF NOT EXISTS public.planner_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.planner_tasks(id) ON DELETE CASCADE,
  assignment_id uuid REFERENCES public.planner_assignments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  body text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_comments_task_created
  ON public.planner_comments (task_id, created_at);

CREATE TABLE IF NOT EXISTS public.planner_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.planner_assignments(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  notes text NOT NULL DEFAULT '',
  evidence_paths text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_submissions_assignment_created
  ON public.planner_submissions (assignment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.planner_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid NOT NULL REFERENCES public.planner_submissions(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES public.planner_assignments(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  decision text NOT NULL CHECK (decision IN ('approved', 'returned')),
  feedback text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_verifications_assignment_created
  ON public.planner_verifications (assignment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.planner_extension_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.planner_assignments(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  requested_deadline date NOT NULL,
  reason text NOT NULL CHECK (length(trim(reason)) > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  feedback text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX IF NOT EXISTS planner_extension_requests_assignment
  ON public.planner_extension_requests (assignment_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.planner_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  description text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT 'company' CHECK (event_type IN ('meeting', 'company', 'duty')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz,
  department text NOT NULL DEFAULT 'General',
  participant_ids uuid[] NOT NULL DEFAULT '{}',
  recurrence text,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS planner_events_starts_at ON public.planner_events (starts_at);

CREATE TABLE IF NOT EXISTS public.planner_responsibilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  position text NOT NULL DEFAULT '',
  department text NOT NULL DEFAULT 'General',
  responsibilities text NOT NULL DEFAULT '',
  reporting_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (member_id)
);

CREATE TABLE IF NOT EXISTS public.planner_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.planner_tasks(id) ON DELETE CASCADE,
  event_id uuid REFERENCES public.planner_events(id) ON DELETE CASCADE,
  notification_type text NOT NULL,
  message text NOT NULL,
  dedupe_key text UNIQUE,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_notifications_user_unread
  ON public.planner_notifications (user_id, created_at DESC) WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS public.planner_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid REFERENCES public.planner_tasks(id) ON DELETE CASCADE,
  assignment_id uuid REFERENCES public.planner_assignments(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS planner_activity_task_created
  ON public.planner_activity_logs (task_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.planner_can_read_task(target_task_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.planner_can_oversee()
    OR EXISTS (
      SELECT 1 FROM public.planner_assignments a
      WHERE a.task_id = target_task_id AND a.assignee_id = auth.uid()
    )
$$;

CREATE OR REPLACE FUNCTION public.planner_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_protect_member_assignment_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.planner_tasks WHERE id = OLD.task_id AND archived_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Archived assignments cannot be updated';
  END IF;
  IF public.planner_can_manage() THEN
    RETURN NEW;
  END IF;
  IF OLD.status IN ('submitted', 'completed') THEN
    RAISE EXCEPTION 'Submitted work must be reviewed before it can be changed';
  END IF;
  IF auth.uid() IS DISTINCT FROM OLD.assignee_id
    OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.task_id IS DISTINCT FROM OLD.task_id
    OR NEW.assignee_id IS DISTINCT FROM OLD.assignee_id
    OR NEW.responsibility IS DISTINCT FROM OLD.responsibility
    OR NEW.primary_accountable IS DISTINCT FROM OLD.primary_accountable
    OR NEW.completed_at IS DISTINCT FROM OLD.completed_at
    OR (
      NEW.submitted_at IS DISTINCT FROM OLD.submitted_at
      AND NOT (
        NEW.status = 'submitted'
          AND OLD.status IN ('pending', 'in_progress', 'returned')
        AND NEW.submitted_at IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.planner_submissions s
          WHERE s.assignment_id = OLD.id AND s.submitted_by = auth.uid()
        )
      )
    )
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR (NEW.status NOT IN ('pending', 'in_progress', 'returned', 'submitted'))
    OR (NEW.status = 'submitted' AND NOT EXISTS (
      SELECT 1 FROM public.planner_submissions s
      WHERE s.assignment_id = OLD.id AND s.submitted_by = auth.uid()
    ))
    OR (NEW.progress > 99 AND NEW.status <> 'submitted')
  THEN
    RAISE EXCEPTION 'Members may only update their own progress';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
    AND NOT (
      (OLD.status = 'pending' AND NEW.status = 'in_progress')
      OR (OLD.status = 'returned' AND NEW.status = 'in_progress')
      OR (OLD.status = 'in_progress' AND NEW.status = 'pending')
      OR (OLD.status IN ('pending', 'in_progress', 'returned') AND NEW.status = 'submitted')
    )
  THEN
    RAISE EXCEPTION 'Invalid member task status transition';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_log_assignment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  task_title text;
  notify_user uuid;
BEGIN
  SELECT title INTO task_title FROM public.planner_tasks WHERE id = NEW.task_id;
  INSERT INTO public.planner_activity_logs (task_id, assignment_id, actor_id, action, details)
  VALUES (
    NEW.task_id, NEW.id, auth.uid(),
    CASE WHEN TG_OP = 'INSERT' THEN 'assigned' ELSE 'progress_updated' END,
    jsonb_build_object('status', NEW.status, 'progress', NEW.progress)
  );
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
    VALUES (NEW.assignee_id, NEW.task_id, 'assignment', 'You have been assigned: ' || task_title);
  ELSIF NEW.status IS DISTINCT FROM OLD.status OR NEW.progress IS DISTINCT FROM OLD.progress THEN
    SELECT t.created_by INTO notify_user FROM public.planner_tasks t WHERE t.id = NEW.task_id;
    IF notify_user IS DISTINCT FROM NEW.assignee_id THEN
      INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
      VALUES (notify_user, NEW.task_id, 'task_update', 'Assignment progress changed: ' || task_title);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_sync_task_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_task_id uuid;
  next_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_task_id := OLD.task_id;
  ELSE
    target_task_id := NEW.task_id;
  END IF;
  SELECT CASE
    WHEN bool_and(status = 'completed') THEN 'completed'
    WHEN bool_or(status = 'submitted') THEN 'submitted'
    WHEN bool_or(status = 'returned') THEN 'returned'
    WHEN bool_or(status = 'in_progress') THEN 'in_progress'
    ELSE 'assigned'
  END INTO next_status
  FROM public.planner_assignments WHERE task_id = target_task_id;
  UPDATE public.planner_tasks SET status = COALESCE(next_status, 'assigned'), updated_at = now()
  WHERE id = target_task_id;
  RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_submit_work(
  target_assignment_id uuid,
  submission_notes text DEFAULT '',
  evidence_paths text[] DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_assignment public.planner_assignments%ROWTYPE;
  created_submission_id uuid;
  task_title text;
BEGIN
  SELECT * INTO found_assignment
  FROM public.planner_assignments
  WHERE id = target_assignment_id AND assignee_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.planner_tasks WHERE id = found_assignment.task_id AND archived_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Archived assignments cannot be submitted';
  END IF;
  IF found_assignment.status NOT IN ('in_progress', 'returned', 'pending') THEN
    RAISE EXCEPTION 'This assignment cannot be submitted in its current state';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(COALESCE(evidence_paths, '{}')) AS paths(path)
    WHERE path NOT LIKE found_assignment.task_id::text || '/' || auth.uid()::text || '/%'
  ) THEN
    RAISE EXCEPTION 'Evidence files must belong to this task and user';
  END IF;

  INSERT INTO public.planner_submissions (assignment_id, submitted_by, notes, evidence_paths)
  VALUES (target_assignment_id, auth.uid(), COALESCE(submission_notes, ''), COALESCE(evidence_paths, '{}'))
  RETURNING id INTO created_submission_id;
  UPDATE public.planner_assignments
  SET status = 'submitted', submitted_at = now(), progress = 100, completed_at = NULL
  WHERE id = target_assignment_id;
  SELECT title INTO task_title FROM public.planner_tasks WHERE id = found_assignment.task_id;
  INSERT INTO public.planner_activity_logs (task_id, assignment_id, actor_id, action, details)
  VALUES (found_assignment.task_id, target_assignment_id, auth.uid(), 'submitted', jsonb_build_object('submission_id', created_submission_id));
  INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
  SELECT COALESCE(t.reviewer_id, t.created_by), t.id, 'verification', 'Work submitted for review: ' || t.title
  FROM public.planner_tasks t WHERE t.id = found_assignment.task_id;
  RETURN created_submission_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_create_task(task_payload jsonb, assignment_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  created_task_id uuid;
  assignment_item jsonb;
  assignee uuid;
  accountable_count integer := 0;
  assignment_count integer := 0;
BEGIN
  IF NOT public.planner_can_manage() THEN RAISE EXCEPTION 'Only Planner managers can create assignments'; END IF;
  IF jsonb_typeof(assignment_payload) <> 'array' OR jsonb_array_length(assignment_payload) = 0 THEN
    RAISE EXCEPTION 'Assign this task to at least one member';
  END IF;
  IF (SELECT count(DISTINCT value->>'assignee_id') FROM jsonb_array_elements(assignment_payload) AS items(value))
    <> jsonb_array_length(assignment_payload) THEN
    RAISE EXCEPTION 'A member can only be assigned once per task';
  END IF;
  IF NULLIF(task_payload->>'reviewer_id', '') IS NULL THEN
    RAISE EXCEPTION 'Choose a reviewer for this assignment';
  END IF;
  IF NOT (
    public.has_role((task_payload->>'reviewer_id')::uuid, 'developer'::public.app_role)
    OR public.has_role((task_payload->>'reviewer_id')::uuid, 'secretary'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'The reviewer must be a Secretary or Developer';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = (task_payload->>'reviewer_id')::uuid AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'The reviewer must have an approved account';
  END IF;

  created_task_id := COALESCE(NULLIF(task_payload->>'id', '')::uuid, gen_random_uuid());
  INSERT INTO public.planner_tasks (
    id, title, description, category, department, priority, starts_at, deadline,
    start_time, end_time,     instructions, reviewer_id, recurrence, attachment_paths, created_by
  ) VALUES (
    created_task_id,
    trim(task_payload->>'title'),
    COALESCE(task_payload->>'description', ''),
    COALESCE(task_payload->>'category', 'General Company Duties'),
    COALESCE(task_payload->>'department', 'General'),
    COALESCE(task_payload->>'priority', 'normal'),
    NULLIF(task_payload->>'starts_at', '')::date,
    NULLIF(task_payload->>'deadline', '')::date,
    NULLIF(task_payload->>'start_time', '')::time,
    NULLIF(task_payload->>'end_time', '')::time,
    COALESCE(task_payload->>'instructions', ''),
    NULLIF(task_payload->>'reviewer_id', '')::uuid,
    NULLIF(task_payload->>'recurrence', ''),
    COALESCE(ARRAY(SELECT jsonb_array_elements_text(COALESCE(task_payload->'attachment_paths', '[]'::jsonb))), '{}'),
    auth.uid()
  );

  FOR assignment_item IN
    SELECT value FROM jsonb_array_elements(assignment_payload) AS items(value)
  LOOP
    assignee := (assignment_item->>'assignee_id')::uuid;
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE user_id = assignee AND approval_status = 'approved'
    ) THEN
      RAISE EXCEPTION 'Every assignee must have an approved account';
    END IF;
    IF COALESCE((assignment_item->>'primary_accountable')::boolean, false) THEN
      accountable_count := accountable_count + 1;
    END IF;
    assignment_count := assignment_count + 1;
    INSERT INTO public.planner_assignments (
      task_id, assignee_id, responsibility, primary_accountable
    ) VALUES (
      created_task_id, assignee, COALESCE(assignment_item->>'responsibility', ''),
      COALESCE((assignment_item->>'primary_accountable')::boolean, false)
    );
  END LOOP;

  IF accountable_count <> 1 THEN
    RAISE EXCEPTION 'Choose exactly one primary accountable member';
  END IF;
  INSERT INTO public.planner_activity_logs (task_id, actor_id, action, details)
  VALUES (created_task_id, auth.uid(), 'created', jsonb_build_object('assignments', assignment_count));
  RETURN created_task_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_update_task(target_task_id uuid, task_payload jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target_reviewer uuid;
BEGIN
  IF NOT public.planner_can_manage() THEN RAISE EXCEPTION 'Only Planner managers can edit assignments'; END IF;
  target_reviewer := NULLIF(task_payload->>'reviewer_id', '')::uuid;
  IF target_reviewer IS NULL OR NOT (
    public.has_role(target_reviewer, 'developer'::public.app_role)
    OR public.has_role(target_reviewer, 'secretary'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Choose a Secretary or Developer as reviewer';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = target_reviewer AND approval_status = 'approved'
  ) THEN
    RAISE EXCEPTION 'The reviewer must have an approved account';
  END IF;
  UPDATE public.planner_tasks
  SET title = trim(task_payload->>'title'),
      description = COALESCE(task_payload->>'description', ''),
      category = COALESCE(task_payload->>'category', 'General Company Duties'),
      department = COALESCE(task_payload->>'department', 'General'),
      priority = COALESCE(task_payload->>'priority', 'normal'),
      starts_at = NULLIF(task_payload->>'starts_at', '')::date,
      deadline = NULLIF(task_payload->>'deadline', '')::date,
      start_time = NULLIF(task_payload->>'start_time', '')::time,
      end_time = NULLIF(task_payload->>'end_time', '')::time,
      instructions = COALESCE(task_payload->>'instructions', ''),
      reviewer_id = target_reviewer,
      recurrence = NULLIF(task_payload->>'recurrence', ''),
      attachment_paths = attachment_paths || COALESCE(
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(task_payload->'attachment_paths', '[]'::jsonb))),
        '{}'
      )
  WHERE id = target_task_id AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
  INSERT INTO public.planner_activity_logs (task_id, actor_id, action, details)
  VALUES (target_task_id, auth.uid(), 'updated', jsonb_build_object('title', trim(task_payload->>'title')));
  INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
  SELECT a.assignee_id, target_task_id, 'task_update', 'Assignment details changed: ' || trim(task_payload->>'title')
  FROM public.planner_assignments a WHERE a.task_id = target_task_id AND a.assignee_id <> auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_archive_task(target_task_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  task_title text;
BEGIN
  IF NOT public.planner_can_manage() THEN RAISE EXCEPTION 'Only Planner managers can archive assignments'; END IF;
  UPDATE public.planner_tasks SET archived_at = now(), updated_at = now()
  WHERE id = target_task_id AND archived_at IS NULL
  RETURNING title INTO task_title;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found or already archived'; END IF;
  INSERT INTO public.planner_activity_logs (task_id, actor_id, action, details)
  VALUES (target_task_id, auth.uid(), 'archived', '{}'::jsonb);
  INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
  SELECT a.assignee_id, target_task_id, 'task_update', 'Assignment archived: ' || task_title
  FROM public.planner_assignments a WHERE a.task_id = target_task_id AND a.assignee_id <> auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_review_submission(
  target_submission_id uuid,
  review_decision text,
  review_feedback text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_submission public.planner_submissions%ROWTYPE;
  found_assignment public.planner_assignments%ROWTYPE;
  task_reviewer uuid;
BEGIN
  IF NOT public.planner_can_manage() THEN RAISE EXCEPTION 'Only authorized reviewers can verify work'; END IF;
  IF review_decision NOT IN ('approved', 'returned') THEN RAISE EXCEPTION 'Invalid review decision'; END IF;
  IF review_decision = 'returned' AND length(trim(COALESCE(review_feedback, ''))) = 0 THEN
    RAISE EXCEPTION 'Add feedback before returning work for corrections';
  END IF;
  SELECT * INTO found_submission FROM public.planner_submissions WHERE id = target_submission_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submission not found'; END IF;
  SELECT * INTO found_assignment FROM public.planner_assignments WHERE id = found_submission.assignment_id FOR UPDATE;
  SELECT reviewer_id INTO task_reviewer FROM public.planner_tasks WHERE id = found_assignment.task_id;
  IF EXISTS (
    SELECT 1 FROM public.planner_tasks
    WHERE id = found_assignment.task_id AND archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived assignments cannot be reviewed';
  END IF;
  IF found_submission.submitted_by = auth.uid() OR found_assignment.assignee_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot approve your own work';
  END IF;
  IF task_reviewer IS NOT NULL AND task_reviewer <> auth.uid() THEN
    RAISE EXCEPTION 'You are not the assigned reviewer';
  END IF;
  IF found_assignment.status <> 'submitted' THEN RAISE EXCEPTION 'Assignment is not awaiting verification'; END IF;

  INSERT INTO public.planner_verifications (submission_id, assignment_id, reviewer_id, decision, feedback)
  VALUES (target_submission_id, found_assignment.id, auth.uid(), review_decision, COALESCE(review_feedback, ''));
  UPDATE public.planner_assignments
  SET status = CASE WHEN review_decision = 'approved' THEN 'completed' ELSE 'returned' END,
      progress = CASE WHEN review_decision = 'approved' THEN 100 ELSE 0 END,
      completed_at = CASE WHEN review_decision = 'approved' THEN now() ELSE NULL END
  WHERE id = found_assignment.id;
  INSERT INTO public.planner_activity_logs (task_id, assignment_id, actor_id, action, details)
  VALUES (found_assignment.task_id, found_assignment.id, auth.uid(), review_decision, jsonb_build_object('feedback', COALESCE(review_feedback, ''), 'submission_id', target_submission_id));
  INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
  SELECT found_assignment.assignee_id, t.id, review_decision, CASE
    WHEN review_decision = 'approved' THEN 'Your work was approved: ' || t.title
    ELSE 'Your work needs corrections: ' || t.title
  END
  FROM public.planner_tasks t WHERE t.id = found_assignment.task_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_request_extension(
  target_assignment_id uuid,
  requested_deadline date,
  request_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_assignment public.planner_assignments%ROWTYPE;
  current_deadline date;
  task_title text;
  request_id uuid;
BEGIN
  SELECT * INTO found_assignment
  FROM public.planner_assignments
  WHERE id = target_assignment_id AND assignee_id = auth.uid()
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
  IF found_assignment.status IN ('completed', 'submitted') THEN
    RAISE EXCEPTION 'This assignment cannot request a deadline change';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.planner_tasks
    WHERE id = found_assignment.task_id AND archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived assignments cannot request deadline changes';
  END IF;
  IF requested_deadline IS NULL OR length(trim(COALESCE(request_reason, ''))) = 0 THEN
    RAISE EXCEPTION 'Provide a new deadline and reason';
  END IF;
  SELECT deadline INTO current_deadline FROM public.planner_tasks WHERE id = found_assignment.task_id;
  IF requested_deadline <= COALESCE(current_deadline, (now() AT TIME ZONE 'Africa/Kampala')::date) THEN
    RAISE EXCEPTION 'The requested deadline must be later than the current deadline';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.planner_extension_requests
    WHERE assignment_id = target_assignment_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'An extension request is already awaiting review';
  END IF;
  INSERT INTO public.planner_extension_requests (assignment_id, requested_by, requested_deadline, reason)
  VALUES (target_assignment_id, auth.uid(), requested_deadline, trim(request_reason))
  RETURNING id INTO request_id;
  SELECT title INTO task_title FROM public.planner_tasks WHERE id = found_assignment.task_id;
  INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
  SELECT COALESCE(t.reviewer_id, t.created_by), t.id, 'extension_request', 'Deadline extension requested: ' || t.title
  FROM public.planner_tasks t WHERE t.id = found_assignment.task_id;
  INSERT INTO public.planner_activity_logs (task_id, assignment_id, actor_id, action, details)
  VALUES (found_assignment.task_id, target_assignment_id, auth.uid(), 'extension_requested', jsonb_build_object('request_id', request_id, 'requested_deadline', requested_deadline));
  RETURN request_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_review_extension(
  target_request_id uuid,
  review_decision text,
  review_feedback text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_request public.planner_extension_requests%ROWTYPE;
  found_assignment public.planner_assignments%ROWTYPE;
BEGIN
  IF NOT public.planner_can_manage() THEN RAISE EXCEPTION 'Only Planner managers can decide extension requests'; END IF;
  IF review_decision NOT IN ('approved', 'rejected') THEN RAISE EXCEPTION 'Invalid extension decision'; END IF;
  SELECT * INTO found_request FROM public.planner_extension_requests WHERE id = target_request_id FOR UPDATE;
  IF NOT FOUND OR found_request.status <> 'pending' THEN RAISE EXCEPTION 'Extension request is not awaiting review'; END IF;
  IF review_decision = 'rejected' AND length(trim(COALESCE(review_feedback, ''))) = 0 THEN
    RAISE EXCEPTION 'Add a reason when declining an extension';
  END IF;
  SELECT * INTO found_assignment FROM public.planner_assignments WHERE id = found_request.assignment_id FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM public.planner_tasks
    WHERE id = found_assignment.task_id AND archived_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Archived assignments cannot have extension requests reviewed';
  END IF;
  IF found_request.requested_by = auth.uid() OR found_assignment.assignee_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot review your own extension request';
  END IF;
  UPDATE public.planner_extension_requests
  SET status = review_decision, reviewed_by = auth.uid(), feedback = COALESCE(review_feedback, ''), reviewed_at = now()
  WHERE id = target_request_id;
  IF review_decision = 'approved' THEN
    UPDATE public.planner_tasks
    SET deadline = found_request.requested_deadline, updated_at = now()
    WHERE id = found_assignment.task_id;
  END IF;
  INSERT INTO public.planner_notifications (user_id, task_id, notification_type, message)
  SELECT found_request.requested_by, t.id, 'extension_decision',
    CASE WHEN review_decision = 'approved' THEN 'Your deadline extension was approved: ' || t.title
    ELSE 'Your deadline extension was declined: ' || t.title END
  FROM public.planner_tasks t WHERE t.id = found_assignment.task_id;
  INSERT INTO public.planner_activity_logs (task_id, assignment_id, actor_id, action, details)
  VALUES (found_assignment.task_id, found_assignment.id, auth.uid(), 'extension_' || review_decision, jsonb_build_object('request_id', target_request_id, 'feedback', COALESCE(review_feedback, '')));
END;
$$;

CREATE OR REPLACE FUNCTION public.planner_refresh_deadline_notifications()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted_count integer;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  INSERT INTO public.planner_notifications (
    user_id, task_id, notification_type, message, dedupe_key
  )
  SELECT
    a.assignee_id,
    t.id,
    CASE WHEN t.deadline < (now() AT TIME ZONE 'Africa/Kampala')::date THEN 'overdue' ELSE 'deadline' END,
    CASE WHEN t.deadline < (now() AT TIME ZONE 'Africa/Kampala')::date
      THEN 'This assignment is overdue: ' || t.title
      ELSE 'Deadline approaching: ' || t.title
    END,
    'deadline:' || t.id::text || ':' || a.assignee_id::text || ':' || t.deadline::text
  FROM public.planner_assignments a
  JOIN public.planner_tasks t ON t.id = a.task_id
  WHERE a.assignee_id = auth.uid()
    AND a.status NOT IN ('completed', 'submitted')
    AND t.archived_at IS NULL
    AND t.deadline IS NOT NULL
    AND (
      t.deadline < (now() AT TIME ZONE 'Africa/Kampala')::date
      OR t.deadline <= (now() AT TIME ZONE 'Africa/Kampala')::date + 3
    )
  ON CONFLICT (dedupe_key) DO NOTHING;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.planner_submit_work(uuid, text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_review_submission(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_create_task(jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_update_task(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_archive_task(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_request_extension(uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_review_extension(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.planner_refresh_deadline_notifications() TO authenticated;
REVOKE ALL ON FUNCTION public.planner_submit_work(uuid, text, text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_review_submission(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_create_task(jsonb, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_update_task(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_archive_task(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_request_extension(uuid, date, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_review_extension(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.planner_refresh_deadline_notifications() FROM PUBLIC;

DROP TRIGGER IF EXISTS planner_tasks_touch_updated_at ON public.planner_tasks;
CREATE TRIGGER planner_tasks_touch_updated_at BEFORE UPDATE ON public.planner_tasks
FOR EACH ROW EXECUTE FUNCTION public.planner_touch_updated_at();
DROP TRIGGER IF EXISTS planner_assignments_protect_update ON public.planner_assignments;
CREATE TRIGGER planner_assignments_protect_update BEFORE UPDATE ON public.planner_assignments
FOR EACH ROW EXECUTE FUNCTION public.planner_protect_member_assignment_update();
DROP TRIGGER IF EXISTS planner_assignments_log ON public.planner_assignments;
CREATE TRIGGER planner_assignments_log AFTER INSERT OR UPDATE ON public.planner_assignments
FOR EACH ROW EXECUTE FUNCTION public.planner_log_assignment_change();
DROP TRIGGER IF EXISTS planner_assignments_sync_task ON public.planner_assignments;
CREATE TRIGGER planner_assignments_sync_task AFTER INSERT OR UPDATE OR DELETE ON public.planner_assignments
FOR EACH ROW EXECUTE FUNCTION public.planner_sync_task_status();
DROP TRIGGER IF EXISTS planner_events_touch_updated_at ON public.planner_events;
CREATE TRIGGER planner_events_touch_updated_at BEFORE UPDATE ON public.planner_events
FOR EACH ROW EXECUTE FUNCTION public.planner_touch_updated_at();
DROP TRIGGER IF EXISTS planner_events_notify_insert ON public.planner_events;
CREATE TRIGGER planner_events_notify_insert AFTER INSERT ON public.planner_events
FOR EACH ROW EXECUTE FUNCTION public.planner_notify_event_change();
DROP TRIGGER IF EXISTS planner_events_notify_update ON public.planner_events;
CREATE TRIGGER planner_events_notify_update AFTER UPDATE ON public.planner_events
FOR EACH ROW EXECUTE FUNCTION public.planner_notify_event_change();
DROP TRIGGER IF EXISTS planner_responsibilities_touch_updated_at ON public.planner_responsibilities;
CREATE TRIGGER planner_responsibilities_touch_updated_at BEFORE UPDATE ON public.planner_responsibilities
FOR EACH ROW EXECUTE FUNCTION public.planner_touch_updated_at();
DROP TRIGGER IF EXISTS planner_notifications_protect_update ON public.planner_notifications;
CREATE TRIGGER planner_notifications_protect_update BEFORE UPDATE ON public.planner_notifications
FOR EACH ROW EXECUTE FUNCTION public.planner_protect_notification_update();

ALTER TABLE public.planner_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_extension_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planner_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Planner categories are visible to signed-in users" ON public.planner_categories;
CREATE POLICY "Planner categories are visible to signed-in users" ON public.planner_categories
FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Planner managers manage categories" ON public.planner_categories;
CREATE POLICY "Planner managers manage categories" ON public.planner_categories
FOR ALL TO authenticated USING (public.planner_can_manage()) WITH CHECK (public.planner_can_manage());

DROP POLICY IF EXISTS "Planner departments are visible to signed-in users" ON public.planner_departments;
CREATE POLICY "Planner departments are visible to signed-in users" ON public.planner_departments
FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Planner managers manage departments" ON public.planner_departments;
CREATE POLICY "Planner managers manage departments" ON public.planner_departments
FOR ALL TO authenticated USING (public.planner_can_manage()) WITH CHECK (public.planner_can_manage());

DROP POLICY IF EXISTS "Planner task visibility" ON public.planner_tasks;
CREATE POLICY "Planner task visibility" ON public.planner_tasks
FOR SELECT TO authenticated USING (public.planner_can_read_task(id));
DROP POLICY IF EXISTS "Planner managers create tasks" ON public.planner_tasks;
CREATE POLICY "Planner managers create tasks" ON public.planner_tasks
FOR INSERT TO authenticated WITH CHECK (public.planner_can_manage() AND created_by = auth.uid());
DROP POLICY IF EXISTS "Planner managers update tasks" ON public.planner_tasks;
CREATE POLICY "Planner managers update tasks" ON public.planner_tasks
FOR UPDATE TO authenticated USING (public.planner_can_manage()) WITH CHECK (public.planner_can_manage());
DROP POLICY IF EXISTS "Planner managers delete tasks" ON public.planner_tasks;

DROP POLICY IF EXISTS "Planner assignment visibility" ON public.planner_assignments;
CREATE POLICY "Planner assignment visibility" ON public.planner_assignments
FOR SELECT TO authenticated USING (
  public.planner_can_oversee() OR assignee_id = auth.uid()
);
DROP POLICY IF EXISTS "Planner managers assign tasks" ON public.planner_assignments;
CREATE POLICY "Planner managers assign tasks" ON public.planner_assignments
FOR INSERT TO authenticated WITH CHECK (public.planner_can_manage());
DROP POLICY IF EXISTS "Planner members update own progress" ON public.planner_assignments;
CREATE POLICY "Planner members update own progress" ON public.planner_assignments
FOR UPDATE TO authenticated USING (public.planner_can_manage() OR assignee_id = auth.uid())
WITH CHECK (public.planner_can_manage() OR assignee_id = auth.uid());
DROP POLICY IF EXISTS "Planner managers delete assignments" ON public.planner_assignments;

DROP POLICY IF EXISTS "Planner comments visibility" ON public.planner_comments;
CREATE POLICY "Planner comments visibility" ON public.planner_comments
FOR SELECT TO authenticated USING (public.planner_can_read_task(task_id));
DROP POLICY IF EXISTS "Planner participants add comments" ON public.planner_comments;
CREATE POLICY "Planner participants add comments" ON public.planner_comments
FOR INSERT TO authenticated WITH CHECK (
  author_id = auth.uid() AND public.planner_can_read_task(task_id)
  AND (assignment_id IS NULL OR EXISTS (
    SELECT 1 FROM public.planner_assignments a
    WHERE a.id = planner_comments.assignment_id AND a.task_id = planner_comments.task_id
      AND (a.assignee_id = auth.uid() OR public.planner_can_manage())
  ))
);

DROP POLICY IF EXISTS "Planner submission visibility" ON public.planner_submissions;
CREATE POLICY "Planner submission visibility" ON public.planner_submissions
FOR SELECT TO authenticated USING (
  submitted_by = auth.uid() OR public.planner_can_oversee()
);
DROP POLICY IF EXISTS "Planner submissions through workflow only" ON public.planner_submissions;
CREATE POLICY "Planner submissions through workflow only" ON public.planner_submissions
FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Planner verification visibility" ON public.planner_verifications;
CREATE POLICY "Planner verification visibility" ON public.planner_verifications
FOR SELECT TO authenticated USING (public.planner_can_oversee());
DROP POLICY IF EXISTS "Planner verification writes through workflow only" ON public.planner_verifications;
CREATE POLICY "Planner verification writes through workflow only" ON public.planner_verifications
FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "Planner extension request visibility" ON public.planner_extension_requests;
CREATE POLICY "Planner extension request visibility" ON public.planner_extension_requests
FOR SELECT TO authenticated USING (
  requested_by = auth.uid() OR public.planner_can_oversee()
);
DROP POLICY IF EXISTS "Planner extension requests through workflow only" ON public.planner_extension_requests;
CREATE POLICY "Planner extension requests through workflow only" ON public.planner_extension_requests
FOR INSERT TO authenticated WITH CHECK (false);

DROP POLICY IF EXISTS "Planner event visibility" ON public.planner_events;
CREATE POLICY "Planner event visibility" ON public.planner_events
FOR SELECT TO authenticated USING (
  public.planner_can_oversee() OR cardinality(participant_ids) = 0 OR auth.uid() = ANY(participant_ids)
);
DROP POLICY IF EXISTS "Planner managers manage events" ON public.planner_events;
DROP POLICY IF EXISTS "Planner managers create events" ON public.planner_events;
CREATE POLICY "Planner managers create events" ON public.planner_events
FOR INSERT TO authenticated WITH CHECK (public.planner_can_manage() AND created_by = auth.uid());
DROP POLICY IF EXISTS "Planner managers update events" ON public.planner_events;
CREATE POLICY "Planner managers update events" ON public.planner_events
FOR UPDATE TO authenticated USING (public.planner_can_manage()) WITH CHECK (public.planner_can_manage());
DROP POLICY IF EXISTS "Planner managers delete events" ON public.planner_events;
CREATE POLICY "Planner managers delete events" ON public.planner_events
FOR DELETE TO authenticated USING (public.planner_can_manage());

DROP POLICY IF EXISTS "Planner responsibility visibility" ON public.planner_responsibilities;
CREATE POLICY "Planner responsibility visibility" ON public.planner_responsibilities
FOR SELECT TO authenticated USING (public.planner_can_oversee() OR member_id = auth.uid());
DROP POLICY IF EXISTS "Planner managers manage responsibilities" ON public.planner_responsibilities;
CREATE POLICY "Planner managers manage responsibilities" ON public.planner_responsibilities
FOR ALL TO authenticated USING (public.planner_can_manage())
WITH CHECK (public.planner_can_manage());

DROP POLICY IF EXISTS "Planner notification visibility" ON public.planner_notifications;
CREATE POLICY "Planner notification visibility" ON public.planner_notifications
FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.planner_can_oversee());
DROP POLICY IF EXISTS "Planner users update own notifications" ON public.planner_notifications;
CREATE POLICY "Planner users update own notifications" ON public.planner_notifications
FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Planner activity visibility" ON public.planner_activity_logs;
CREATE POLICY "Planner activity visibility" ON public.planner_activity_logs
FOR SELECT TO authenticated USING (
  task_id IS NOT NULL AND public.planner_can_read_task(task_id)
);

DROP POLICY IF EXISTS "Planner oversight can view profiles" ON public.profiles;
CREATE POLICY "Planner oversight can view profiles" ON public.profiles
FOR SELECT TO authenticated USING (public.planner_can_oversee());

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('planner-files', 'planner-files', false, 26214400)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 26214400;

DROP POLICY IF EXISTS "Planner participants read task files" ON storage.objects;
CREATE POLICY "Planner participants read task files" ON storage.objects
FOR SELECT TO authenticated USING (
  bucket_id = 'planner-files'
  AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND (
    public.planner_can_manage()
    OR public.has_role(auth.uid(), 'admin'::public.app_role)
    OR EXISTS (
      SELECT 1 FROM public.planner_assignments a
      WHERE a.task_id = CASE
        WHEN split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN split_part(name, '/', 1)::uuid
        ELSE NULL
      END
        AND a.assignee_id = auth.uid()
    )
  )
);
DROP POLICY IF EXISTS "Planner users upload own task files" ON storage.objects;
CREATE POLICY "Planner users upload own task files" ON storage.objects
FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'planner-files'
  AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND split_part(name, '/', 2) = auth.uid()::text
  AND (
    public.planner_can_manage()
    OR EXISTS (
      SELECT 1 FROM public.planner_assignments a
      WHERE a.task_id = CASE
        WHEN split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        THEN split_part(name, '/', 1)::uuid
        ELSE NULL
      END
        AND a.assignee_id = auth.uid()
    )
  )
);
DROP POLICY IF EXISTS "Planner users remove own task files" ON storage.objects;
CREATE POLICY "Planner users remove own task files" ON storage.objects
FOR DELETE TO authenticated USING (
  bucket_id = 'planner-files'
  AND split_part(name, '/', 2) = auth.uid()::text
);
