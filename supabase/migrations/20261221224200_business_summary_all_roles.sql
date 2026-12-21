CREATE OR REPLACE FUNCTION public.can_view_business_summary_data()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON ur.user_id = p.user_id
    WHERE p.user_id = auth.uid()
      AND p.approval_status = 'approved'
      AND ur.role IN (
        'developer'::public.app_role,
        'secretary'::public.app_role,
        'admin'::public.app_role,
        'business'::public.app_role,
        'media'::public.app_role,
        'tech'::public.app_role
      )
  )
$$;

REVOKE ALL ON FUNCTION public.can_view_business_summary_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_view_business_summary_data() TO authenticated;

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.clients;
CREATE POLICY "Approved roles read business summary data" ON public.clients
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.bookings;
CREATE POLICY "Approved roles read business summary data" ON public.bookings
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.income;
CREATE POLICY "Approved roles read business summary data" ON public.income
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.expenditure;
CREATE POLICY "Approved roles read business summary data" ON public.expenditure
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.payments;
CREATE POLICY "Approved roles read business summary data" ON public.payments
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.contributions;
CREATE POLICY "Approved roles read business summary data" ON public.contributions
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());

DROP POLICY IF EXISTS "Approved roles read business summary data" ON public.contact_messages;
CREATE POLICY "Approved roles read business summary data" ON public.contact_messages
FOR SELECT TO authenticated USING (public.can_view_business_summary_data());
