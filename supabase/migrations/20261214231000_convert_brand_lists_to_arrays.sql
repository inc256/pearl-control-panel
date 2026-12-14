CREATE OR REPLACE FUNCTION public.brand_identity_text_to_lines(value text)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    array_agg(btrim(line) ORDER BY line_number),
    ARRAY[]::text[]
  )
  FROM regexp_split_to_table(COALESCE(value, ''), E'\\r?\\n')
    WITH ORDINALITY AS lines(line, line_number)
  WHERE btrim(line) <> '';
$$;

ALTER TABLE public.brand_identity
  ALTER COLUMN primary_audience DROP DEFAULT,
  ALTER COLUMN secondary_audience DROP DEFAULT,
  ALTER COLUMN competitors DROP DEFAULT,
  ALTER COLUMN opportunities DROP DEFAULT,
  ALTER COLUMN strategies DROP DEFAULT,
  ALTER COLUMN challenges DROP DEFAULT,
  ALTER COLUMN weaknesses DROP DEFAULT,
  ALTER COLUMN brand_personality DROP DEFAULT;

ALTER TABLE public.brand_identity
  ALTER COLUMN primary_audience TYPE text[] USING public.brand_identity_text_to_lines(primary_audience),
  ALTER COLUMN secondary_audience TYPE text[] USING public.brand_identity_text_to_lines(secondary_audience),
  ALTER COLUMN competitors TYPE text[] USING public.brand_identity_text_to_lines(competitors),
  ALTER COLUMN opportunities TYPE text[] USING public.brand_identity_text_to_lines(opportunities),
  ALTER COLUMN strategies TYPE text[] USING public.brand_identity_text_to_lines(strategies),
  ALTER COLUMN challenges TYPE text[] USING public.brand_identity_text_to_lines(challenges),
  ALTER COLUMN weaknesses TYPE text[] USING public.brand_identity_text_to_lines(weaknesses),
  ALTER COLUMN brand_personality TYPE text[] USING public.brand_identity_text_to_lines(brand_personality);

ALTER TABLE public.brand_identity
  ALTER COLUMN primary_audience SET DEFAULT '{}',
  ALTER COLUMN secondary_audience SET DEFAULT '{}',
  ALTER COLUMN competitors SET DEFAULT '{}',
  ALTER COLUMN opportunities SET DEFAULT '{}',
  ALTER COLUMN strategies SET DEFAULT '{}',
  ALTER COLUMN challenges SET DEFAULT '{}',
  ALTER COLUMN weaknesses SET DEFAULT '{}',
  ALTER COLUMN brand_personality SET DEFAULT '{}';

DROP FUNCTION public.brand_identity_text_to_lines(text);
