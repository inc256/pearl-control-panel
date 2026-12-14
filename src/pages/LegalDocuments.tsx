import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import AdminLayout from "@/components/admin/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/auth/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { Download, Eye, FileText, FolderOpen, Loader2, Plus, Search, Upload, X } from "lucide-react";

const STORAGE_BUCKET = "legal-documents";
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const FILE_ACCEPT = ".pdf,.doc,.docx,.rtf,.odt,.txt";
const CATEGORIES = ["Agreements", "Corporate", "Governance", "Policies", "Reports", "Other"] as const;

interface LegalDocument {
  id: string;
  title: string;
  description: string;
  category: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  created_by: string | null;
  created_at: string;
}

const formatFileSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(date));

const getFileMimeType = (file: File) => {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mimeTypes: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    rtf: "application/rtf",
    odt: "application/vnd.oasis.opendocument.text",
    txt: "text/plain",
  };
  return mimeTypes[extension ?? ""] ?? "application/octet-stream";
};

const sanitizedFileName = (fileName: string) =>
  fileName.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-|-$/g, "") || "document";

export default function LegalDocuments() {
  const { toast } = useToast();
  const { roles } = useAuth();
  const canUpload = roles.some((role) => role === "developer" || role === "secretary");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [documents, setDocuments] = useState<LegalDocument[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("Other");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [showUploadCard, setShowUploadCard] = useState(false);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("legal_documents")
        .select("id,title,description,category,file_name,storage_path,mime_type,file_size,created_by,created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      setDocuments((data ?? []) as LegalDocument[]);
    } catch (error) {
      toast({
        title: "Unable to load the legal library",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    document.title = "Legal Documents — Pearl Admin";
    void fetchDocuments();
  }, [fetchDocuments]);

  const visibleDocuments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return documents.filter((item) => {
      const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
      const matchesQuery = !query ||
        `${item.title} ${item.description} ${item.file_name} ${item.category}`.toLocaleLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [categoryFilter, documents, search]);

  const handleFileSelection = (file?: File) => {
    if (!file) return;
    setSelectedFile(null);
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!extension || !FILE_ACCEPT.split(",").includes(`.${extension}`)) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast({ title: "Unsupported file type", description: "Choose a PDF, Word, RTF, OpenDocument, or text file.", variant: "destructive" });
      return;
    }
    if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast({ title: "File size is not allowed", description: "Choose a file smaller than 50 MB.", variant: "destructive" });
      return;
    }

    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  };

  const uploadDocument = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canUpload) {
      toast({ title: "Upload not permitted", description: "Only Secretaries and Developers can upload legal documents.", variant: "destructive" });
      return;
    }
    if (!selectedFile) {
      toast({ title: "Choose a document file", variant: "destructive" });
      return;
    }
    if (!title.trim()) {
      toast({ title: "Document title required", variant: "destructive" });
      return;
    }

    setUploading(true);
    let uploadedPath: string | null = null;
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      const userId = userData.user?.id;
      if (!userId) throw new Error("Your session has expired. Sign in again to upload a document.");

      const mimeType = getFileMimeType(selectedFile);
      uploadedPath = `${userId}/${crypto.randomUUID()}-${sanitizedFileName(selectedFile.name)}`;
      const { error: storageError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(uploadedPath, selectedFile, { contentType: mimeType, upsert: false });
      if (storageError) throw storageError;

      const { data, error } = await supabase
        .from("legal_documents")
        .insert({
          title: title.trim(),
          description: description.trim(),
          category,
          file_name: selectedFile.name,
          storage_path: uploadedPath,
          mime_type: mimeType,
          file_size: selectedFile.size,
          created_by: userId,
        })
        .select("id,title,description,category,file_name,storage_path,mime_type,file_size,created_by,created_at")
        .single();
      if (error) throw error;

      setDocuments((current) => [data as LegalDocument, ...current]);
      setSelectedFile(null);
      setTitle("");
      setDescription("");
      setCategory("Other");
      setShowUploadCard(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast({ title: "Legal document added to the library" });
    } catch (error) {
      if (uploadedPath) {
        try {
          const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([uploadedPath]);
          if (cleanupError) {
            console.error("Failed to remove legal document file after metadata upload failed:", cleanupError);
          }
        } catch (cleanupError) {
          console.error("Failed to remove legal document file after metadata upload failed:", cleanupError);
        }
      }
      toast({
        title: "Unable to upload legal document",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const openDocument = async (item: LegalDocument) => {
    const target = window.open("about:blank", "_blank");
    if (!target) {
      toast({ title: "Pop-up blocked", description: "Allow pop-ups to view this document.", variant: "destructive" });
      return;
    }
    target.opener = null;

    setOpeningId(item.id);
    try {
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(item.storage_path, 60 * 60);
      if (error) throw error;
      target.location.href = data.signedUrl;
    } catch (error) {
      target.close();
      toast({
        title: "Unable to open document",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setOpeningId(null);
    }
  };

  const downloadDocument = async (item: LegalDocument) => {
    setDownloadingId(item.id);
    try {
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(item.storage_path, 60 * 60, { download: item.file_name });
      if (error) throw error;

      const link = document.createElement("a");
      link.href = data.signedUrl;
      link.download = item.file_name;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      toast({
        title: "Unable to download document",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <AdminLayout title="Legal Documents" description="Browse and download the company document library">
      <div className="mx-auto max-w-7xl space-y-5">
        {canUpload && (
          <Dialog open={showUploadCard} onOpenChange={setShowUploadCard}>
            <DialogContent
              id="legal-document-upload-card"
              className="max-h-[90dvh] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto rounded-2xl p-0"
            >
              <DialogHeader className="border-b bg-muted/20 px-4 py-5 pr-12 sm:px-6">
                <DialogTitle className="flex items-center gap-2 text-base">
                  <Upload className="h-4 w-4 text-primary" />Add a legal document
                </DialogTitle>
                <DialogDescription>Uploads are visible to every signed-in team member.</DialogDescription>
              </DialogHeader>
              <div className="p-4 sm:p-6">
              <form onSubmit={uploadDocument} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="legal-document-title">Document title</Label>
                    <Input
                      id="legal-document-title"
                      value={title}
                      maxLength={160}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder="e.g. Shareholder and Director MOU"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="legal-document-category">Category</Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger id="legal-document-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="legal-document-description">Description <span className="font-normal text-muted-foreground">(optional)</span></Label>
                  <Textarea
                    id="legal-document-description"
                    rows={2}
                    maxLength={500}
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="A short note to help the team find the right document."
                    className="resize-y"
                  />
                </div>
                <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border bg-muted/10 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{selectedFile?.name ?? "Choose a file to add to the library"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      PDF, Word, RTF, OpenDocument, or text · Maximum file size 50 MB
                      {selectedFile ? ` · ${formatFileSize(selectedFile.size)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <input
                      ref={fileInputRef}
                      className="sr-only"
                      type="file"
                      accept={FILE_ACCEPT}
                      aria-label="Choose legal document file"
                      onChange={(event) => handleFileSelection(event.target.files?.[0])}
                    />
                    <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                      <FolderOpen className="h-4 w-4" />Browse files
                    </Button>
                    <Button type="submit" disabled={uploading || !selectedFile}>
                      {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                      {uploading ? "Uploading..." : "Upload"}
                    </Button>
                  </div>
                </div>
              </form>
              </div>
            </DialogContent>
          </Dialog>
        )}

        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Library</p>
              <h3 className="mt-1 text-xl font-semibold">Browse legal documents</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {documents.length} {documents.length === 1 ? "document" : "documents"} in the library
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-[minmax(220px,1fr)_180px]">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search legal documents"
                  className="pl-9"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search title or description"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger aria-label="Filter by document category">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {CATEGORIES.map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {loading ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-40 animate-pulse rounded-xl border bg-card" />
              ))}
            </div>
          ) : visibleDocuments.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {visibleDocuments.map((item) => (
                <Card key={item.id} className="flex min-w-0 flex-col border-border/70 shadow-sm">
                  <CardContent className="flex flex-1 flex-col p-4 sm:p-5">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <FileText className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="line-clamp-2 font-semibold leading-snug">{item.title}</h4>
                        <Badge variant="outline" className="mt-2 font-medium">{item.category}</Badge>
                      </div>
                    </div>
                    {item.description && (
                      <p className="mt-4 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>
                    )}
                    <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-4 text-xs text-muted-foreground">
                      <span>{formatDate(item.created_at)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatFileSize(item.file_size)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{item.file_name.split(".").pop()}</span>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2 border-t pt-3">
                      <Button type="button" size="sm" variant="outline" onClick={() => void openDocument(item)} disabled={openingId === item.id}>
                        {openingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                        View
                      </Button>
                      <Button type="button" size="sm" onClick={() => void downloadDocument(item)} disabled={downloadingId === item.id}>
                        {downloadingId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                        Download
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-12 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
                <FolderOpen className="h-6 w-6" />
              </span>
              <h4 className="mt-4 font-semibold">{documents.length ? "No matching documents" : "The library is ready for its first document"}</h4>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                {documents.length
                  ? "Try another search or category."
                  : canUpload
                    ? "Use Add document to add an agreement, company record, policy, or report."
                    : "Legal documents added by a Secretary or Developer will appear here."}
              </p>
            </div>
          )}
        </section>
      </div>
      {canUpload && (
        <Button
          type="button"
          className="fixed bottom-24 right-4 z-40 h-12 w-12 rounded-full p-0 shadow-lg sm:h-12 sm:w-auto sm:px-5 md:bottom-8 md:right-8"
          aria-label={showUploadCard ? "Close legal document upload" : "Add document"}
          aria-expanded={showUploadCard}
          aria-controls="legal-document-upload-card"
          onClick={() => setShowUploadCard((visible) => !visible)}
        >
          {showUploadCard ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          <span className="hidden sm:inline">{showUploadCard ? "Close" : "Add document"}</span>
        </Button>
      )}
    </AdminLayout>
  );
}
