const compactCurrencyFormatter = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

interface ResponsiveCurrencyProps {
  amount: number;
  prefix?: string;
}

export function ResponsiveCurrency({ amount, prefix = "UGX" }: ResponsiveCurrencyProps) {
  const formattedPrefix = prefix ? `${prefix} ` : "";

  return (
    <>
      <span className="sm:hidden">
        {formattedPrefix}{compactCurrencyFormatter.format(amount)}
      </span>
      <span className="hidden sm:inline">
        {formattedPrefix}{amount.toLocaleString()}
      </span>
    </>
  );
}
