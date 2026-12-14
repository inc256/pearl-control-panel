// pages/admin/business-summary.tsx
import AdminLayout from "@/components/admin/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ResponsiveCurrency } from "@/components/ui/ResponsiveCurrency";
import { Badge } from "@/components/ui/badge";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { calculateClientPackageTotal, resolveClientPaymentTotals, summarizePackagePayments } from "@/lib/clientPricing";
import StatCard from "@/components/ui/StatCard";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { DATA_CHANGED_EVENT, clearSessionCache, readSessionCache, writeSessionCache } from "@/lib/dataCache";
import { useAuth } from "@/auth/useAuth";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts";
import { 
  Users, 
  ArrowUpCircle, 
  ArrowDownCircle, 
  Wallet, 
  TrendingUp,
  CircleCheckBig,
  Star,
  ChevronDown,
  Package,
  Target,
  AlertCircle
} from "lucide-react";

const SUMMARY_CACHE_KEY = "pearl:business-summary";
const PACKAGE_CHART_COLORS = ["#5C0120", "#ffbd58", "#5c6eff", "#b56a84", "#7D2945", "#8A7B80"];

interface ContributorBirthday {
  id: string;
  name: string;
  dateOfBirth: string;
  nextBirthday: string;
  monthsUntil: number;
  daysUntil: number;
  countdownLabel: string;
}

type ClientDetail = Stats["clientsList"][number];
type FullyPaidClientDetail = Stats["fullyPaidClientsList"][number];
type IncomeDetail = Stats["incomeList"][number];
type ExpenditureDetail = Stats["expenditureList"][number];
type ContributionDetail = Stats["contributionsPaidList"][number];

const getBirthdayCountdown = (dateOfBirth: string, today = new Date()) => {
  const [year, month, day] = dateOfBirth.split('-').map(Number);
  const currentDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let nextBirthday = new Date(currentDate.getFullYear(), month - 1, day);

  if (nextBirthday < currentDate) {
    nextBirthday = new Date(currentDate.getFullYear() + 1, month - 1, day);
  }

  let monthsUntil = (nextBirthday.getFullYear() - currentDate.getFullYear()) * 12
    + nextBirthday.getMonth() - currentDate.getMonth();
  if (nextBirthday.getDate() < currentDate.getDate()) {
    monthsUntil -= 1;
  }
  const monthAnchor = new Date(currentDate.getFullYear(), currentDate.getMonth() + monthsUntil, currentDate.getDate());
  const daysUntil = Math.max(0, Math.round((nextBirthday.getTime() - monthAnchor.getTime()) / 86400000));

  return {
    nextBirthday,
    monthsUntil,
    daysUntil,
    countdownLabel: monthsUntil === 0 && daysUntil === 0
      ? 'Today'
      : `${monthsUntil} month${monthsUntil === 1 ? '' : 's'}, ${daysUntil} day${daysUntil === 1 ? '' : 's'}`
  };
};

interface Stats {
  clients: number;
  bookings: number;
  bookingsPending: number;
  bookingsConfirmed: number;
  bookingsCompleted: number;
  bookingsCancelled: number;
  income: number;
  expenditure: number;
  net: number;
  paymentsTotal: number;
  paymentsDiscount: number;
  paymentsNet: number;
  paymentsOutstanding: number;
  contributionsTotal: number;
  contributionsPaid: number;
  contributionsBalance: number;
  contributorBirthdays: ContributorBirthday[];
  contacts: number;
  travelers: number;
  confirmedTravelers: number;
  fullyPaidClients: number;
  clientsList: Array<{
    id: string;
    name: string;
    packageName: string;
    balance: number;
    paid: number;
    packageTotal: number;
    discountAmount: number;
    additionalAmount: number;
  }>;
  fullyPaidClientsList: Array<{
    id: string;
    name: string;
    packageName: string;
    balance: number;
  }>;
  incomeList: Array<{
    id: number;
    description: string;
    amount: number;
    date: string | null;
  }>;
  expenditureList: Array<{
    id: number;
    description: string;
    amount: number;
    date: string | null;
  }>;
  paymentsList: Array<{
    id: string;
    clientName: string;
    amount: number;
    discount: number;
    net: number;
    date: string;
  }>;
  contributionsPaidList: Array<{
    id: string;
    name: string;
    paid: number;
    total: number;
    balance: number;
  }>;
  packageSummaries: Array<{
    name: string;
    clients: number;
    totalToPay: number;
    totalPaid: number;
    balance: number;
    discountAmount: number;
    additionalAmount: number;
  }>;
  packageClientDetails: Array<{
    packageName: string;
    clientName: string;
    paid: number;
    balance: number;
  }>;
}

export const normalizeBusinessSummaryStats = (input: Partial<Stats> = {}): Stats => {
  const defaults: Stats = {
    clients: 0,
    bookings: 0,
    bookingsPending: 0,
    bookingsConfirmed: 0,
    bookingsCompleted: 0,
    bookingsCancelled: 0,
    income: 0,
    expenditure: 0,
    net: 0,
    paymentsTotal: 0,
    paymentsDiscount: 0,
    paymentsNet: 0,
    paymentsOutstanding: 0,
    contributionsTotal: 0,
    contributionsPaid: 0,
    contributionsBalance: 0,
    contributorBirthdays: [],
    contacts: 0,
    travelers: 0,
    confirmedTravelers: 0,
    fullyPaidClients: 0,
    clientsList: [],
    fullyPaidClientsList: [],
    incomeList: [],
    expenditureList: [],
    paymentsList: [],
    contributionsPaidList: [],
    packageSummaries: [],
    packageClientDetails: [],
  };

  return {
    ...defaults,
    ...input,
    contributorBirthdays: Array.isArray(input.contributorBirthdays) ? input.contributorBirthdays : defaults.contributorBirthdays,
    clientsList: Array.isArray(input.clientsList) ? input.clientsList : defaults.clientsList,
    fullyPaidClientsList: Array.isArray(input.fullyPaidClientsList) ? input.fullyPaidClientsList : defaults.fullyPaidClientsList,
    incomeList: Array.isArray(input.incomeList) ? input.incomeList : defaults.incomeList,
    expenditureList: Array.isArray(input.expenditureList) ? input.expenditureList : defaults.expenditureList,
    paymentsList: Array.isArray(input.paymentsList) ? input.paymentsList : defaults.paymentsList,
    contributionsPaidList: Array.isArray(input.contributionsPaidList) ? input.contributionsPaidList : defaults.contributionsPaidList,
    packageSummaries: Array.isArray(input.packageSummaries) ? input.packageSummaries : defaults.packageSummaries,
    packageClientDetails: Array.isArray(input.packageClientDetails) ? input.packageClientDetails : defaults.packageClientDetails,
  };
};

