CREATE TABLE IF NOT EXISTS public.legal_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Other',
  file_name text NOT NULL,
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL,
  file_size bigint NOT NULL CHECK (file_size > 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS legal_documents_created_at_idx
  ON public.legal_documents (created_at DESC);
CREATE INDEX IF NOT EXISTS legal_documents_category_idx
  ON public.legal_documents (category);

ALTER TABLE public.legal_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users view legal documents" ON public.legal_documents;
CREATE POLICY "Authenticated users view legal documents"
  ON public.legal_documents FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Secretaries and developers upload legal documents" ON public.legal_documents;
CREATE POLICY "Secretaries and developers upload legal documents"
  ON public.legal_documents FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (
      public.has_role(auth.uid(), 'developer')
      OR public.has_role(auth.uid(), 'secretary')
    )
  );

GRANT SELECT, INSERT ON public.legal_documents TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'legal-documents',
  'legal-documents',
  false,
  52428800,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/rtf',
    'text/rtf',
    'application/vnd.oasis.opendocument.text',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Authenticated users view legal document files" ON storage.objects;
CREATE POLICY "Authenticated users view legal document files"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'legal-documents');

DROP POLICY IF EXISTS "Secretaries and developers upload legal document files" ON storage.objects;
CREATE POLICY "Secretaries and developers upload legal document files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'legal-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      public.has_role(auth.uid(), 'developer')
      OR public.has_role(auth.uid(), 'secretary')
    )
  );

DROP POLICY IF EXISTS "Uploaders remove legal document files" ON storage.objects;
CREATE POLICY "Uploaders remove legal document files"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'legal-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (
      public.has_role(auth.uid(), 'developer')
      OR public.has_role(auth.uid(), 'secretary')
    )
  );
