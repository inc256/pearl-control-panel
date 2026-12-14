import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/auth/useAuth";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Check, Download, Expand, FileImage, Loader2, Plus, Trash2, Upload } from "lucide-react";

const STORAGE_BUCKET = "graphics-templates";
const MAX_SOURCE_SIZE = 100 * 1024 * 1024;
const MAX_PREVIEW_SIZE = 10 * 1024 * 1024;
const SOFTWARE_OPTIONS = [
  "Adobe Photoshop",
  "Adobe Illustrator",
  "Adobe InDesign",
  "Adobe Premiere Pro",
  "Adobe After Effects",
  "Affinity Designer",
  "Affinity Photo",
  "Blender",
  "Canva",
  "CorelDRAW",
  "Figma",
  "Microsoft PowerPoint",
  "Sketch",
] as const;

type GraphicsTemplate = Tables<"graphics_templates">;

interface GraphicsTemplateItem extends GraphicsTemplate {
  previewUrl: string | null;
  previewError: string | null;
}

const fileErrorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") {
    return error.message;
  }
  return "An unexpected error occurred.";
};

const templateLoadErrorMessage = (error: unknown) => {
  const message = fileErrorMessage(error);
  if (message.includes("PGRST205") || message.includes("public.graphics_templates")) {
    return "The graphics-template library is not set up in this database yet. Apply the graphics templates migration and reload.";
  }
  return message;
};

const safeFileName = (fileName: string) =>
  fileName.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-|-$/g, "") || "file";

