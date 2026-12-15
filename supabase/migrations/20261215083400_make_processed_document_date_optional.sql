ALTER TABLE public.processed_documents
  ADD COLUMN IF NOT EXISTS document_date date;

ALTER TABLE public.processed_documents
  ALTER COLUMN document_date DROP NOT NULL,
  ALTER COLUMN document_date SET DEFAULT CURRENT_DATE;
