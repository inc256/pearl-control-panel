import { useCallback, useEffect, useRef, useState } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, Download, Eye, FileText, Loader2, Plus, Printer, Save, TextCursorInput, Trash2 } from "lucide-react";
import { insertTextField } from "@/lib/documentFields";
import { prepareDocumentPageClone } from "@/lib/documentExport";
import { renderDocumentLines } from "@/lib/documentMarkdown";
import { PearlDocumentFooter, PearlDocumentHeader, PearlDocumentWatermark } from "@/components/print/PearlDocumentBranding";
import {
  calculatePageLineCapacity,
  paginateDocumentText,
  resolveDocumentLineHeight,
  type PageCapacities,
} from "@/lib/documentPagination";

const paginateContent = (
  text: string,
  fontSize: number,
  capacities: PageCapacities,
  letterSpacing: number,
) => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to measure document text for pagination.");
  context.font = `${fontSize}px ui-serif, Georgia, Cambria, "Times New Roman", Times, serif`;
  const availableWidth = 794 - 68 * 2;
  const letterSpacingPx = fontSize * letterSpacing;

  return paginateDocumentText(
    text,
    capacities,
    availableWidth,
    (sample) => context.measureText(sample).width + Math.max(0, Array.from(sample).length - 1) * letterSpacingPx,
  );
};

interface DocumentRow {
  id: string;
  title: string;
  reference: string;
  writer_name: string;
  writer_title: string;
  second_party_signature: boolean;
  second_party_name: string;
  second_party_title: string;
  document_date: string;
  content: string;
  updated_at: string;
}

interface StarterTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  title: string;
  content: string;
  secondPartySignature: boolean;
}

const starterTemplates: StarterTemplate[] = [
  {
    id: "blank",
    name: "Blank document",
    category: "Start fresh",
    description: "A clean page for your own writing or pasted content.",
    title: "",
    content: "",
    secondPartySignature: false,
  },
  {
    id: "mou",
    name: "Memorandum of Understanding",
    category: "Agreement",
    description: "A structured starting point for a shared understanding.",
    title: "Memorandum of Understanding",
    content: `MEMORANDUM OF UNDERSTANDING

This Memorandum of Understanding ("MOU") is made on the effective date below between the Company and the Shareholder.

1. PURPOSE
The parties intend to work together toward the following purpose:
____________________________________________________________________

2. SCOPE AND RESPONSIBILITIES
Company responsibilities: __________________________________________
Shareholder responsibilities: ______________________________________

3. TERM AND REVIEW
Effective date: __________________________
Review or end date: _______________________

4. AMENDMENTS
Any changes to this MOU should be agreed in writing by both parties.

5. ACKNOWLEDGEMENT
The parties confirm their understanding by signing below.`,
    secondPartySignature: true,
  },
  {
    id: "report",
    name: "Business report",
    category: "Report",
    description: "Organize findings, outcomes, and recommended next steps.",
    title: "Business Report",
    content: `BUSINESS REPORT

Reporting period: _________________________
Prepared for: _____________________________

1. EXECUTIVE SUMMARY
Summarize the purpose, key findings, and main outcome.

2. BACKGROUND
Provide the context and relevant information.

3. FINDINGS
Describe the results, observations, or analysis.

4. RECOMMENDATIONS
List recommended actions and owners.

5. NEXT STEPS
Set out the next steps, responsible parties, and target dates.`,
    secondPartySignature: false,
  },
  {
    id: "letter",
    name: "Formal letter",
    category: "Correspondence",
    description: "A polished business letter with recipient details.",
    title: "Formal Letter",
    content: `Recipient name: ________________________
Recipient title / organization: __________
Address: ________________________________

Dear ________________________________,

Write your message here.

Yours sincerely,

Your name: ______________________________
Your position: ___________________________`,
    secondPartySignature: false,
  },
];