export default function GraphicsTemplatesTab() {
  const { toast } = useToast();
  const { user, roles } = useAuth();
  const canAccess = roles.some((role) => role === "developer" || role === "tech");
  const canApprove = roles.includes("developer");
  const [templates, setTemplates] = useState<GraphicsTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [selectedPreview, setSelectedPreview] = useState<GraphicsTemplateItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [softwareChoice, setSoftwareChoice] = useState("");
  const [customSoftware, setCustomSoftware] = useState("");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [previewFile, setPreviewFile] = useState<File | null>(null);

  const fetchTemplates = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data, error } = await supabase
        .from("graphics_templates")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;

      const items = await Promise.all((data ?? []).map(async (template) => {
        const { data: previewData, error: previewError } = await supabase.storage
          .from(STORAGE_BUCKET)
          .createSignedUrl(template.preview_storage_path, 60 * 60);
        return {
          ...template,
          previewUrl: previewData?.signedUrl ?? null,
          previewError: previewError?.message ?? null,
        };
      }));
      setTemplates(items);
    } catch (error) {
      const message = templateLoadErrorMessage(error);
      setLoadError(message);
      toast({ title: "Unable to load graphics templates", description: message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchTemplates();
  }, [fetchTemplates]);

  const handleSourceFile = (file?: File) => {
    if (!file) return;
    if (file.size <= 0 || file.size > MAX_SOURCE_SIZE) {
      setSourceFile(null);
      toast({ title: "Source file size is not allowed", description: "Choose a file smaller than 100 MB.", variant: "destructive" });
      return;
    }
    setSourceFile(file);
  };

  const handlePreviewFile = (file?: File) => {
    if (!file) return;
    const hasImageExtension = /\.(png|jpe?g|webp|gif|svg)$/i.test(file.name);
    if ((!file.type.startsWith("image/") && !hasImageExtension) || file.size <= 0 || file.size > MAX_PREVIEW_SIZE) {
      setPreviewFile(null);
      toast({ title: "Preview image is not allowed", description: "Choose a valid image smaller than 10 MB.", variant: "destructive" });
      return;
    }
    setPreviewFile(file);
  };

  const addTemplate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const software = softwareChoice === "other" ? customSoftware.trim() : softwareChoice;
    if (!canAccess || !user) {
      toast({ title: "Upload not permitted", description: "Only Tech and Developer users can add templates.", variant: "destructive" });
      return;
    }
    if (!title.trim() || !software || !sourceFile || !previewFile) {
      toast({ title: "Complete the required fields", description: "Add a title, software, source file, and preview image.", variant: "destructive" });
      return;
    }

    setSaving(true);
    const templateId = crypto.randomUUID();
    const folder = `${user.id}/${templateId}`;
    const sourcePath = `${folder}/source-${safeFileName(sourceFile.name)}`;
    const previewPath = `${folder}/preview-${safeFileName(previewFile.name)}`;
    const uploadedPaths: string[] = [];
    let templateCreated = false;

    try {
      const { error: insertError } = await supabase.from("graphics_templates").insert({
        id: templateId,
        title: title.trim(),
        description: description.trim(),
        software,
        source_storage_path: sourcePath,
        source_file_name: sourceFile.name,
        preview_storage_path: previewPath,
        preview_file_name: previewFile.name,
        status: "draft",
        created_by: user.id,
      });
      if (insertError) throw insertError;
      templateCreated = true;

      const { error: sourceError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(sourcePath, sourceFile, { contentType: sourceFile.type || "application/octet-stream", upsert: false });
      if (sourceError) throw sourceError;
      uploadedPaths.push(sourcePath);

      const { error: previewError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(previewPath, previewFile, { contentType: previewFile.type || "application/octet-stream", upsert: false });
      if (previewError) throw previewError;
      uploadedPaths.push(previewPath);

      setTitle("");
      setDescription("");
      setSoftwareChoice("");
      setCustomSoftware("");
      setSourceFile(null);
      setPreviewFile(null);
      setShowForm(false);
      toast({ title: "Template submitted for approval" });
      await fetchTemplates();
    } catch (error) {
      const cleanupMessages: string[] = [];
      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove(uploadedPaths);
        if (cleanupError) {
          cleanupMessages.push(`File cleanup failed: ${cleanupError.message}`);
          console.error("Failed to remove template files after template creation failed:", cleanupError);
        }
      }
      if (templateCreated && cleanupMessages.length === 0) {
        const { error: recordCleanupError } = await supabase.from("graphics_templates").delete().eq("id", templateId);
        if (recordCleanupError) {
          cleanupMessages.push(`Draft cleanup failed: ${recordCleanupError.message}`);
          console.error("Failed to remove template draft after its file upload failed:", recordCleanupError);
        }
      }
      toast({
        title: "Unable to add graphics template",
        description: [fileErrorMessage(error), ...cleanupMessages].join(" "),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const approveTemplate = async (template: GraphicsTemplateItem) => {
    if (!canApprove || !user) {
      toast({ title: "Approval not permitted", description: "Only Developers can approve templates.", variant: "destructive" });
      return;
    }
    setActiveTemplateId(template.id);
    try {
      const { error } = await supabase
        .from("graphics_templates")
        .update({
          status: "approved",
          approved_by: user.id,
          approved_at: new Date().toISOString(),
        })
        .eq("id", template.id);
      if (error) throw error;
      toast({ title: "Template approved" });
      await fetchTemplates();
    } catch (error) {
      toast({ title: "Unable to approve template", description: fileErrorMessage(error), variant: "destructive" });
    } finally {
      setActiveTemplateId(null);
    }
  };

  const deleteTemplate = async (template: GraphicsTemplateItem) => {
    if (!user || !(canApprove || (roles.includes("tech") && template.created_by === user.id && template.status === "draft"))) {
      toast({ title: "Delete not permitted", description: "Tech users may remove their own drafts; Developers may remove any template.", variant: "destructive" });
      return;
    }
    if (!window.confirm(`Remove "${template.title}" from the template library?`)) return;

    setActiveTemplateId(template.id);
    try {
      const { error: storageError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .remove([template.source_storage_path, template.preview_storage_path]);
      if (storageError) throw storageError;

      const { error } = await supabase.from("graphics_templates").delete().eq("id", template.id);
      if (error) {
        toast({
          title: "Files removed, but template entry remains",
          description: error.message,
          variant: "destructive",
        });
        await fetchTemplates();
        return;
      }
      setTemplates((current) => current.filter((item) => item.id !== template.id));
      toast({ title: "Template removed" });
    } catch (error) {
      toast({ title: "Unable to remove template", description: fileErrorMessage(error), variant: "destructive" });
    } finally {
      setActiveTemplateId(null);
    }
  };

  const downloadTemplate = async (template: GraphicsTemplateItem) => {
    setActiveTemplateId(template.id);
    try {
      const { data, error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(template.source_storage_path, 60 * 60, { download: template.source_file_name });
      if (error) throw error;

      const link = document.createElement("a");
      link.href = data.signedUrl;
      link.download = template.source_file_name;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      toast({ title: "Unable to download template", description: fileErrorMessage(error), variant: "destructive" });
    } finally {
      setActiveTemplateId(null);
    }
  };

  if (!canAccess) return null;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Graphics templates</h2>
        <p className="mt-1 text-sm text-muted-foreground">Shared design files for Tech and Developer teams. New uploads need Developer approval.</p>
      </div>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Submit a template</DialogTitle>
            <DialogDescription>Choose the source design file and an image teammates can preview before downloading.</DialogDescription>
          </DialogHeader>
            <form onSubmit={addTemplate} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="graphics-template-title">Template name</Label>
                  <Input id="graphics-template-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="graphics-template-software">Software</Label>
                  <Select value={softwareChoice} onValueChange={setSoftwareChoice}>
                    <SelectTrigger id="graphics-template-software">
                      <SelectValue placeholder="Choose software" />
                    </SelectTrigger>
                    <SelectContent>
                      {SOFTWARE_OPTIONS.map((software) => <SelectItem key={software} value={software}>{software}</SelectItem>)}
                      <SelectItem value="other">Other — enter software name</SelectItem>
                    </SelectContent>
                  </Select>
                  {softwareChoice === "other" && (
                    <Input
                      aria-label="Custom software name"
                      value={customSoftware}
                      onChange={(event) => setCustomSoftware(event.target.value)}
                      placeholder="Enter software name"
                      maxLength={100}
                      required
                    />
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="graphics-template-description">Description</Label>
                <Textarea id="graphics-template-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} maxLength={1000} placeholder="What is this template for?" />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="graphics-template-source">Source template file</Label>
                  <div className="flex min-w-0 items-center gap-3 rounded-md border p-3">
                    <FileImage className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{sourceFile?.name || "No file selected"}</div>
                    <label htmlFor="graphics-template-source" className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-muted">
                      <Upload className="h-3.5 w-3.5" />Choose
                    </label>
                    <input
                      id="graphics-template-source"
                      type="file"
                      className="sr-only"
                      aria-label="Choose source template file"
                      onChange={(event) => {
                        handleSourceFile(event.currentTarget.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">Maximum file size: 100 MB.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="graphics-template-preview">Preview image</Label>
                  <div className="flex min-w-0 items-center gap-3 rounded-md border p-3">
                    <FileImage className="h-5 w-5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{previewFile?.name || "No image selected"}</div>
                    <label htmlFor="graphics-template-preview" className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-muted">
                      <Upload className="h-3.5 w-3.5" />Choose
                    </label>
                    <input
                      id="graphics-template-preview"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                      className="sr-only"
                      aria-label="Choose preview image"
                      onChange={(event) => {
                        handlePreviewFile(event.currentTarget.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">PNG, JPG, WebP, GIF or SVG. Maximum 10 MB.</p>
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                <Button type="button" variant="outline" onClick={() => setShowForm(false)} disabled={saving}>Cancel</Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {saving ? "Uploading…" : "Submit for approval"}
                </Button>
              </div>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={selectedPreview !== null} onOpenChange={(open) => { if (!open) setSelectedPreview(null); }}>
        <DialogContent className="max-h-[95vh] w-[calc(100vw-2rem)] max-w-6xl overflow-hidden p-3 sm:p-5">
          <DialogHeader>
            <DialogTitle>{selectedPreview?.title} preview</DialogTitle>
            <DialogDescription>{selectedPreview?.software}</DialogDescription>
          </DialogHeader>
          {selectedPreview?.previewUrl && (
            <div className="grid min-h-0 max-h-[78vh] place-items-center overflow-auto rounded-md bg-muted/30 p-2">
              <img
                src={selectedPreview.previewUrl}
                alt={`${selectedPreview.title} full-size preview`}
                className="max-h-[74vh] max-w-full object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : loadError ? (
        <Card><CardContent className="py-8 text-center text-sm text-destructive">{loadError}</CardContent></Card>
      ) : templates.length === 0 ? (
        <Card><CardContent className="py-12 text-center">
          <FileImage className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">No graphics templates yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Add the first source file and preview for the team.</p>
        </CardContent></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {templates.map((template) => {
            const canDelete = canApprove || (roles.includes("tech") && template.created_by === user?.id && template.status === "draft");
            const isBusy = activeTemplateId === template.id;
            return (
              <Card key={template.id} className="overflow-hidden">
                <div className="aspect-[16/10] bg-muted/40">
                  {template.previewUrl
                    ? (
                      <button
                        type="button"
                        onClick={() => setSelectedPreview(template)}
                        aria-label={`View full-size preview for ${template.title}`}
                        className="group relative block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                      >
                        <img src={template.previewUrl} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]" />
                        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-background/90 px-2 py-1 text-xs font-medium text-foreground shadow-sm">
                          <Expand className="h-3.5 w-3.5" />View full size
                        </span>
                      </button>
                    )
                    : <div className="grid h-full place-items-center px-4 text-center text-sm text-muted-foreground">
                      {template.previewError ? "Preview unavailable" : "No preview available"}
                    </div>}
                </div>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate font-semibold">{template.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{template.software}</p>
                    </div>
                    <Badge variant="outline" className={template.status === "approved" ? "shrink-0 border-emerald-500/30 text-emerald-700 dark:text-emerald-300" : "shrink-0"}>
                      {template.status === "approved" ? "Approved" : "Pending"}
                    </Badge>
                  </div>
                  {template.description && <p className="line-clamp-3 text-sm text-muted-foreground">{template.description}</p>}
                  {template.previewError && <p role="status" className="text-xs text-destructive">{template.previewError}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <Button type="button" variant="outline" size="sm" onClick={() => void downloadTemplate(template)} disabled={isBusy}>
                      {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
                      Download file
                    </Button>
                    <div className="flex gap-1">
                      {canApprove && template.status === "draft" && (
                        <Button type="button" size="sm" onClick={() => void approveTemplate(template)} disabled={isBusy}>
                          <Check className="mr-1.5 h-4 w-4" />Approve
                        </Button>
                      )}
                      {canDelete && (
                        <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${template.title}`} onClick={() => void deleteTemplate(template)} disabled={isBusy}>
                          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 text-destructive" />}
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      <Button
        type="button"
        onClick={() => setShowForm(true)}
        className="fixed bottom-24 right-4 z-40 h-12 w-12 rounded-full p-0 shadow-lg sm:h-12 sm:w-auto sm:px-5"
        aria-label="Add graphics template"
        title="Add graphics template"
      >
        <Plus className="h-5 w-5 sm:mr-2" />
        <span className="hidden sm:inline">Add template</span>
      </Button>
    </div>
  );
}