export const normalizePackageName = (value: string | null | undefined) => {
  const trimmed = String(value ?? "Unassigned").trim();
  const cleaned = trimmed
    .replace(/[_-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

  return cleaned || "unassigned";
};

export default function BusinessSummary() {
  const { roles } = useAuth();
  const canViewDetailedBusinessSummary = roles.some((role) => ["developer", "secretary", "admin", "business"].includes(role));

  useEffect(() => {
    document.title = "Business Summary — Pearl Admin";
  }, []);

  const [stats, setStats] = useState<Stats>(() => normalizeBusinessSummaryStats());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPackageName, setSelectedPackageName] = useState<string | null>(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState<string | null>(null);
  const [selectedMonthTab, setSelectedMonthTab] = useState<"income" | "expenditure">("income");

  const fetchStats = async (forceRefresh = false) => {
    const cachedStats = !forceRefresh ? readSessionCache<Stats>(SUMMARY_CACHE_KEY) : null;
    if (cachedStats) {
      const normalizedCachedStats = normalizeBusinessSummaryStats(cachedStats);
      setStats(normalizedCachedStats);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const [
        clientsRes,
        bookingsRes,
        incomeRes,
        expenditureRes,
        paymentsRes,
        contributionsRes,
        contactsRes,
        clientPaymentsRes,
        packagesRes,
        clientsData
      ] = await Promise.all([
        supabase.from('clients').select('id', { count: 'exact', head: true }),
        supabase.from('bookings').select('*', { count: 'exact', head: false }),
        supabase.from('income').select('id, description, amount, date, created_at'),
        supabase.from('expenditure').select('id, description, amount, date, created_at'),
        supabase.from('payments').select('*, clients(first_name, second_name)'),
        supabase.from('contributions').select('id, first_name, second_name, date_of_birth, contribution, total'),
        supabase.from('contact_messages').select('id', { count: 'exact', head: true }),
        supabase.from('clients').select('id, first_name, second_name, package_id, discount_amount, additional_amount, balance, paid_amount, packages(name, price)'),
        supabase.from('packages').select('id, price'),
        supabase.from('clients').select('id, first_name, second_name')
      ]);

      if (clientsRes.error) throw clientsRes.error;
      if (bookingsRes.error) throw bookingsRes.error;
      if (incomeRes.error) throw incomeRes.error;
      if (expenditureRes.error) throw expenditureRes.error;
      if (paymentsRes.error) throw paymentsRes.error;
      if (contributionsRes.error) throw contributionsRes.error;
      if (contactsRes.error) throw contactsRes.error;
      if (clientPaymentsRes.error) throw clientPaymentsRes.error;
      if (packagesRes.error) throw packagesRes.error;

      const bookings = bookingsRes.data || [];
      const payments = paymentsRes.data || [];
      const contributions = contributionsRes.data || [];
      const incomeRows = incomeRes.data || [];
      const expenditureRows = expenditureRes.data || [];
      const clientsWithPackageData = clientPaymentsRes.data || [];
      const packagesData = packagesRes.data || [];
      const clientsDataList = clientsData.data || [];

      // Create client name lookup
      const clientNameMap: Record<string, string> = {};
      clientsDataList.forEach((client) => {
        clientNameMap[client.id] = [client.first_name, client.second_name].filter(Boolean).join(' ').trim() || 'Unknown Client';
      });

      // Create package price lookup
      const packagePriceMap: Record<number, number> = {};
      packagesData.forEach((pkg) => {
        packagePriceMap[pkg.id] = Number(pkg.price || 0);
      });

      // Get confirmed bookings only
      const confirmedBookings = bookings.filter(
        (b) => (b.booking_status || '').toLowerCase() === 'confirmed' ||
          (b.booking_status || '').toLowerCase() === 'completed'
      );

      const totalTravelers = bookings.reduce((sum, b) => sum + (b.travelers_no || 0), 0);
      const confirmedTravelers = confirmedBookings.reduce((sum, b) => sum + (b.travelers_no || 0), 0);

      const incomeTotal = incomeRows.reduce((sum, r) => sum + (r.amount || 0), 0);
      const expenditureTotal = expenditureRows.reduce((sum, r) => sum + (r.amount || 0), 0);

      // Payments calculations
      let paymentsTotal = 0;
      let paymentsDiscountTotal = 0;
      let paymentsNetTotal = 0;
      const paymentsList: Stats["paymentsList"] = [];

      payments.forEach((p) => {
        const total = p.total || 0;
        const discount = p.discount || 0;
        const net = total - discount;
        paymentsTotal += total;
        paymentsDiscountTotal += discount;
        paymentsNetTotal += net;

        const clientName = clientNameMap[p.client_id] || 'Unknown Client';
        paymentsList.push({
          id: p.id,
          clientName: clientName,
          amount: total,
          discount: discount,
          net: net,
          date: p.created_at || new Date().toISOString(),
        });
      });

      // Sort payments by date (newest first)
      paymentsList.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      // Contributions calculations
      const contributionsTotalAll = contributions.reduce((sum, c) => sum + (c.total || 0), 0);
      let contributionsPaidAll = 0;
      const contributionsPaidList = (contributions || []).map((c) => {
        const arr = Array.isArray(c.contribution)
          ? c.contribution.filter((item): item is Record<string, import("@/integrations/supabase/types").Json> =>
              typeof item === "object" && item !== null && !Array.isArray(item))
          : [];
        const paid = arr.reduce((s, item) => s + (typeof item.amount === "number" ? item.amount : 0), 0);
        contributionsPaidAll += paid;
        const contributorName = [c.first_name, c.second_name].filter(Boolean).join(' ').trim();
        return {
          id: c.id,
          name: contributorName || 'Unnamed contribution',
          paid,
          total: Number(c.total || 0),
          balance: Number(c.total || 0) - paid,
        };
      }).filter((item) => item.paid > 0);

      const contributorBirthdays = Array.from(
        new Map((contributions || [])
          .filter((c) => typeof c.date_of_birth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.date_of_birth))
          .map((c) => {
            const name = [c.first_name, c.second_name].filter(Boolean).join(' ').trim() || 'Unnamed contributor';
            const birthday = getBirthdayCountdown(c.date_of_birth);
            return [name.toLowerCase(), {
              id: c.id,
              name,
              dateOfBirth: c.date_of_birth,
              nextBirthday: birthday.nextBirthday.toISOString(),
              monthsUntil: birthday.monthsUntil,
              daysUntil: birthday.daysUntil,
              countdownLabel: birthday.countdownLabel,
            } satisfies ContributorBirthday] as const;
          }))
      ).map(([, birthday]) => birthday)
        .sort((a, b) => {
          const aDate = new Date(a.nextBirthday).getTime();
          const bDate = new Date(b.nextBirthday).getTime();
          return aDate - bDate;
        });

      // Process clients with discount and additional amounts
      const totalClientRows = clientsWithPackageData.map((client) => {
        const packagePrice = Number(client.packages?.price || 0);
        const discountAmount = Number(client.discount_amount || 0);
        const additionalAmount = Number(client.additional_amount || 0);
        const packageTotal = calculateClientPackageTotal(packagePrice, discountAmount, additionalAmount);
        const fallbackPaid = payments
          .filter((payment) => payment.client_id === client.id)
          .reduce((sum, payment) => sum + ((payment.total ?? payment.amount ?? 0) - (payment.discount ?? 0)), 0);
        const { totalPaid, balance } = resolveClientPaymentTotals({
          packageTotal,
          paidAmount: client.paid_amount,
          fallbackPaid,
          balance: client.balance,
        });

        return {
          package_name: client.packages?.name || 'Unassigned',
          client_name: [client.first_name, client.second_name].filter(Boolean).join(' ') || 'Unnamed client',
          package_total: packageTotal,
          paid: totalPaid,
          balance,
          discount_amount: discountAmount,
          additional_amount: additionalAmount,
        };
      });

      const fullyPaidClients = totalClientRows.filter((row) => Number(row.balance || 0) <= 0).length;
      const fullyPaidClientsList = totalClientRows.filter((row) => Number(row.balance || 0) <= 0).map((row) => ({
        id: row.client_name,
        name: row.client_name,
        packageName: row.package_name,
        balance: Number(row.balance || 0),
      }));
      const clientsList = totalClientRows.map((row) => ({
        id: row.client_name,
        name: row.client_name,
        packageName: row.package_name,
        balance: Number(row.balance || 0),
        paid: Number(row.paid || 0),
        packageTotal: Number(row.package_total || 0),
        discountAmount: Number(row.discount_amount || 0),
        additionalAmount: Number(row.additional_amount || 0),
      }));
      const incomeList = (incomeRows || []).map((row) => ({
        id: row.id,
        description: row.description || 'Income entry',
        amount: Number(row.amount || 0),
        date: row.date || row.created_at || null,
      })).filter((row) => Boolean(row.description));
      const expenditureList = (expenditureRows || []).map((row) => ({
        id: row.id,
        description: row.description || 'Expenditure entry',
        amount: Number(row.amount || 0),
        date: row.date || row.created_at || null,
      })).filter((row) => Boolean(row.description));

      // Package summaries with discounts and additional amounts
      const packageSummaries = summarizePackagePayments(totalClientRows).map((summary) => {
        const cleanedName = String(summary.name ?? "Unassigned").trim() || "Unassigned";
        const packageClients = totalClientRows.filter((row) => normalizePackageName(row.package_name) === normalizePackageName(cleanedName));
        const totalDiscount = packageClients.reduce((sum, row) => sum + (row.discount_amount || 0), 0);
        const totalAdditional = packageClients.reduce((sum, row) => sum + (row.additional_amount || 0), 0);

        return {
          ...summary,
          name: cleanedName,
          discountAmount: totalDiscount,
          additionalAmount: totalAdditional,
        };
      });

      const packageClientDetails = totalClientRows.map((row) => ({
        packageName: String(row.package_name ?? "Unassigned").trim() || "Unassigned",
        clientName: row.client_name,
        paid: Number(row.paid || 0),
        balance: Number(row.balance || 0),
      }));

      const nextStats: Stats = {
        clients: clientsRes.count || 0,
        bookings: bookings.length,
        bookingsPending: bookings.filter((b) => (b.booking_status || '').toLowerCase() === 'pending').length,
        bookingsConfirmed: bookings.filter((b) => (b.booking_status || '').toLowerCase() === 'confirmed').length,
        bookingsCompleted: bookings.filter((b) => (b.booking_status || '').toLowerCase() === 'completed').length,
        bookingsCancelled: bookings.filter((b) => (b.booking_status || '').toLowerCase() === 'cancelled').length,
        income: incomeTotal,
        expenditure: expenditureTotal,
        net: incomeTotal - expenditureTotal,
        paymentsTotal: paymentsTotal,
        paymentsDiscount: paymentsDiscountTotal,
        paymentsNet: paymentsNetTotal,
        paymentsOutstanding: paymentsNetTotal - contributionsPaidAll,
        contributionsTotal: contributionsTotalAll,
        contributionsPaid: contributionsPaidAll,
        contributionsBalance: contributionsTotalAll - contributionsPaidAll,
        contributorBirthdays,
        contacts: contactsRes.count || 0,
        travelers: totalTravelers,
        confirmedTravelers: confirmedTravelers,
        fullyPaidClients,
        clientsList,
        fullyPaidClientsList,
        incomeList,
        expenditureList,
        paymentsList,
        contributionsPaidList,
        packageSummaries,
        packageClientDetails
      };
      const normalizedNextStats = normalizeBusinessSummaryStats(nextStats);
      writeSessionCache(SUMMARY_CACHE_KEY, normalizedNextStats);
      setStats(normalizedNextStats);
    } catch (err: unknown) {
      console.error('Error fetching stats:', err);
      setError(err instanceof Error ? err.message : 'Failed to load business summary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    const handleDataChanged = () => {
      clearSessionCache(SUMMARY_CACHE_KEY);
      void fetchStats(true);
    };

    window.addEventListener(DATA_CHANGED_EVENT, handleDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, handleDataChanged);
  }, []);

  // Detail renderers
  const renderClientDetail = (item: ClientDetail, index: number) => (
    <div className="flex justify-between items-center gap-4">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm truncate">{item.name}</p>
        <div className="flex flex-wrap gap-1 mt-0.5">
          <Badge variant="outline" className="text-[10px] h-5">
            {item.packageName}
          </Badge>
          {item.discountAmount > 0 && (
            <Badge variant="destructive" className="text-[10px] h-5">
              <ResponsiveCurrency amount={item.discountAmount} prefix="-UGX" />
            </Badge>
          )}
          {item.additionalAmount > 0 && (
            <Badge variant="outline" className="text-[10px] h-5">
              <ResponsiveCurrency amount={item.additionalAmount} prefix="+UGX" />
            </Badge>
          )}
        </div>
      </div>
      <div className="text-right shrink-0">
        <p className={`text-sm font-semibold ${item.balance > 0 ? 'text-destructive' : 'text-primary'}`}>
          <ResponsiveCurrency amount={item.balance} />
        </p>
        <p className="text-[10px] text-muted-foreground">Balance</p>
      </div>
    </div>
  );

  const renderFullyPaidDetail = (item: FullyPaidClientDetail) => (
    <div className="flex justify-between items-center">
      <div>
        <span className="font-medium">{item.name}</span>
        <p className="text-xs text-muted-foreground">{item.packageName}</p>
      </div>
      <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">
        <CircleCheckBig className="h-3 w-3 mr-1" />
        Fully Paid
      </Badge>
    </div>
  );

  const renderIncomeDetail = (item: IncomeDetail) => (
    <div className="flex justify-between items-center gap-4">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm truncate">{item.description}</p>
        <p className="text-xs text-muted-foreground">
          {item.date ? new Date(item.date).toLocaleDateString('en-UG', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
          }) : '—'}
        </p>
      </div>
      <span className="font-semibold text-primary shrink-0">
        <ResponsiveCurrency amount={item.amount} prefix="+UGX" />
      </span>
    </div>
  );

  const renderExpenditureDetail = (item: ExpenditureDetail) => (
    <div className="flex justify-between items-center gap-4">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm truncate">{item.description}</p>
        <p className="text-xs text-muted-foreground">
          {item.date ? new Date(item.date).toLocaleDateString('en-UG', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric' 
          }) : '—'}
        </p>
      </div>
      <span className="font-semibold text-destructive shrink-0">
        <ResponsiveCurrency amount={item.amount} prefix="-UGX" />
      </span>
    </div>
  );

  const renderContributionDetail = (item: ContributionDetail) => (
    <div className="flex justify-between items-center gap-4">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm truncate">{item.name}</p>
        <p className="text-xs text-muted-foreground">
          Total: <ResponsiveCurrency amount={item.total} />
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-medium text-primary">
          <ResponsiveCurrency amount={item.paid} />
        </p>
        <p className="text-xs text-muted-foreground">Paid</p>
      </div>
    </div>
  );

  const renderContributorBirthdayDetail = (item: ContributorBirthday) => (
    <div className="flex justify-between items-center gap-4">
      <div className="min-w-0">
        <p className="font-medium text-sm truncate">{item.name}</p>
        <p className="text-xs text-muted-foreground">
          DOB: {new Date(`${item.dateOfBirth}T00:00:00`).toLocaleDateString('en-UG', {
            year: 'numeric', month: 'short', day: 'numeric'
          })}
        </p>
      </div>
      <Badge variant="outline" className="shrink-0 text-[10px]">
        {item.countdownLabel}
      </Badge>
    </div>
  );

  const formatCompactCurrency = (amount: number) => {
    const value = Number(amount || 0);
    if (Math.abs(value) >= 1000000) {
      const compactValue = (value / 1000000).toFixed(Math.abs(value) >= 10000000 ? 0 : 1).replace(/\.0$/, '');
      return `UGX ${compactValue}M`;
    }
    if (Math.abs(value) >= 1000) {
      const compactValue = (value / 1000).toFixed(Math.abs(value) >= 100000 ? 0 : 1).replace(/\.0$/, '');
      return `UGX ${compactValue}K`;
    }
    return `UGX ${Math.round(value).toLocaleString()}`;
  };

  const selectedPackageClients = useMemo(() => {
    if (!selectedPackageName) return [];
    const targetPackage = normalizePackageName(selectedPackageName);

    const directMatches = stats.packageClientDetails.filter((item) => normalizePackageName(item.packageName) === targetPackage);
    const clientListMatches = stats.clientsList
      .filter((item) => normalizePackageName(item.packageName) === targetPackage)
      .map((client) => ({
        packageName: client.packageName,
        clientName: client.name,
        paid: Number(client.paid || 0),
        balance: Number(client.balance || 0),
      }));

    const merged = [...directMatches, ...clientListMatches];
    const seen = new Set<string>();

    return merged.filter((client) => {
      const uniqueKey = `${client.packageName}|${client.clientName}`;
      if (seen.has(uniqueKey)) return false;
      seen.add(uniqueKey);
      return true;
    });
  }, [selectedPackageName, stats.clientsList, stats.packageClientDetails]);

  const packageTotals = useMemo(
    () => stats.packageSummaries.reduce(
      (totals, item) => ({
        target: totals.target + item.totalToPay,
        collected: totals.collected + item.totalPaid,
        remaining: totals.remaining + Math.max(item.totalToPay - item.totalPaid, 0),
      }),
      { target: 0, collected: 0, remaining: 0 },
    ),
    [stats.packageSummaries],
  );
  const activePackageSummaries = useMemo(
    () => stats.packageSummaries.filter((item) => item.clients > 0),
    [stats.packageSummaries],
  );

  const monthlyFinancialData = useMemo(() => {
    const now = new Date();
    const monthMap = new Map<string, { monthKey: string; month: string; income: number; expenditure: number; net: number }>();

    for (let i = 11; i >= 0; i -= 1) {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${monthDate.getFullYear()}-${monthDate.getMonth()}`;
      monthMap.set(key, {
        monthKey: key,
        month: monthDate.toLocaleDateString('en-US', { month: 'short' }),
        income: 0,
        expenditure: 0,
        net: 0,
      });
    }

    stats.incomeList.forEach((entry) => {
      if (!entry.date) return;
      const date = new Date(entry.date);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const monthEntry = monthMap.get(key);
      if (monthEntry) {
        monthEntry.income += Number(entry.amount || 0);
      }
    });

    stats.expenditureList.forEach((entry) => {
      if (!entry.date) return;
      const date = new Date(entry.date);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const monthEntry = monthMap.get(key);
      if (monthEntry) {
        monthEntry.expenditure += Number(entry.amount || 0);
      }
    });

    return Array.from(monthMap.values())
      .map((entry) => ({
        ...entry,
        net: entry.income - entry.expenditure,
      }))
      .filter((entry) => entry.income > 0 || entry.expenditure > 0);
  }, [stats.incomeList, stats.expenditureList]);

  const selectedMonthEntries = useMemo(() => {
    if (!selectedMonthKey) return null;

    const [year, month] = selectedMonthKey.split('-').map(Number);
    const monthDate = new Date(year, month, 1);
    const monthLabel = monthDate.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    const incomeEntries = stats.incomeList
      .filter((entry) => {
        if (!entry.date) return false;
        const date = new Date(entry.date);
        return !Number.isNaN(date.getTime())
          && date.getFullYear() === year
          && date.getMonth() === month;
      })
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    const expenditureEntries = stats.expenditureList
      .filter((entry) => {
        if (!entry.date) return false;
        const date = new Date(entry.date);
        return !Number.isNaN(date.getTime())
          && date.getFullYear() === year
          && date.getMonth() === month;
      })
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());

    return {
      monthLabel,
      incomeEntries,
      expenditureEntries,
    };
  }, [selectedMonthKey, stats.incomeList, stats.expenditureList]);

  useEffect(() => {
    if (selectedMonthKey) {
      setSelectedMonthTab("income");
    }
  }, [selectedMonthKey]);

  if (loading) {
    return (
      <AdminLayout title="Overview" description="Overall business performance at a glance">
        <div className="flex items-center justify-center h-64">
          <div className="flex flex-col items-center gap-4">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
            <p className="text-muted-foreground">Loading business summary...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  if (error) {
    return (
      <AdminLayout title="Overview" description="Overall business performance at a glance">
        <Card className="border-destructive/20 bg-destructive/5">
          <CardContent className="py-6 text-center text-destructive">
            <div className="mb-3 flex justify-center"><AlertCircle className="h-8 w-8" /></div>
            {error}
            <button
              onClick={fetchStats}
              className="mt-4 inline-flex items-center gap-2 rounded-md border border-destructive/20 bg-background px-4 py-2 text-sm font-medium hover:bg-destructive/5 transition"
            >
              Try Again
            </button>
          </CardContent>
        </Card>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Overview" description="Overall business performance at a glance">
      <div className="-m-4 flex min-h-full w-auto flex-col gap-4 bg-[#f5f3f4] p-3 sm:p-5 md:-m-8 md:p-8 md:pb-10 dark:bg-background">
        <section className="order-1">
          <div className="mb-4 flex items-center gap-3">
            <span className="h-7 w-[3px] shrink-0 bg-[#5c0120]" />
            <div>
              <h3 className="text-[15px] font-bold text-[#1c191b] dark:text-foreground">Key metrics</h3>
              <p className="text-xs text-[#6c6367] dark:text-muted-foreground">Client progress and payment completion</p>
            </div>
          </div>
        <div className={`overview-kpi-grid ${canViewDetailedBusinessSummary ? "overview-kpi-grid--three" : ""}`}>
          <StatCard
            title="Total Clients"
            value={stats.clients}
            icon={<Users className="h-5 w-5" />}
            color="primary"
            appearance="overview"
            compact
            className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
            details={stats.clientsList}
            detailTitle="All Clients"
            renderDetail={renderClientDetail}
            viewButtonText="View"
          />

          <StatCard
            title="Fully Paid"
            value={stats.fullyPaidClients}
            icon={<CircleCheckBig className="h-5 w-5" />}
            color="amber"
            valueClass="text-[#1c191b] dark:text-foreground"
            appearance="overview"
            compact
            className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
            hint={`${stats.clients > 0 ? Math.round((stats.fullyPaidClients / stats.clients) * 100) : 0}% of clients`}
            details={stats.fullyPaidClientsList}
            detailTitle="Fully Paid Clients"
            renderDetail={renderFullyPaidDetail}
            viewButtonText="View"
          />
          {canViewDetailedBusinessSummary && (
            <StatCard
              title="Contributions Balance"
              value={stats.contributionsBalance}
              icon={<Target className="h-5 w-5" />}
              color="blue"
              valuePrefix="UGX "
              valueClass="text-[#5c0120]"
              appearance="overview"
              compact
              className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
              hint="Remaining"
              showViewButton={false}
            />
          )}
        </div>
        </section>

      <section className="order-4">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.85fr_1fr]">
        <Card className="min-h-[265px] rounded-[4px] border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-0 px-5 pb-0 pt-[18px]">
            <CardTitle className="text-[15.5px] font-semibold text-[#1c191b] dark:text-foreground">
              Financial activity by month
            </CardTitle>
            <span className="inline-flex items-center gap-2 rounded-[2px] border border-[#ebe6e8] bg-[#faf8f9] px-2.5 py-1.5 text-xs font-medium text-[#6c6367] dark:border-border dark:bg-muted dark:text-muted-foreground">
              Monthly <ChevronDown className="h-3.5 w-3.5" />
            </span>
          </CardHeader>
          <CardContent className="px-5 pb-4 pt-3">
            <ChartContainer
              config={{
                income: { label: "Income", color: "#5C0120" },
                expenditure: { label: "Expenditure", color: "#b56a84" }
              }}
              className="h-[175px] min-h-[175px] w-full"
            >
              <BarChart
                data={monthlyFinancialData}
                margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                barSize={18}
                onClick={(state) => {
                  const payload = state?.activePayload?.[0]?.payload ?? state?.payload;
                  const monthKey = payload?.monthKey;
                  if (monthKey) setSelectedMonthKey(monthKey);
                }}
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={(value) => formatCompactCurrency(Number(value))} />
                <ChartTooltip
                  cursor={{ fill: "rgba(92, 1, 32, 0.06)" }}
                  content={<ChartTooltipContent formatter={(value) => [formatCompactCurrency(Number(value)), "Amount"]} />}
                />
                <Bar dataKey="income" radius={[3, 3, 0, 0]} fill="#5C0120" />
                <Bar dataKey="expenditure" radius={[3, 3, 0, 0]} fill="#b56a84" />
              </BarChart>
            </ChartContainer>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6c6367] dark:text-muted-foreground">
              <div className="flex items-center gap-[18px]">
                <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#5C0120]" />Income</div>
                <div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#b56a84]" />Expenditure</div>
              </div>
              <span className="text-[#9a9195]">
                Latest net: {formatCompactCurrency(monthlyFinancialData[monthlyFinancialData.length - 1]?.net ?? 0)}
              </span>
            </div>
            {selectedMonthEntries && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => {
                setSelectedMonthKey(null);
                setSelectedMonthTab("income");
              }}>
                <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
                <Card
                  className="relative z-10 w-full max-w-3xl overflow-hidden border border-primary/10 shadow-2xl"
                  onClick={(event) => event.stopPropagation()}
                >
                  <CardHeader className="border-b bg-primary/5">
                    <div className="flex items-center justify-between gap-3">
                      <CardTitle className="text-base">{selectedMonthEntries.monthLabel}</CardTitle>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMonthKey(null);
                          setSelectedMonthTab("income");
                        }}
                        className="rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[11px] font-medium text-primary hover:bg-primary/10"
                      >
                        Close
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="max-h-[75vh] overflow-y-auto p-4">
                    <div className="mb-4 flex rounded-lg bg-muted p-1">
                      {(["income", "expenditure"] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setSelectedMonthTab(tab)}
                          className={cn(
                            "flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors",
                            selectedMonthTab === tab
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {tab === "income" ? "Income" : "Expenditure"}
                        </button>
                      ))}
                    </div>

                    {selectedMonthTab === "income" ? (
                      selectedMonthEntries.incomeEntries.length > 0 ? (
                        <div className="space-y-2">
                          {selectedMonthEntries.incomeEntries.map((entry) => (
                            <div key={entry.id} className="rounded-md border border-border bg-background p-2 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-foreground truncate">{entry.description}</span>
                                <span className="shrink-0 font-semibold text-primary">
                                  <ResponsiveCurrency amount={Number(entry.amount || 0)} prefix="+UGX" />
                                </span>
                              </div>
                              <p className="mt-1 text-[10px] text-muted-foreground">
                                {entry.date ? new Date(entry.date).toLocaleDateString('en-UG', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric'
                                }) : '—'}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground">No income entries for this month.</p>
                      )
                    ) : selectedMonthEntries.expenditureEntries.length > 0 ? (
                      <div className="space-y-2">
                        {selectedMonthEntries.expenditureEntries.map((entry) => (
                          <div key={entry.id} className="rounded-md border border-border bg-background p-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-foreground truncate">{entry.description}</span>
                              <span className="shrink-0 font-semibold text-destructive">
                                <ResponsiveCurrency amount={Number(entry.amount || 0)} prefix="-UGX" />
                              </span>
                            </div>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {entry.date ? new Date(entry.date).toLocaleDateString('en-UG', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric'
                              }) : '—'}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">No expenditure entries for this month.</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-h-[265px] rounded-[4px] border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card">
          <CardHeader className="flex-row items-center justify-between space-y-0 border-0 px-5 pb-0 pt-[18px]">
            <CardTitle className="text-[15.5px] font-semibold text-[#1c191b] dark:text-foreground">Clients by package</CardTitle>
            <span className="text-xs font-semibold text-[#5c0120]">See Details</span>
          </CardHeader>
          <CardContent className="px-5 pb-4 pt-3">
            {activePackageSummaries.length > 0 ? (
              <div className="flex min-h-[190px] flex-col items-center justify-center gap-4 sm:flex-row sm:justify-between sm:gap-3">
                <div className="relative h-[154px] w-[154px] shrink-0">
                <ChartContainer
                  config={{
                    clients: { label: "Clients", color: "#5C0120" }
                  }}
                  className="h-[154px] w-[154px] aspect-square"
                >
                  <PieChart>
                    <ChartTooltip
                      content={<ChartTooltipContent formatter={(value, name) => [Number(value).toLocaleString(), String(name)]} />}
                    />
                    <Pie
                      data={activePackageSummaries}
                      dataKey="clients"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={66}
                      paddingAngle={0}
                      stroke="none"
                      onClick={(entry) => {
                        if (typeof entry.name === "string") setSelectedPackageName(entry.name);
                      }}
                      className="cursor-pointer"
                    >
                      {activePackageSummaries.map((item, index) => (
                        <Cell key={item.name} fill={PACKAGE_CHART_COLORS[index % PACKAGE_CHART_COLORS.length]} />
                      ))}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[21px] font-bold leading-none text-[#1c191b] dark:text-foreground">{stats.clients}</span>
                    <span className="mt-1 text-[10px] font-medium text-[#6c6367] dark:text-muted-foreground">Clients</span>
                  </div>
                </div>
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-[11.5px] text-[#6c6367] sm:flex-col sm:items-start sm:justify-center sm:gap-3 dark:text-muted-foreground">
                  {activePackageSummaries.map((item, index) => (
                    <div key={item.name} className="flex items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: PACKAGE_CHART_COLORS[index % PACKAGE_CHART_COLORS.length] }} />
                      <span>{item.name} ({item.clients})</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex min-h-[190px] items-center justify-center text-sm text-[#6c6367] dark:text-muted-foreground">
                No client-package distribution data available yet.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      </section>

      {canViewDetailedBusinessSummary && (
        <>
          {/* Financial Section */}
          <section className="order-2">
            <div className="overview-kpi-grid overview-kpi-grid--three">
              <StatCard
                title="Total Income"
                value={stats.income}
                icon={<ArrowUpCircle className="h-5 w-5" />}
                color="primary"
                valuePrefix="UGX "
                valueClass="text-primary"
                appearance="overview"
                compact
                className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
                details={stats.incomeList}
                detailTitle="Income Transactions"
                renderDetail={renderIncomeDetail}
                viewButtonText="View"
                sortable
                itemsPerPage={100}
                exportRows={stats.incomeList.map((item) => ({
                  Description: item.description,
                  Date: item.date ? new Date(item.date).toLocaleDateString('en-UG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—',
                  Amount: Number(item.amount || 0),
                }))}
                exportFilename="financial-overview-income"
                exportSheetName="Income"
              />

              <StatCard
                title="Total Expenditure"
                value={stats.expenditure}
                icon={<ArrowDownCircle className="h-5 w-5" />}
                color="primary"
                valuePrefix="UGX "
                valueClass="text-[#5c0120]"
                appearance="overview"
                compact
                className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
                details={stats.expenditureList}
                detailTitle="Expenditure Transactions"
                renderDetail={renderExpenditureDetail}
                viewButtonText="View"
                sortable
                itemsPerPage={100}
                exportRows={stats.expenditureList.map((item) => ({
                  Description: item.description,
                  Date: item.date ? new Date(item.date).toLocaleDateString('en-UG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—',
                  Amount: Number(item.amount || 0),
                }))}
                exportFilename="financial-overview-expenditure"
                exportSheetName="Expenditure"
              />

              <StatCard
                title="Net"
                value={stats.net}
                icon={<TrendingUp className="h-5 w-5" />}
                color="primary"
                valuePrefix="UGX "
                valueClass="text-[#5c0120]"
                appearance="overview"
                compact
                className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
                details={[]}
                detailTitle="Net Summary"
                viewButtonText="View"
              />
            </div>
          </section>
        </>
      )}

      {canViewDetailedBusinessSummary && (
        <>
          {/* Contributions Section */}
          <section className="order-3">
            <div className="overview-kpi-grid overview-kpi-grid--three">
              <StatCard
                title="Contributions Total"
                value={stats.contributionsTotal}
                icon={<Star className="h-5 w-5" />}
                color="amber"
                valuePrefix="UGX "
                valueClass="text-[#1c191b] dark:text-foreground"
                appearance="overview"
                compact
                className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
              />

              <StatCard
                title="Contributions Paid"
                value={stats.contributionsPaid}
                icon={<Wallet className="h-5 w-5" />}
                color="amber"
                valuePrefix="UGX "
                valueClass="text-[#1c191b] dark:text-foreground"
                appearance="overview"
                compact
                className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
                details={stats.contributionsPaidList}
                detailTitle="Contributions Paid"
                renderDetail={renderContributionDetail}
                viewButtonText="View"
              />

              <StatCard
                title="Contributions Balance"
                value={stats.contributionsBalance}
                icon={<Target className="h-5 w-5" />}
                color="blue"
                valuePrefix="UGX "
                valueClass="text-[#5c0120]"
                appearance="overview"
                compact
                className="border border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card"
              />
            </div>
          </section>
        </>
      )}

      {canViewDetailedBusinessSummary && (
        <>
          <section className="order-5">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="h-7 w-[3px] shrink-0 bg-[#5c0120]" />
                <div>
                  <h3 className="text-[15px] font-bold text-[#1c191b] dark:text-foreground">Package performance</h3>
                  <p className="text-xs text-[#6c6367] dark:text-muted-foreground">Progress, pricing, and collections by package</p>
                </div>
              </div>
              <div className="grid w-full grid-cols-2 gap-2 text-[11px] sm:flex sm:w-auto sm:flex-wrap">
                <div className="col-span-2 flex items-center justify-between gap-2 rounded-md border border-[#ebe6e8] bg-white px-3 py-2 text-[#6c6367] sm:col-span-1 dark:border-border dark:bg-card">
                  Total target <strong className="text-[#1c191b] dark:text-foreground"><ResponsiveCurrency amount={packageTotals.target} /></strong>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#fde4b8] bg-[#fff6e5] px-3 py-2 text-[#9a6200]">
                  Collected <strong><ResponsiveCurrency amount={packageTotals.collected} /></strong>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md border border-[#ead2da] bg-[#f5e6eb] px-3 py-2 text-[#5c0120]">
                  Remaining <strong><ResponsiveCurrency amount={packageTotals.remaining} /></strong>
                </div>
              </div>
            </div>

            <Card className="rounded-[4px] border-[#ebe6e8] bg-white shadow-[0_2px_8px_rgba(92,1,32,0.025)] dark:border-border dark:bg-card">
              <CardContent className="p-2 sm:p-3">
                {stats.packageSummaries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Package className="mb-3 h-8 w-8 text-[#9a9195]" />
                    <p className="text-muted-foreground">No package data available</p>
                  </div>
                ) : (
                  <>
                    <div className="hidden overflow-x-auto sm:block">
                      <table className="w-full min-w-[760px] border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#ebe6e8] text-[10px] uppercase tracking-[0.12em] text-[#9a9195] dark:border-border">
                            <th className="px-3 py-3 font-semibold">Package</th>
                            <th className="px-3 py-3 font-semibold">Total value / target</th>
                            <th className="px-3 py-3 font-semibold">Paid</th>
                            <th className="px-3 py-3 font-semibold">Balance</th>
                            <th className="w-48 px-3 py-3 font-semibold">Collection progress</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.packageSummaries.map((item) => {
                            const percentagePaid = item.totalToPay > 0 ? (item.totalPaid / item.totalToPay) * 100 : 0;
                            const balanceDue = Math.max(item.totalToPay - item.totalPaid, 0);
                            return (
                              <tr key={item.name} className="border-b border-[#f2eef0] last:border-0 hover:bg-[#faf8f9] dark:border-border/60 dark:hover:bg-muted/20">
                                <td className="px-3 py-3">
                                  <div className="flex items-center gap-2.5">
                                    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-md ${percentagePaid >= 100 ? "bg-[#fff6e5] text-[#9a6200]" : "bg-[#f5e6eb] text-[#5c0120]"}`}>
                                      <Package className="h-4 w-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="max-w-56 truncate text-sm font-semibold text-[#1c191b] dark:text-foreground">{item.name}</p>
                                      <p className="text-[11px] text-[#9a9195]">{item.clients} client{item.clients !== 1 ? "s" : ""}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-3 py-3">
                                  <p className="text-sm font-semibold text-[#1c191b] dark:text-foreground"><ResponsiveCurrency amount={item.totalToPay} /></p>
                                  {(item.discountAmount > 0 || item.additionalAmount > 0) && (
                                    <p className="mt-1 text-[10px] text-[#6c6367]">
                                      {item.discountAmount > 0 && <>Discounts <span className="text-[#d94e1f]">-<ResponsiveCurrency amount={item.discountAmount} /></span></>}
                                      {item.discountAmount > 0 && item.additionalAmount > 0 && <span className="px-1">·</span>}
                                      {item.additionalAmount > 0 && <>Extras <span className="text-[#5c0120]">+<ResponsiveCurrency amount={item.additionalAmount} /></span></>}
                                    </p>
                                  )}
                                </td>
                                <td className="px-3 py-3 text-sm font-semibold text-[#9a6200]"><ResponsiveCurrency amount={item.totalPaid} /></td>
                                <td className={`px-3 py-3 text-sm font-semibold ${balanceDue > 0 ? "text-[#5c0120]" : "text-[#9a9195]"}`}>
                                  <ResponsiveCurrency amount={balanceDue} />
                                </td>
                                <td className="px-3 py-3">
                                  <div className="mb-1.5 flex justify-end text-[11px] font-semibold text-[#5c0120]">
                                    {percentagePaid >= 100 && <CircleCheckBig className="mr-1 h-3.5 w-3.5 text-[#9a6200]" />}
                                    {Math.min(Math.round(percentagePaid), 100)}%
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f2eef0] dark:bg-muted">
                                    <div
                                      className={`h-full rounded-full transition-all ${percentagePaid >= 100 ? "bg-[#ffbd58]" : "bg-[#5c0120]"}`}
                                      style={{ width: `${Math.min(percentagePaid, 100)}%` }}
                                    />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="space-y-2 sm:hidden">
                      {stats.packageSummaries.map((item) => {
                      const percentagePaid = item.totalToPay > 0 ? (item.totalPaid / item.totalToPay) * 100 : 0;
                      const balanceDue = Math.max(item.totalToPay - item.totalPaid, 0);
                      const hasDiscount = item.discountAmount > 0;
                      const hasAdditional = item.additionalAmount > 0;

                      return (
                        <details key={item.name} className="group overflow-hidden rounded-md border border-[#ebe6e8] bg-[#faf8f9] dark:border-border dark:bg-muted/20">
                          <summary className="list-none cursor-pointer space-y-2.5 p-3 [&::-webkit-details-marker]:hidden">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${percentagePaid >= 100 ? "bg-[#fff6e5] text-[#9a6200]" : "bg-[#f5e6eb] text-[#5c0120]"}`}>
                                  <Package className="h-4 w-4" />
                                </span>
                                <span className="truncate text-sm font-semibold text-[#1c191b] dark:text-foreground">{item.name}</span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className={`rounded-sm px-2 py-1 text-[11px] font-bold ${percentagePaid >= 100 ? "bg-[#fff6e5] text-[#9a6200]" : "bg-[#f5e6eb] text-[#5c0120]"}`}>
                                  {Math.min(Math.round(percentagePaid), 100)}%
                                </span>
                                <ChevronDown className="h-4 w-4 text-[#9a9195] transition-transform group-open:rotate-180" />
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#ebe6e8] dark:bg-muted">
                                <div className={`h-full rounded-full ${percentagePaid >= 100 ? "bg-[#ffbd58]" : "bg-[#5c0120]"}`} style={{ width: `${Math.min(percentagePaid, 100)}%` }} />
                              </div>
                              <span className="shrink-0 text-[10px] text-[#9a9195]">{item.clients} client{item.clients !== 1 ? "s" : ""}</span>
                            </div>
                          </summary>
                          <div className="space-y-2 border-t border-[#f2eef0] px-3 pb-3 pt-2.5 dark:border-border">
                            <div className="grid grid-cols-2 gap-2">
                              <div className="rounded-sm border border-[#ebe6e8] bg-white p-2 dark:border-border dark:bg-card">
                                <p className="text-[9px] font-semibold uppercase tracking-wide text-[#9a9195]">Total value</p>
                                <p className="mt-1 text-xs font-bold text-[#1c191b] dark:text-foreground"><ResponsiveCurrency amount={item.totalToPay} /></p>
                              </div>
                              <div className="rounded-sm border border-[#ebe6e8] bg-white p-2 dark:border-border dark:bg-card">
                                <p className="text-[9px] font-semibold uppercase tracking-wide text-[#9a9195]">Paid</p>
                                <p className="mt-1 text-xs font-bold text-[#9a6200]"><ResponsiveCurrency amount={item.totalPaid} /></p>
                              </div>
                              <div className="rounded-sm border border-[#ebe6e8] bg-white p-2 dark:border-border dark:bg-card">
                                <p className="text-[9px] font-semibold uppercase tracking-wide text-[#9a9195]">Balance</p>
                                <p className="mt-1 text-xs font-bold text-[#5c0120]"><ResponsiveCurrency amount={balanceDue} /></p>
                              </div>
                              <div className="rounded-sm border border-[#ebe6e8] bg-white p-2 dark:border-border dark:bg-card">
                                <p className="text-[9px] font-semibold uppercase tracking-wide text-[#9a9195]">Collection</p>
                                <p className="mt-1 text-xs font-bold text-[#5c0120]">{Math.min(Math.round(percentagePaid), 100)}%</p>
                              </div>
                            </div>
                            {(hasDiscount || hasAdditional) && (
                              <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 rounded-sm bg-white px-2.5 py-2 text-[10px] dark:bg-card">
                                {hasDiscount && <span className="text-[#6c6367]">Discounts <strong className="text-[#d94e1f]">-<ResponsiveCurrency amount={item.discountAmount} /></strong></span>}
                                {hasAdditional && <span className="text-[#6c6367]">Extras <strong className="text-[#5c0120]">+<ResponsiveCurrency amount={item.additionalAmount} /></strong></span>}
                              </div>
                            )}
                          </div>
                        </details>
                      );
                      })}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}

      {selectedPackageName && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setSelectedPackageName(null)}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <Card className="relative z-10 w-full max-w-2xl overflow-hidden border border-primary/10 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <CardHeader className="border-b bg-primary/5">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-base">{selectedPackageName} clients</CardTitle>
                <button
                  type="button"
                  onClick={() => setSelectedPackageName(null)}
                  className="rounded-md border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-[11px] font-medium text-primary hover:bg-primary/10"
                >
                  Close
                </button>
              </div>
            </CardHeader>
            <CardContent className="max-h-[75vh] overflow-y-auto p-4">
              {selectedPackageClients.length > 0 ? (
                <div className="space-y-2">
                  {selectedPackageClients.map((client) => (
                    <div key={client.clientName} className="rounded-md border border-border bg-background p-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-medium text-foreground">{client.clientName}</p>
                        <span className="font-semibold text-primary">
                          Paid: <ResponsiveCurrency amount={client.paid} />
                        </span>
                      </div>
                      <p className={`mt-1 text-xs ${client.balance > 0 ? 'text-destructive' : 'text-primary'}`}>
                        Balance: <ResponsiveCurrency amount={client.balance} />
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No clients recorded for this package.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      </div>
    </AdminLayout>
  );
}

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(' ');
}