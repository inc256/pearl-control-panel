import { useEffect, useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/auth/useAuth";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ChevronDown, ChevronUp, ImagePlus, Loader2, Plus, Printer, Save, ShieldCheck, Trash2 } from "lucide-react";
import { PearlDocumentFooter, PearlDocumentHeader, PearlDocumentWatermark } from "@/components/print/PearlDocumentBranding";

type Identity = {
  brand_name: string; primary_color: string; secondary_color: string; tertiary_color: string;
  primary_logo: string; secondary_logo: string; submark: string;
  primary_typeface: string; secondary_typeface: string; tertiary_typeface: string;
  primary_color_palette: string[]; secondary_color_palette: string[]; brand_rules: string[];
  slogan_motto: string; vision_mission: string; business_overview: string; business_objectives: string[];
  primary_audience: string[]; secondary_audience: string[]; competitors: string[]; opportunities: string[];
  strategies: string[]; challenges: string[]; weaknesses: string[]; brand_values: string[]; brand_personality: string[];
};

type ListIdentityField =
  | "brand_rules" | "business_objectives" | "brand_values" | "primary_audience" | "secondary_audience"
  | "competitors" | "opportunities" | "strategies" | "challenges" | "weaknesses" | "brand_personality";
type TextIdentityField =
  | "brand_name" | "primary_color" | "secondary_color" | "tertiary_color" | "primary_logo" | "secondary_logo"
  | "submark" | "primary_typeface" | "secondary_typeface" | "tertiary_typeface" | "slogan_motto"
  | "vision_mission" | "business_overview";

const EMPTY: Identity = {
  brand_name: "", primary_color: "#6b1d2b", secondary_color: "#b8925a", tertiary_color: "#f9f2f4",
  primary_logo: "", secondary_logo: "", submark: "", primary_typeface: "", secondary_typeface: "", tertiary_typeface: "",
  primary_color_palette: [], secondary_color_palette: [], brand_rules: [], slogan_motto: "", vision_mission: "",
  business_overview: "", business_objectives: [], primary_audience: [], secondary_audience: [], competitors: [],
  opportunities: [], strategies: [], challenges: [], weaknesses: [], brand_values: [], brand_personality: [],
};


export default function BrandIdentity() {
  const { toast } = useToast();
  const [identity, setIdentity] = useState<Identity>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const update = <K extends keyof Identity>(key: K, value: Identity[K]) => {
    setIdentity(current => ({ ...current, [key]: value }));
    setIsDirty(true);
  };

  useEffect(() => {
    document.title = "Brand Identity — Pearl Admin";
    void (async () => {
      const { data, error } = await supabase.from("brand_identity").select("*").eq("id", 1).maybeSingle();
      if (error) toast({ title: "Unable to load brand identity", description: error.message, variant: "destructive" });
      else if (data) setIdentity(current => ({ ...current, ...data }));
      setIsDirty(false);
      setLoading(false);
    })();
  }, [toast]);

  const uploadLogo = async (field: "primary_logo" | "secondary_logo" | "submark", file?: File) => {
    if (!file) return;
    setUploading(field);
    try {
      const path = `${field}-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, "-")}`;
      const { error } = await supabase.storage.from("brand-assets").upload(path, file, { upsert: true, cacheControl: "3600" });
      if (error) throw error;
      const { data } = supabase.storage.from("brand-assets").getPublicUrl(path);
      update(field, data.publicUrl);
      toast({ title: "Asset uploaded" });
    } catch (error) {
      toast({ title: "Unable to upload asset", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const cleanedIdentity = {
        ...identity,
        primary_color_palette: identity.primary_color_palette.filter(Boolean).map(value => value.trim()).filter(Boolean),
        secondary_color_palette: identity.secondary_color_palette.filter(Boolean).map(value => value.trim()).filter(Boolean),
        brand_rules: identity.brand_rules.map(value => value.trim()).filter(Boolean),
        business_objectives: identity.business_objectives.map(value => value.trim()).filter(Boolean),
        brand_values: identity.brand_values.map(value => value.trim()).filter(Boolean),
        primary_audience: identity.primary_audience.map(value => value.trim()).filter(Boolean),
        secondary_audience: identity.secondary_audience.map(value => value.trim()).filter(Boolean),
        competitors: identity.competitors.map(value => value.trim()).filter(Boolean),
        opportunities: identity.opportunities.map(value => value.trim()).filter(Boolean),
        strategies: identity.strategies.map(value => value.trim()).filter(Boolean),
        challenges: identity.challenges.map(value => value.trim()).filter(Boolean),
        weaknesses: identity.weaknesses.map(value => value.trim()).filter(Boolean),
        brand_personality: identity.brand_personality.map(value => value.trim()).filter(Boolean),
      };
      const { error } = await supabase.from("brand_identity").upsert({ ...cleanedIdentity, id: 1, updated_by: userData.user?.id, updated_at: new Date().toISOString() });
      if (error) throw error;
      setIsDirty(false);
      toast({ title: "Brand identity saved" });
    } catch (error) {
      toast({ title: "Unable to save brand identity", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const textField = (label: string, key: TextIdentityField, multiline = false, placeholder = "") => (
    <div className="space-y-2">
      <Label htmlFor={`brand-field-${key}`}>{label}</Label>
      {multiline
        ? <Textarea id={`brand-field-${key}`} rows={4} value={String(identity[key] || "")} onChange={event => update(key, event.target.value)} placeholder={placeholder} />
        : <Input id={`brand-field-${key}`} value={String(identity[key] || "")} onChange={event => update(key, event.target.value)} placeholder={placeholder} />}
    </div>
  );

  const listField = (label: string, key: ListIdentityField, placeholder: string) => {
    const items = identity[key].length ? identity[key] : [""];
    const changeItem = (index: number, value: string) => update(key, items.map((item, itemIndex) => itemIndex === index ? value : item));
    const removeItem = (index: number) => update(key, items.filter((_, itemIndex) => itemIndex !== index));
    return (
      <div className="space-y-2">
        <Label htmlFor={`brand-list-${key}-0`}>{label}</Label>
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={`${key}-${index}`} className="flex gap-2">
              <Input id={`brand-list-${key}-${index}`} aria-label={`${label} ${index + 1}`} value={item} onChange={event => changeItem(index, event.target.value)} placeholder={`${placeholder} ${index + 1}`} />
              <Button type="button" variant="outline" size="icon" onClick={() => removeItem(index)} aria-label={`Remove ${label} ${index + 1}`} disabled={items.length === 1 && index === 0 && !item}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => update(key, [...identity[key], ""])}><Plus className="mr-2 h-4 w-4" />Add {label.toLowerCase()}</Button>
      </div>
    );
  };

  const paletteField = (label: string, key: "primary_color_palette" | "secondary_color_palette") => {
    const colors = identity[key].length ? identity[key] : [identity.primary_color];
    const setColors = (next: string[]) => update(key, next.filter((color, index, all) => color.trim() && all.indexOf(color) === index));
    const moveColor = (index: number, direction: -1 | 1) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= colors.length) return;
      const next = [...colors];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      setColors(next);
    };
    return (
      <div className="space-y-2">
        <Label htmlFor={`brand-palette-${key}-hex-0`}>{label}</Label>
        <div className="space-y-2">
          {colors.map((color, index) => (
            <div key={`${key}-${index}`} className="grid grid-cols-[48px_minmax(0,1fr)_36px] gap-2 rounded-lg border bg-background p-2 sm:grid-cols-[48px_minmax(0,1fr)_36px_36px_36px]">
              <input type="color" aria-label={`${label} ${index + 1}`} value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#000000"} onChange={event => setColors(colors.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} className="h-10 w-12 cursor-pointer rounded border bg-background p-1" />
              <Input id={`brand-palette-${key}-hex-${index}`} aria-label={`${label} hex value ${index + 1}`} value={color} onChange={event => setColors(colors.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} placeholder="#6b1d2b" />
              <Button type="button" variant="outline" size="icon" className="col-start-1 sm:col-start-auto" onClick={() => moveColor(index, -1)} disabled={index === 0} aria-label={`Move ${label} ${index + 1} up`}><ChevronUp className="h-4 w-4" /></Button>
              <Button type="button" variant="outline" size="icon" onClick={() => moveColor(index, 1)} disabled={index === colors.length - 1} aria-label={`Move ${label} ${index + 1} down`}><ChevronDown className="h-4 w-4" /></Button>
              <Button type="button" variant="outline" size="icon" className="text-destructive hover:text-destructive" onClick={() => setColors(colors.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${label} ${index + 1}`}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => update(key, [...colors, ""])}><Plus className="mr-2 h-4 w-4" />Add palette colour</Button>
      </div>
    );
  };

  const LogoField = ({
    label,
    description,
    field,
  }: {
    label: string;
    description: string;
    field: "primary_logo" | "secondary_logo" | "submark";
  }) => (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-border/70 bg-background p-3">
      <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-md bg-muted/40">
        {identity[field]
          ? <img src={identity[field]} alt={`${label} preview`} className="h-full w-full bg-white object-contain p-2" />
          : <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Preview</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
        <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <ImagePlus className="h-3.5 w-3.5 text-primary" />
          {identity[field] ? "Replace file" : "Choose file"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/svg+xml,image/webp"
            className="sr-only"
            id={`brand-logo-${field}`}
            aria-label={`${identity[field] ? "Replace" : "Upload"} ${label}`}
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              void uploadLogo(field, file);
            }}
          />
        </label>
        {uploading === field && <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />Uploading…</p>}
      </div>
    </div>
  );

  const printText = (label: string, value: string) => (
    <div className="break-inside-avoid">
      <h3 className="mb-1 text-[13px] font-semibold text-[#6b1d2b]">{label}</h3>
      <p className="whitespace-pre-wrap text-[12px] leading-relaxed">{value || "Not specified"}</p>
    </div>
  );
  const printList = (label: string, values: string[]) => (
    <div className="break-inside-avoid">
      <h3 className="mb-1 text-[13px] font-semibold text-[#6b1d2b]">{label}</h3>
      {values.length
        ? <ul className="list-disc space-y-0.5 pl-5 text-[12px] leading-relaxed">{values.map((value, index) => <li key={`${label}-${index}`}>{value}</li>)}</ul>
        : <p className="text-[12px] italic text-[#6f5a5e]">Not specified</p>}
    </div>
  );
  const printPalette = (label: string, colors: string[]) => (
    <div className="break-inside-avoid">
      <h3 className="mb-1 text-[13px] font-semibold text-[#6b1d2b]">{label}</h3>
      {colors.length
        ? <div className="flex flex-wrap gap-2">{colors.map((color, index) => (
          <div key={`${color}-${index}`} className="flex items-center gap-1.5 rounded border border-[#d8c8cb] px-2 py-1 text-[11px]">
            <span className="h-4 w-4 rounded-full border border-[#9a8589]" style={{ backgroundColor: color }} />
            {color}
          </div>
        ))}</div>
        : <p className="text-[12px] italic text-[#6f5a5e]">Not specified</p>}
    </div>
  );

  if (loading) return <AdminLayout title="Brand Identity"><div className="flex justify-center py-20"><Loader2 className="h-7 w-7 animate-spin" /></div></AdminLayout>;

  return (
    <>
    <AdminLayout title="Brand Identity" description="Define and maintain the Pearl Hijja visual and strategic brand">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Brand profile</p>
            <p className="mt-1 text-xs text-muted-foreground">Manage the identity shared across Pearl materials.</p>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <Button type="button" variant="outline" onClick={() => window.print()} aria-label="Print or save brand profile as PDF" className="shrink-0">
              <Printer className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Print / Save PDF</span>
            </Button>
            <Badge
              variant="outline"
              role="status"
              aria-live="polite"
              className={isDirty ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300" : "border-border bg-muted/40 text-muted-foreground"}
            >
              {isDirty ? "Unsaved changes" : "Saved"}
            </Badge>
            <Button onClick={save} disabled={saving || !isDirty} className="shrink-0 rounded-md">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              {saving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>

        <section aria-label="Current brand summary" className="flex flex-col gap-4 rounded-lg border border-[#5C0120] bg-[#5C0120] p-4 text-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {identity.primary_logo
              ? <img src={identity.primary_logo} alt="" className="h-14 w-14 shrink-0 rounded-md border border-white/30 bg-white object-contain p-1.5" />
              : <div className="grid h-14 w-14 shrink-0 place-items-center rounded-md border border-white/30 bg-white/10 text-xs font-medium text-white/75">Logo</div>}
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-white/75">Current identity</p>
              <p className="mt-0.5 truncate text-base font-semibold">{identity.brand_name || "Brand name not set"}</p>
              <p className="mt-0.5 truncate text-xs text-white/75">{identity.slogan_motto || "Add a slogan in Identity."}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 sm:justify-end">
            <span className="text-xs font-medium text-white/75">Core colours</span>
            <div className="flex gap-1.5">
              {[identity.primary_color, identity.secondary_color, identity.tertiary_color].map((color, index) => (
                <span
                  key={`${color}-${index}`}
                  className="h-6 w-6 rounded-full border-2 border-white shadow-sm"
                  style={{ backgroundColor: color }}
                  aria-label={`Brand colour ${index + 1}: ${color}`}
                  title={color}
                />
              ))}
            </div>
          </div>
        </section>

        <Tabs defaultValue="identity" className="space-y-4">
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:mx-0 sm:overflow-visible sm:px-0">
            <TabsList aria-label="Brand sections" className="h-auto w-max min-w-full justify-start gap-1 rounded-lg border border-border/70 bg-muted/30 p-1 sm:grid sm:w-full sm:min-w-0 sm:grid-cols-5">
              <TabsTrigger value="identity" className="rounded-md px-3 py-2.5 text-xs sm:text-sm">Identity</TabsTrigger>
              <TabsTrigger value="typography" className="rounded-md px-3 py-2.5 text-xs sm:text-sm">Typography & colour</TabsTrigger>
              <TabsTrigger value="purpose" className="rounded-md px-3 py-2.5 text-xs sm:text-sm">Purpose</TabsTrigger>
              <TabsTrigger value="audience" className="rounded-md px-3 py-2.5 text-xs sm:text-sm">Audience</TabsTrigger>
              <TabsTrigger value="strategy" className="rounded-md px-3 py-2.5 text-xs sm:text-sm">Strategy</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="identity" className="mt-0">
            <Card className="overflow-hidden border-border/70 shadow-sm">
              <CardHeader className="border-b bg-muted/20 px-4 py-4 sm:px-6">
                <CardTitle>Identity</CardTitle>
                <CardDescription>Set the name, logo assets and signature colours used across your brand.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 p-4 sm:p-6">
              {textField("Brand name", "brand_name")}
              <div className="grid gap-4 sm:grid-cols-3">
                {([['Primary color', 'primary_color'], ['Secondary color', 'secondary_color'], ['Tertiary color', 'tertiary_color']] as const).map(([label, key]) => (
                  <div key={key} className="space-y-2">
                    <Label htmlFor={`brand-color-${key}-hex`}>{label}</Label>
                    <div className="flex gap-2">
                      <input aria-label={label} type="color" value={identity[key]} onChange={event => update(key, event.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-md border bg-background p-1" />
                      <Input id={`brand-color-${key}-hex`} aria-label={`${label} hex value`} value={identity[key]} onChange={event => update(key, event.target.value)} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-medium">Logo files</p>
                  <p className="mt-1 text-xs text-muted-foreground">SVG or transparent PNG recommended. JPG and WebP are also supported.</p>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <LogoField label="Primary logo" description="Main brand mark" field="primary_logo" />
                  <LogoField label="Secondary logo" description="Alternate logo lockup" field="secondary_logo" />
                  <LogoField label="Submark" description="Compact mark for small spaces" field="submark" />
                </div>
              </div>
              {textField("Brand slogan / motto", "slogan_motto")}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="typography" className="mt-0">
            <Card className="overflow-hidden border-border/70 shadow-sm">
              <CardHeader className="border-b bg-muted/20 px-4 py-4 sm:px-6">
                <CardTitle>Typography & colour system</CardTitle>
                <CardDescription>Set the typefaces, supporting palettes and practical brand rules.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 p-4 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-3">
                {textField("Primary typeface", "primary_typeface")}
                {textField("Secondary typeface", "secondary_typeface")}
                {textField("Tertiary typeface", "tertiary_typeface")}
              </div>
              <div className="grid gap-5 lg:grid-cols-2">
                {paletteField("Primary colour palette", "primary_color_palette")}
                {paletteField("Secondary colour palette", "secondary_color_palette")}
              </div>
              {listField("Brand rules", "brand_rules", "Brand rule")}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="purpose" className="mt-0">
            <Card className="overflow-hidden border-border/70 shadow-sm">
              <CardHeader className="border-b bg-muted/20 px-4 py-4 sm:px-6">
                <CardTitle>Purpose & direction</CardTitle>
                <CardDescription>Document why the brand exists and what it is working toward.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 p-4 sm:p-6">
              {textField("Brand vision / mission", "vision_mission", true)}
              {textField("Business overview", "business_overview", true)}
              {listField("Business objectives", "business_objectives", "Business objective")}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="audience" className="mt-0">
            <Card className="overflow-hidden border-border/70 shadow-sm">
              <CardHeader className="border-b bg-muted/20 px-4 py-4 sm:px-6">
                <CardTitle>Audience & market</CardTitle>
                <CardDescription>Describe who you serve and the market you operate in.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 p-4 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                {listField("Primary audience", "primary_audience", "Audience group")}
                {listField("Secondary audience", "secondary_audience", "Audience group")}
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                {listField("Competitors", "competitors", "Competitor")}
                {listField("Opportunities", "opportunities", "Opportunity")}
              </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="strategy" className="mt-0">
            <Card className="overflow-hidden border-border/70 shadow-sm">
              <CardHeader className="border-b bg-muted/20 px-4 py-4 sm:px-6">
                <CardTitle>Strategy & brand character</CardTitle>
                <CardDescription>Capture strategic priorities, challenges and the traits that shape customer interactions.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-5 p-4 md:grid-cols-2 sm:p-6">
              {listField("Strategies", "strategies", "Strategy")}
              {listField("Challenges", "challenges", "Challenge")}
              {listField("Weaknesses", "weaknesses", "Weakness")}
              <div className="rounded-xl border bg-muted/10 p-3">
                <ShieldCheck className="mb-3 h-5 w-5 text-primary" />
                {listField("Brand values", "brand_values", "Brand value")}
              </div>
              <div className="md:col-span-2">{listField("Brand personality", "brand_personality", "Personality trait")}</div>
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>
      </div>
    </AdminLayout>
    <div id="brand-identity-print" className="hidden text-[#2b1a1e]">
      <style>{`
        @page { size: A4; margin: 0; }
        @media print {
          body * { visibility: hidden !important; }
          #brand-identity-print, #brand-identity-print * { visibility: visible !important; }
          #brand-identity-print { display: block !important; position: absolute; left: 0; top: 0; width: 210mm; background: white; }
          .brand-print-header { position: fixed; top: 14mm; left: 18mm; right: 18mm; }
          .brand-print-watermark { position: fixed; }
          .brand-print-content { padding: 52mm 18mm 30mm; }
          .brand-print-footer { position: fixed; bottom: 14mm; left: 18mm; right: 18mm; }
          .brand-print-footer footer { position: static !important; width: 100%; }
          .brand-print-section { margin-bottom: 7mm; }
        }
      `}</style>
      <div className="brand-print-header"><PearlDocumentHeader /></div>
      <PearlDocumentWatermark className="brand-print-watermark" />
      <main className="brand-print-content relative z-10 space-y-5">
        <header className="mb-5 border-b border-[#d8c8cb] pb-3">
          <h1 className="text-2xl font-bold text-[#6b1d2b]">{identity.brand_name || "Brand identity"}</h1>
          {identity.slogan_motto && <p className="mt-1 text-sm italic text-[#6f5a5e]">{identity.slogan_motto}</p>}
        </header>
        <section className="brand-print-section space-y-3">
          <h2 className="border-b border-[#d8c8cb] pb-1 text-lg font-bold text-[#6b1d2b]">Identity</h2>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Primary logo", identity.primary_logo],
              ["Secondary logo", identity.secondary_logo],
              ["Submark", identity.submark],
            ].map(([label, src]) => (
              <div key={label} className="break-inside-avoid rounded border border-[#d8c8cb] p-2 text-center">
                <p className="mb-2 text-[11px] font-semibold">{label}</p>
                {src ? <img src={src} alt={label} className="mx-auto h-20 max-w-full object-contain" /> : <p className="py-7 text-[11px] italic text-[#6f5a5e]">Not specified</p>}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Primary colour", identity.primary_color],
              ["Secondary colour", identity.secondary_color],
              ["Tertiary colour", identity.tertiary_color],
            ].map(([label, color]) => (
              <div key={label} className="flex items-center gap-2 rounded border border-[#d8c8cb] p-2 text-[11px]">
                <span className="h-6 w-6 rounded-full border border-[#9a8589]" style={{ backgroundColor: color }} />{label}: {color}
              </div>
            ))}
          </div>
          {printText("Brand slogan / motto", identity.slogan_motto)}
        </section>
        <section className="brand-print-section space-y-3">
          <h2 className="border-b border-[#d8c8cb] pb-1 text-lg font-bold text-[#6b1d2b]">Typography & colour system</h2>
          {printText("Primary typeface", identity.primary_typeface)}
          {printText("Secondary typeface", identity.secondary_typeface)}
          {printText("Tertiary typeface", identity.tertiary_typeface)}
          {printPalette("Primary colour palette", identity.primary_color_palette)}
          {printPalette("Secondary colour palette", identity.secondary_color_palette)}
          {printList("Brand rules", identity.brand_rules)}
        </section>
        <section className="brand-print-section space-y-3">
          <h2 className="border-b border-[#d8c8cb] pb-1 text-lg font-bold text-[#6b1d2b]">Purpose & direction</h2>
          {printText("Brand vision / mission", identity.vision_mission)}
          {printText("Business overview", identity.business_overview)}
          {printList("Business objectives", identity.business_objectives)}
        </section>
        <section className="brand-print-section space-y-3">
          <h2 className="border-b border-[#d8c8cb] pb-1 text-lg font-bold text-[#6b1d2b]">Audience & market</h2>
          {printList("Primary audience", identity.primary_audience)}
          {printList("Secondary audience", identity.secondary_audience)}
          {printList("Competitors", identity.competitors)}
          {printList("Opportunities", identity.opportunities)}
        </section>
        <section className="brand-print-section space-y-3">
          <h2 className="border-b border-[#d8c8cb] pb-1 text-lg font-bold text-[#6b1d2b]">Strategy & brand character</h2>
          {printList("Strategies", identity.strategies)}
          {printList("Challenges", identity.challenges)}
          {printList("Weaknesses", identity.weaknesses)}
          {printList("Brand values", identity.brand_values)}
          {printList("Brand personality", identity.brand_personality)}
        </section>
      </main>
      <div className="brand-print-footer"><PearlDocumentFooter pageIndex={0} pageCount={1} showPageNumber={false} /></div>
    </div>
    </>
  );
}