export default function DocumentProcessing() {
  const { toast } = useToast();
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [documentId, setDocumentId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [reference, setReference] = useState(`PHU/${new Date().getFullYear()}/001`);
  const [writerName, setWriterName] = useState("");
  const [writerTitle, setWriterTitle] = useState("");
  const [secondPartySignature, setSecondPartySignature] = useState(false);
  const [secondPartyName, setSecondPartyName] = useState("");
  const [secondPartyTitle, setSecondPartyTitle] = useState("");
  const [documentDate, setDocumentDate] = useState("");
  const [content, setContent] = useState("");
  const [studioStep, setStudioStep] = useState<"start" | "editor">("start");
  const [mobilePanel, setMobilePanel] = useState<"edit" | "preview">("edit");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pdfExportProgress, setPdfExportProgress] = useState<{
    phase: "preparing" | "rendering" | "finalizing";
    completedPages: number;
    totalPages: number;
  } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const pageBodyRefs = useRef<Array<HTMLDivElement | null>>([]);
  const pageFooterRefs = useRef<Array<HTMLElement | null>>([]);
  const pageSignatureRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [fitPreviewScale, setFitPreviewScale] = useState(0.8);
  const [previewZoom, setPreviewZoom] = useState("fit");
  const previewScale = previewZoom === "fit" ? fitPreviewScale : Number(previewZoom) / 100;
  const [lineSpacing, setLineSpacing] = useState(1.6);
  const [letterSpacing, setLetterSpacing] = useState(0);
  const contentFontSize = content.length > 2200 ? 13 : content.length > 1400 ? 14 : 15;
  const [pageCapacities, setPageCapacities] = useState<PageCapacities>({
    first: 25,
    middle: 29,
    last: 22,
    single: 22,
  });
  const contentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const contentSelectionRef = useRef<{ start: number; end: number } | null>(null);
  const contentPages = paginateContent(content, contentFontSize, pageCapacities, letterSpacing);
  const pageCount = contentPages.length;
  const showGeneratedSignatures = Boolean(writerName.trim() || writerTitle.trim() || secondPartySignature);

  const rememberContentSelection = (textarea: HTMLTextAreaElement) => {
    contentSelectionRef.current = {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
    };
  };

  const fetchDocuments = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("processed_documents")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      setDocuments((data || []).map((document) => ({
        id: document.id,
        title: document.title || "",
        reference: document.reference || "",
        writer_name: document.writer_name || "",
        writer_title: document.writer_title || "",
        second_party_signature: document.second_party_signature || false,
        second_party_name: document.second_party_name || "",
        second_party_title: document.second_party_title || "",
        document_date: document.document_date || "",
        content: document.content || "",
        updated_at: document.updated_at || new Date().toISOString(),
      })) as DocumentRow[]);
    } catch (error) {
      toast({ title: "Unable to load documents", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    document.title = "Document Processing — Pearl Admin";
    fetchDocuments();
  }, [fetchDocuments]);

  useEffect(() => {
    const container = previewContainerRef.current;
    if (!container) return;
    const updateScale = () => setFitPreviewScale(Math.min(1, Math.max(0.28, (container.clientWidth - 32) / 794)));
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const measureCapacities = () => {
      const getCapacity = (pageIndex: number) => {
        const body = pageBodyRefs.current[pageIndex];
        const footer = pageFooterRefs.current[pageIndex];
        if (!body || !footer) return null;

        const text = body.firstElementChild;
        if (!(text instanceof HTMLElement)) return null;
        const textStyle = window.getComputedStyle(text);
        const fontSize = Number.parseFloat(textStyle.fontSize);
        if (!Number.isFinite(fontSize) || fontSize <= 0) return null;
        const lineHeight = resolveDocumentLineHeight(textStyle.lineHeight, fontSize);
        const bodyTop = body.getBoundingClientRect().top;
        const footerTop = footer.getBoundingClientRect().top;
        const signature = pageSignatureRefs.current[pageIndex];
        const signatureMarginTop = signature
          ? Number.parseFloat(window.getComputedStyle(signature).marginTop)
          : 0;
        const signatureSpace = (signature?.getBoundingClientRect().height ?? 0) +
          (Number.isFinite(signatureMarginTop) ? signatureMarginTop * previewScale : 0);
        const availableHeight = (footerTop - bodyTop - signatureSpace) / previewScale;
        return calculatePageLineCapacity(availableHeight, lineHeight);
      };

      const firstCapacity = getCapacity(0);
      const middleCapacity = pageCount > 2
        ? getCapacity(1)
        : firstCapacity === null ? null : firstCapacity + 3;
      const lastCapacity = getCapacity(pageCount - 1);
      if (firstCapacity === null || middleCapacity === null || lastCapacity === null) return;
      if (![firstCapacity, middleCapacity, lastCapacity].every(Number.isFinite)) return;

      const nextCapacities = {
        first: firstCapacity,
        middle: middleCapacity,
        last: lastCapacity,
        single: pageCount === 1 ? lastCapacity : firstCapacity,
      };
      setPageCapacities((current) =>
        current.first === nextCapacities.first &&
        current.middle === nextCapacities.middle &&
        current.last === nextCapacities.last &&
        current.single === nextCapacities.single
          ? current
          : nextCapacities,
      );
    };

    measureCapacities();
    const observer = new ResizeObserver(measureCapacities);
    pageBodyRefs.current.forEach((element) => { if (element) observer.observe(element); });
    pageFooterRefs.current.forEach((element) => { if (element) observer.observe(element); });
    pageSignatureRefs.current.forEach((element) => { if (element) observer.observe(element); });
    return () => observer.disconnect();
  }, [pageCount, previewScale, mobilePanel, title, reference, documentDate, writerName, writerTitle, secondPartySignature, secondPartyName, secondPartyTitle, contentFontSize, lineSpacing, letterSpacing]);

  const newDocument = () => {
    const year = new Date().getFullYear();
    contentSelectionRef.current = null;
    setDocumentId(null);
    setTitle("");
    setReference(`PHU/${year}/${String(documents.length + 1).padStart(3, "0")}`);
    setWriterName("");
    setWriterTitle("");
    setSecondPartySignature(false);
    setSecondPartyName("");
    setSecondPartyTitle("");
    setDocumentDate("");
    setContent("");
    setStudioStep("start");
  };

  const applyStarterTemplate = (template: StarterTemplate) => {
    if ((documentId || title.trim() || content.trim()) && !window.confirm("Replace the current document with this template?")) {
      return;
    }

    if (documentId) {
      const year = new Date().getFullYear();
      setReference(`PHU/${year}/${String(documents.length + 1).padStart(3, "0")}`);
    }
    setDocumentDate("");
    contentSelectionRef.current = null;
    setDocumentId(null);
    setTitle(template.title);
    setSecondPartySignature(template.secondPartySignature);
    setSecondPartyName("");
    setSecondPartyTitle("");
    setContent(template.content);
    setStudioStep("editor");
    requestAnimationFrame(() => {
      const textarea = contentTextareaRef.current;
      if (!textarea) return;
      textarea.focus();
      const blankStart = template.content.indexOf("________");
      const blankLength = blankStart < 0
        ? 0
        : template.content.slice(blankStart).match(/^_+/)?.[0].length ?? 0;
      if (blankStart >= 0 && blankLength > 0) {
        textarea.setSelectionRange(blankStart, blankStart + blankLength);
      }
      rememberContentSelection(textarea);
    });
  };

  const openDocument = (item: DocumentRow) => {
    contentSelectionRef.current = null;
    setDocumentId(item.id);
    setTitle(item.title || "");
    setReference(item.reference || "");
    setWriterName(item.writer_name || "");
    setWriterTitle(item.writer_title || "");
    setSecondPartySignature(item.second_party_signature);
    setSecondPartyName(item.second_party_name);
    setSecondPartyTitle(item.second_party_title);
    setDocumentDate(item.document_date || "");
    setContent(item.content || "");
    setStudioStep("editor");
  };

  const addTextField = () => {
    const textarea = contentTextareaRef.current;
    const previousSelection = textarea && document.activeElement === textarea
      ? { start: textarea.selectionStart, end: textarea.selectionEnd }
      : contentSelectionRef.current;
    const selectionStart = previousSelection?.start ?? content.length;
    const selectionEnd = previousSelection?.end ?? selectionStart;
    const label = window.prompt("Text field label", "Answer");
    if (label === null) return;

    const insertion = insertTextField(content, selectionStart, selectionEnd, label);
    if (!insertion) {
      toast({ title: "Text field label required", variant: "destructive" });
      return;
    }

    setContent(insertion.content);
    requestAnimationFrame(() => {
      const currentTextarea = contentTextareaRef.current;
      currentTextarea?.focus();
      currentTextarea?.setSelectionRange(insertion.selectionStart, insertion.selectionEnd);
      if (currentTextarea) rememberContentSelection(currentTextarea);
    });
  };

  const saveDocument = async () => {
    if (!title.trim()) {
      toast({ title: "Document title required", variant: "destructive" });
      return;
    }
    if (!content.trim()) {
      toast({ title: "Document content required", variant: "destructive" });
      return;
    }

    try {
      setSaving(true);
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      let saved: DocumentRow[] | null = null;

      if (documentId) {
        const payload = { title: title.trim(), reference: reference.trim(), writer_name: writerName.trim(), writer_title: writerTitle.trim(), second_party_signature: secondPartySignature, second_party_name: secondPartyName.trim(), second_party_title: secondPartyTitle.trim(), document_date: documentDate || null, content, updated_at: new Date().toISOString() };
        let result = await supabase.from("processed_documents").update(payload).eq("id", documentId).select("id,title,reference,writer_name,writer_title,second_party_signature,second_party_name,second_party_title,document_date,content,updated_at");
        if (result.error && documentDate && /document_date/i.test(result.error.message || "")) {
          const { document_date: _documentDate, ...legacyPayload } = payload;
          result = await supabase.from("processed_documents").update(legacyPayload).eq("id", documentId).select("id,title,reference,writer_name,writer_title,second_party_signature,second_party_name,second_party_title,content,updated_at");
        }
        if (result.error) throw result.error;
        saved = result.data;
      } else {
        const payload = { title: title.trim(), reference: reference.trim(), writer_name: writerName.trim(), writer_title: writerTitle.trim(), second_party_signature: secondPartySignature, second_party_name: secondPartyName.trim(), second_party_title: secondPartyTitle.trim(), document_date: documentDate || null, content, created_by: userData.user?.id };
        let result = await supabase.from("processed_documents").insert(payload).select("id,title,reference,writer_name,writer_title,second_party_signature,second_party_name,second_party_title,document_date,content,updated_at");
        if (result.error && documentDate && /document_date/i.test(result.error.message || "")) {
          const { document_date: _documentDate, ...legacyPayload } = payload;
          result = await supabase.from("processed_documents").insert(legacyPayload).select("id,title,reference,writer_name,writer_title,second_party_signature,second_party_name,second_party_title,content,updated_at");
        }
        if (result.error) throw result.error;
        saved = result.data;
      }

      if (saved?.[0]) setDocumentId(saved[0].id);
      await fetchDocuments();
      toast({ title: "Document saved" });
    } catch (error) {
      toast({ title: "Unable to save document", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const deleteDocument = async (id: string) => {
    if (!window.confirm("Delete this document?")) return;

    const removedDocument = documents.find((document) => document.id === id);
    setDeletingId(id);
    setDocuments((currentDocuments) => currentDocuments.filter((document) => document.id !== id));
    if (documentId === id) newDocument();

    try {
      const { error } = await supabase.from("processed_documents").delete().eq("id", id);
      if (error) throw error;
      toast({ title: "Document deleted" });
    } catch (error) {
      if (removedDocument) {
        setDocuments((currentDocuments) => [...currentDocuments, removedDocument].sort((a, b) => b.updated_at.localeCompare(a.updated_at)));
      }
      toast({ title: "Unable to delete document", description: error instanceof Error ? error.message : "Please try again", variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const downloadPdf = async () => {
    const pages = previewContainerRef.current?.querySelectorAll<HTMLElement>(".a4-preview-page");
    if (!pages?.length) {
      toast({ title: "Unable to download PDF", description: "The document preview is not ready.", variant: "destructive" });
      return;
    }

    try {
      setPdfExportProgress({ phase: "preparing", completedPages: 0, totalPages: pages.length });
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import("html2canvas"),
        import("jspdf"),
      ]);
      await document.fonts.ready;
      const images = Array.from(previewContainerRef.current?.querySelectorAll("img") || []);
      await Promise.all(images.map(async (image) => {
        if (image.complete) return;
        await new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        });
      }));
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      pdf.setProperties({
        title: title.trim() || "Pearl Hijja and Umrah Services document",
        subject: reference.trim() ? `Document reference: ${reference.trim()}` : "Pearl Hijja and Umrah Services document",
        author: writerName.trim() || "Pearl Hijja and Umrah Services",
        creator: "Pearl Hijja and Umrah Services Document Studio",
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      for (const [index, page] of Array.from(pages).entries()) {
        setPdfExportProgress({ phase: "rendering", completedPages: index, totalPages: pages.length });
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        const canvas = await html2canvas(page, {
          backgroundColor: "#ffffff",
          scale: 1.5,
          useCORS: true,
          logging: false,
          width: 794,
          height: 1123,
          windowWidth: 794,
          windowHeight: 1123,
          onclone: (clonedDocument) => prepareDocumentPageClone(clonedDocument, index),
        });
        if (index > 0) pdf.addPage();
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, pdfWidth, pdfHeight, undefined, "FAST");
        canvas.width = 0;
        canvas.height = 0;
        setPdfExportProgress({ phase: "rendering", completedPages: index + 1, totalPages: pages.length });
      }

      setPdfExportProgress({ phase: "finalizing", completedPages: pages.length, totalPages: pages.length });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      const fileName = (title.trim() || "document")
        .replace(/[^\w.-]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^[-.]|[-.]$/g, "");
      pdf.save(`${fileName || "document"}.pdf`);
      toast({ title: "PDF exported", description: `${pages.length} ${pages.length === 1 ? "page" : "pages"} saved successfully.` });
    } catch (error) {
      toast({
        title: "Unable to download PDF",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setPdfExportProgress(null);
    }
  };

  const renderPreviewPage = (pageIndex: number, pageContent: string) => {
    const bodyLineCapacity = pageCount === 1
      ? pageCapacities.single
      : pageIndex === 0
        ? pageCapacities.first
        : pageIndex === pageCount - 1
          ? pageCapacities.last
          : pageCapacities.middle;

    return (
    <div
      key={pageIndex}
      data-page-index={pageIndex}
      className="a4-preview-page relative shrink-0 overflow-hidden bg-white shadow-xl"
      style={{ width: 794 * previewScale, height: 1123 * previewScale }}
    >
      <article
        className="relative h-[1123px] overflow-hidden bg-white text-[#2b1a1e]"
        style={{
          width: 794,
          transform: `scale(${previewScale})`,
          transformOrigin: "top left",
        }}
      >
        <PearlDocumentWatermark />
        <div className="relative z-10 flex h-full flex-col px-[68px] py-[58px]">
          {pageIndex === 0 ? (
            <PearlDocumentHeader />
          ) : (
            <div aria-label="Document continuation" className="border-b-2 border-[#6b1d2b]" />
          )}

          {pageIndex === 0 && (
            <>
              <div className="a4-preview-reference-date mt-5 flex justify-between rounded-sm border-l-[3px] border-[#b8925a] bg-[#f9f2f4] px-4 py-3 text-[13px] text-[#6f5a5e]">
                <span><b className="text-[#6b1d2b]">Ref:</b> {reference || "PHU/________"}</span>
                <span>
                  <b className="text-[#6b1d2b]">Date:</b>{" "}
                  {documentDate
                    ? new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(`${documentDate}T12:00:00`))
                    : "____ / ____ / ______"}
                </span>
              </div>
              <div className="mt-5 text-[16px] font-bold uppercase text-[#4e1420]">RE: {title || "Untitled document"}</div>
            </>
          )}
          <div
            data-document-page-body
            ref={(element) => { pageBodyRefs.current[pageIndex] = element; }}
            className={`${pageIndex === 0 ? "mt-4" : "mt-5"} min-h-0 overflow-hidden text-[15px] font-serif`}
            style={{ maxHeight: bodyLineCapacity * contentFontSize * lineSpacing, lineHeight: lineSpacing }}
          >
            <div className="break-words" style={{ fontSize: contentFontSize, lineHeight: lineSpacing, letterSpacing: `${letterSpacing}em` }}>
              {renderDocumentLines(pageContent || "Your document text will appear here.", lineSpacing, letterSpacing * contentFontSize)}
            </div>
          </div>
          {pageIndex === pageCount - 1 && showGeneratedSignatures && (
            <div
              ref={(element) => { pageSignatureRefs.current[pageIndex] = element; }}
              id="a4-document-preview-signatures"
              className="mt-7 flex flex-wrap justify-between gap-8 text-[14px]"
            >
              <div className="min-w-[230px]">
                <div>Yours sincerely,</div>
                <div className="mt-16 w-[230px] border-t border-[#6f5a5e] pt-1 text-[17px] font-bold text-[#6b1d2b]">
                  {writerName.trim() ? writerName : null}
                </div>
                {writerTitle.trim() && (
                  <div className="mt-1 text-[13px] text-[#6f5a5e]">{writerTitle}</div>
                )}
                <div className="text-[12px] italic text-[#6f5a5e]">Pearl Hijja &amp; Umrah Services</div>
              </div>
              {secondPartySignature && (
                <div className="ml-auto min-w-[230px] text-right">
                  <div>Agreed by,</div>
                  <div className="ml-auto mt-16 w-[230px] border-t border-[#6f5a5e] pt-1 text-[17px] font-bold text-[#6b1d2b]">{secondPartyName || "Second party name"}</div>
                  <div className="mt-1 text-[13px] text-[#6f5a5e]">{secondPartyTitle || "Second party title"}</div>
                </div>
              )}
            </div>
          )}
          <PearlDocumentFooter
            pageIndex={pageIndex}
            pageCount={pageCount}
            footerRef={(element) => { pageFooterRefs.current[pageIndex] = element; }}
          />
        </div>
      </article>
    </div>
  );
  };

  return (
    <AdminLayout title="Document Creator" description="Create and export branded A4 documents">
      <style>{`
        @media print {
          @page { size: A4; margin: 0; }
          body { margin: 0 !important; }
          body * { visibility: hidden !important; }
          #a4-document-preview-pages, #a4-document-preview-pages * { visibility: visible !important; }
          #a4-document-preview-pages { position: absolute !important; left: 0 !important; top: 0 !important; display: block !important; width: 794px !important; margin: 0 !important; padding: 0 !important; }
          #a4-document-preview-card { position: static !important; overflow: visible !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; }
          #a4-document-preview-card > :not(#a4-document-preview-viewport) { display: none !important; }
          #a4-document-preview-viewport { position: static !important; display: block !important; height: auto !important; overflow: visible !important; padding: 0 !important; }
          .a4-preview-page { display: block !important; width: 210mm !important; height: 297mm !important; margin: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; }
          .a4-preview-page:last-child { break-after: auto; page-break-after: auto; }
          .a4-preview-page > article { width: 100% !important; height: 100% !important; transform: none !important; }
          #a4-document-preview-pages, #a4-document-preview-pages * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .a4-preview-reference-date { background-color: #f9f2f4 !important; }
          #a4-document-preview-signatures { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>
      {pdfExportProgress && (() => {
        const progressPercent = pdfExportProgress.phase === "preparing"
          ? 5
          : pdfExportProgress.phase === "finalizing"
            ? 96
            : Math.min(92, 10 + Math.round((pdfExportProgress.completedPages / pdfExportProgress.totalPages) * 82));
        const statusText = pdfExportProgress.phase === "preparing"
          ? "Preparing your pages and loading fonts..."
          : pdfExportProgress.phase === "finalizing"
            ? "Finalizing your PDF..."
            : pdfExportProgress.completedPages === pdfExportProgress.totalPages
              ? "All pages rendered. Preparing your download..."
              : `Rendering page ${pdfExportProgress.completedPages + 1} of ${pdfExportProgress.totalPages}`;

        return (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pdf-export-title"
            aria-describedby="pdf-export-status"
            aria-busy="true"
          >
            <section className="w-full max-w-md overflow-hidden rounded-2xl border border-border/70 bg-card shadow-2xl">
              <div
                role="progressbar"
                aria-label="PDF export progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                className="h-1.5 bg-muted"
              >
                <div
                  className="h-full bg-primary transition-[width] duration-500 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="p-6 sm:p-7">
                <div className="flex items-start gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-primary">Pearl document studio</p>
                    <h2 id="pdf-export-title" className="mt-1 text-lg font-semibold">Exporting your PDF</h2>
                    <p id="pdf-export-status" className="mt-1 text-sm text-muted-foreground" aria-live="polite">
                      {statusText}
                    </p>
                  </div>
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-border/70 pt-4 text-xs text-muted-foreground">
                  <span>Please keep this page open.</span>
                  <span>{pdfExportProgress.completedPages} of {pdfExportProgress.totalPages} pages complete</span>
                </div>
              </div>
            </section>
          </div>
        );
      })()}
      {studioStep === "start" ? (
        <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
          <section className="overflow-hidden rounded-2xl border border-border/70 bg-gradient-to-br from-card via-card to-primary/[0.04] shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-4 p-4 sm:gap-5 sm:p-8">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Pearl document studio · Step 1 of 2</p>
                <h2 className="mt-2 text-2xl font-semibold sm:text-3xl">Start with a structure</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Choose a starting point. Your writing workspace and live A4 preview will open on the next screen.
                </p>
              </div>
              {(documentId || title.trim() || content.trim()) && (
                <Button type="button" variant="outline" onClick={() => setStudioStep("editor")}>
                  Continue editing
                </Button>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-border/70 bg-card p-3 shadow-sm sm:p-6">
            <div className="mb-4 sm:mb-5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Start with a structure</p>
              <h3 className="mt-1 text-lg font-semibold sm:text-xl">Choose a starting point</h3>
              <p className="mt-1 text-sm text-muted-foreground">Templates are editable. You can paste your own text at any time.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 sm:gap-3 xl:grid-cols-4">
              {starterTemplates.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  onClick={() => applyStarterTemplate(template)}
                  className="group flex min-h-0 items-center gap-3 rounded-xl border border-border/70 bg-background p-3 text-left transition hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-48 sm:flex-col sm:items-start sm:gap-0 sm:p-5 sm:hover:-translate-y-0.5"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground sm:mb-5">
                    <FileText className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1 sm:flex-auto">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-primary sm:text-[11px]">{template.category}</span>
                    <span className="mt-0.5 block text-sm font-semibold sm:mt-1 sm:text-base">{template.name}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground sm:mt-2 sm:text-sm">{template.description}</span>
                    <span className="mt-1.5 block text-xs font-semibold text-primary sm:mt-4">Start with this <span aria-hidden="true">→</span></span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {documents.length > 0 && (
            <section className="rounded-2xl border border-border/70 bg-card p-3 shadow-sm sm:p-6">
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Your library</p>
                  <h3 className="mt-1 text-base font-semibold sm:text-lg">All saved documents</h3>
                </div>
                {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </div>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {documents.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openDocument(item)}
                    className="flex min-w-0 items-center gap-3 rounded-xl border border-border/70 bg-background p-3 text-left transition hover:border-primary/35 hover:bg-primary/[0.025] sm:p-4"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      <FileText className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{item.title || "Untitled document"}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        Updated {new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(item.updated_at))}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-primary">→</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <>
          <section className="mb-4 space-y-3 rounded-xl border border-border/70 bg-card p-3 shadow-sm sm:mb-5 sm:p-4">
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" variant="ghost" className="-ml-2 shrink-0 px-2" onClick={() => setStudioStep("start")}>
                <ArrowLeft className="h-4 w-4" /><span className="hidden sm:inline">Start page</span><span className="sm:hidden">Back</span>
              </Button>
              <div className="min-w-0 flex-1 px-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-primary sm:text-[11px]">Step 2 of 2 · Editor</p>
                <p className="truncate text-sm font-semibold">{title || "Untitled document"}</p>
              </div>
              <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={newDocument}>
                <Plus className="h-4 w-4" /><span className="hidden sm:inline">New</span>
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Select value={documentId ?? undefined} onValueChange={(value) => {
                const item = documents.find((document) => document.id === value);
                if (item) openDocument(item);
              }}>
                <SelectTrigger className="col-span-2 w-full bg-background sm:col-span-1 sm:w-[210px]" aria-label="Open saved document">
                  <SelectValue placeholder={loading ? "Loading documents..." : "Open saved document"} />
                </SelectTrigger>
                <SelectContent>
                  {documents.map((item) => <SelectItem key={item.id} value={item.id}>{item.title || "Untitled document"}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button type="button" size="sm" className="w-full sm:w-auto" onClick={saveDocument} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? "Saving..." : "Save"}
              </Button>
              <Button type="button" size="sm" variant="outline" className="w-full sm:w-auto" onClick={downloadPdf} disabled={pdfExportProgress !== null}>
                {pdfExportProgress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {pdfExportProgress ? "Creating..." : "Export PDF"}
              </Button>
              <Button type="button" size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />Print
              </Button>
              {documentId && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="w-full text-destructive hover:text-destructive sm:ml-auto sm:w-auto"
                  disabled={deletingId === documentId}
                  onClick={() => deleteDocument(documentId)}
                >
                  <Trash2 className="h-4 w-4" />Delete
                </Button>
              )}
            </div>
          </section>

          <div className="mb-4 xl:hidden">
            <Tabs value={mobilePanel} onValueChange={(value) => setMobilePanel(value === "preview" ? "preview" : "edit")}>
              <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl border border-border/70 bg-card p-1">
                <TabsTrigger value="edit" className="rounded-lg">Edit document</TabsTrigger>
                <TabsTrigger value="preview" className="rounded-lg">Preview · {pageCount} {pageCount === 1 ? "page" : "pages"}</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="grid min-w-0 items-start gap-4 xl:gap-5 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <Card className={`min-w-0 overflow-hidden border-border/70 shadow-sm ${mobilePanel === "edit" ? "block" : "hidden xl:block"}`}>
          <CardHeader className="border-b bg-muted/20 px-3 py-3.5 sm:px-6 sm:py-4">
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-xs font-bold text-primary">01</span>
              <div>
                <CardTitle className="text-base">Build your document</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">Set the details, draft freely, and shape the sign-off.</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 p-3 sm:space-y-6 sm:p-6">
            <div className="space-y-3 sm:space-y-4">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">Document details</p>
              <div className="space-y-2">
                <Label htmlFor="document-title">Document title</Label>
                <Input id="document-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Memorandum of Understanding" className="font-medium" />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="document-reference">Reference</Label>
                  <Input id="document-reference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="e.g. PHU/HR/2026/042" />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="document-date">Document date (optional)</Label>
                    {documentDate && (
                      <Button type="button" size="sm" variant="ghost" className="h-auto px-2 py-1 text-xs" onClick={() => setDocumentDate("")}>
                        Clear date
                      </Button>
                    )}
                  </div>
                  <Input id="document-date" type="date" value={documentDate} onChange={(event) => setDocumentDate(event.target.value)} />
                  <p className="text-xs text-muted-foreground">Choose a date or leave blank to add it later.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="writer-name">Prepared by</Label>
                  <Input id="writer-name" value={writerName} onChange={(event) => setWriterName(event.target.value)} placeholder="Full name" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="writer-title">Position / title</Label>
                  <Input id="writer-title" value={writerTitle} onChange={(event) => setWriterTitle(event.target.value)} placeholder="e.g. Managing Director" />
                </div>
              </div>
            </div>

            <section className="space-y-3 border-t pt-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">Compose</p>
                  <h3 id="document-body-title" className="text-sm font-semibold">Document body</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Paste or type freely. Insert labeled fill-in fields anywhere.</p>
                </div>
                <span className="shrink-0 rounded-full border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground">
                  {content.length.toLocaleString()} characters
                </span>
              </div>
              <Textarea
                id="document-content"
                aria-labelledby="document-body-title"
                ref={contentTextareaRef}
                value={content}
                onChange={(event) => {
                  setContent(event.target.value);
                  rememberContentSelection(event.target);
                }}
                onSelect={(event) => rememberContentSelection(event.currentTarget)}
                onClick={(event) => rememberContentSelection(event.currentTarget)}
                onKeyUp={(event) => rememberContentSelection(event.currentTarget)}
                placeholder="Type or paste your document text here..."
                className="min-h-[45vh] max-h-[65vh] resize-y rounded-xl border-border/70 bg-background px-3 py-3 font-serif text-base leading-7 shadow-sm placeholder:font-sans placeholder:text-sm sm:min-h-[380px] sm:px-4"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="document-line-spacing">Line spacing</Label>
                  <Select value={String(lineSpacing)} onValueChange={(value) => setLineSpacing(Number(value))}>
                    <SelectTrigger id="document-line-spacing" className="bg-background" aria-label="Document line spacing">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1.2">Tight</SelectItem>
                      <SelectItem value="1.4">Compact</SelectItem>
                      <SelectItem value="1.6">Default</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="document-letter-spacing">Letter spacing</Label>
                  <Select value={String(letterSpacing)} onValueChange={(value) => setLetterSpacing(Number(value))}>
                    <SelectTrigger id="document-letter-spacing" className="bg-background" aria-label="Document letter spacing">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="-0.02">Tighter</SelectItem>
                      <SelectItem value="-0.01">Slightly tighter</SelectItem>
                      <SelectItem value="0">Default</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/20 p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <TextCursorInput className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  Place the cursor in your text. The inserted blank is selected for immediate typing.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0 border-primary/20 bg-background hover:bg-primary/5 hover:text-primary"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={addTextField}
                >
                  <TextCursorInput className="mr-2 h-4 w-4" />
                  Insert text field
                </Button>
              </div>
            </section>

            <section className="rounded-xl border border-border/70 bg-muted/10 p-4">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">Sign-off</p>
              <div className="flex items-start gap-3">
                <Checkbox id="second-party-signature" checked={secondPartySignature} onCheckedChange={(checked) => setSecondPartySignature(checked === true)} className="mt-0.5" />
                <div className="space-y-1">
                  <Label htmlFor="second-party-signature" className="cursor-pointer text-sm font-semibold">Include a second-party signature block</Label>
                  <p className="text-xs leading-relaxed text-muted-foreground">Add the other party's name and position to the document ending.</p>
                </div>
              </div>
              {secondPartySignature && (
                <div className="mt-4 grid gap-4 border-t pt-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="second-party-name">Second-party name</Label>
                    <Input id="second-party-name" value={secondPartyName} onChange={(event) => setSecondPartyName(event.target.value)} placeholder="Full name" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="second-party-title">Position / title</Label>
                    <Input id="second-party-title" value={secondPartyTitle} onChange={(event) => setSecondPartyTitle(event.target.value)} placeholder="e.g. Client representative" />
                  </div>
                </div>
              )}
            </section>

            <p className="border-t pt-4 text-xs text-muted-foreground">
              Your draft stays flexible: paste complete sections, edit any text, or insert fill-in fields as you go.
            </p>
          </CardContent>
        </Card>

        <Card id="a4-document-preview-card" className={`min-w-0 overflow-hidden border-border/70 shadow-sm xl:sticky xl:top-20 ${mobilePanel === "preview" ? "block" : "hidden xl:block"}`}>
          <CardHeader className="flex-row items-center justify-between gap-2 space-y-0 border-b bg-muted/20 px-3 py-3.5 sm:gap-3 sm:px-6 sm:py-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                <Eye className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-base">A4 preview</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Live layout with Pearl branding</p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-primary/15 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary">
              {pageCount} {pageCount === 1 ? "page" : "pages"}
            </span>
          </CardHeader>
          <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-[11px] text-muted-foreground sm:px-5 sm:py-3 sm:text-xs">
            <span className="shrink-0">Paper size: A4</span>
            <Select value={previewZoom} onValueChange={setPreviewZoom}>
              <SelectTrigger className="h-9 w-[170px] bg-background text-xs" aria-label="Preview zoom">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="fit">Fit to screen · {Math.round(fitPreviewScale * 100)}%</SelectItem>
                <SelectItem value="50">50%</SelectItem>
                <SelectItem value="75">75%</SelectItem>
                <SelectItem value="80">80%</SelectItem>
                <SelectItem value="100">100%</SelectItem>
                <SelectItem value="125">125%</SelectItem>
                <SelectItem value="150">150%</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div id="a4-document-preview-viewport" ref={previewContainerRef} className="flex min-h-[60vh] justify-center overflow-auto border-y bg-muted/30 p-2.5 sm:min-h-[640px] sm:p-5">
            <div id="a4-document-preview-pages" className="flex flex-col items-center gap-4">
              {contentPages.map((pageContent, pageIndex) => renderPreviewPage(pageIndex, pageContent))}
            </div>
          </div>
        </Card>
      </div>
        </>
      )}
    </AdminLayout>
  );
}
