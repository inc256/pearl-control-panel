CREATE TABLE IF NOT EXISTS public.graphics_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (btrim(title) <> ''),
  description text NOT NULL DEFAULT '',
  software text NOT NULL CHECK (btrim(software) <> ''),
  source_storage_path text NOT NULL UNIQUE,
  source_file_name text NOT NULL,
  preview_storage_path text NOT NULL UNIQUE,
  preview_file_name text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (status = 'draft' AND approved_at IS NULL AND approved_by IS NULL)
    OR (status = 'approved' AND approved_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS graphics_templates_created_at_idx
  ON public.graphics_templates (created_at DESC);
CREATE INDEX IF NOT EXISTS graphics_templates_status_idx
  ON public.graphics_templates (status);

DROP TRIGGER IF EXISTS graphics_templates_updated_at ON public.graphics_templates;
CREATE TRIGGER graphics_templates_updated_at
  BEFORE UPDATE ON public.graphics_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.graphics_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tech and developers view graphics templates" ON public.graphics_templates;
CREATE POLICY "Tech and developers view graphics templates"
  ON public.graphics_templates FOR SELECT TO authenticated
  USING (
    public.has_role(auth.uid(), 'developer')
    OR public.has_role(auth.uid(), 'tech')
  );

DROP POLICY IF EXISTS "Tech and developers submit graphics templates" ON public.graphics_templates;
CREATE POLICY "Tech and developers submit graphics templates"
  ON public.graphics_templates FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND status = 'draft'
    AND approved_by IS NULL
    AND approved_at IS NULL
    AND split_part(source_storage_path, '/', 1) = auth.uid()::text
    AND split_part(preview_storage_path, '/', 1) = auth.uid()::text
    AND (
      public.has_role(auth.uid(), 'developer')
      OR public.has_role(auth.uid(), 'tech')
    )
  );

DROP POLICY IF EXISTS "Tech edit own graphics template drafts" ON public.graphics_templates;
CREATE POLICY "Tech edit own graphics template drafts"
  ON public.graphics_templates FOR UPDATE TO authenticated
  USING (
    public.has_role(auth.uid(), 'tech')
    AND created_by = auth.uid()
    AND status = 'draft'
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'tech')
    AND created_by = auth.uid()
    AND status = 'draft'
    AND approved_by IS NULL
    AND approved_at IS NULL
    AND split_part(source_storage_path, '/', 1) = auth.uid()::text
    AND split_part(preview_storage_path, '/', 1) = auth.uid()::text
  );

DROP POLICY IF EXISTS "Developers update graphics templates" ON public.graphics_templates;
CREATE POLICY "Developers update graphics templates"
  ON public.graphics_templates FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'developer'))
  WITH CHECK (public.has_role(auth.uid(), 'developer'));

DROP POLICY IF EXISTS "Tech delete own graphics template drafts" ON public.graphics_templates;
CREATE POLICY "Tech delete own graphics template drafts"
  ON public.graphics_templates FOR DELETE TO authenticated
  USING (
    public.has_role(auth.uid(), 'tech')
    AND created_by = auth.uid()
    AND status = 'draft'
  );

DROP POLICY IF EXISTS "Developers delete graphics templates" ON public.graphics_templates;
CREATE POLICY "Developers delete graphics templates"
  ON public.graphics_templates FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'developer'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.graphics_templates TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('graphics-templates', 'graphics-templates', false, 104857600)
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "Tech and developers read graphics template files" ON storage.objects;
CREATE POLICY "Tech and developers read graphics template files"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'graphics-templates'
    AND (
      public.has_role(auth.uid(), 'developer')
      OR public.has_role(auth.uid(), 'tech')
    )
  );

DROP POLICY IF EXISTS "Tech and developers upload graphics template files" ON storage.objects;
CREATE POLICY "Tech and developers upload graphics template files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'graphics-templates'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      public.has_role(auth.uid(), 'developer')
      OR public.has_role(auth.uid(), 'tech')
    )
  );

DROP POLICY IF EXISTS "Tech and developers update graphics template files" ON storage.objects;
CREATE POLICY "Tech and developers update graphics template files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'graphics-templates'
    AND (
      public.has_role(auth.uid(), 'developer')
      OR (
        public.has_role(auth.uid(), 'tech')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.graphics_templates AS template
          WHERE template.created_by = auth.uid()
            AND template.status = 'draft'
            AND (
              template.source_storage_path = name
              OR template.preview_storage_path = name
            )
        )
      )
    )
  )
  WITH CHECK (
    bucket_id = 'graphics-templates'
    AND (
      public.has_role(auth.uid(), 'developer')
      OR (
        public.has_role(auth.uid(), 'tech')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.graphics_templates AS template
          WHERE template.created_by = auth.uid()
            AND template.status = 'draft'
            AND (
              template.source_storage_path = name
              OR template.preview_storage_path = name
            )
        )
      )
    )
  );

DROP POLICY IF EXISTS "Tech and developers delete graphics template files" ON storage.objects;
CREATE POLICY "Tech and developers delete graphics template files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'graphics-templates'
    AND (
      public.has_role(auth.uid(), 'developer')
      OR (
        public.has_role(auth.uid(), 'tech')
        AND (storage.foldername(name))[1] = auth.uid()::text
        AND EXISTS (
          SELECT 1
          FROM public.graphics_templates AS template
          WHERE template.created_by = auth.uid()
            AND template.status = 'draft'
            AND (
              template.source_storage_path = name
              OR template.preview_storage_path = name
            )
        )
      )
    )
  );
