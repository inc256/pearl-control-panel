import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import AdminLayout from "@/components/admin/AdminLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { useAuth } from "@/auth/useAuth";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { Activity, AlertCircle, Archive, ArrowLeft, ArrowRight, Bell, CalendarDays, Check, CheckCircle2, Clock3, FileText, ListTodo, Loader2, MessageSquare, Pencil, Plus, Send, ShieldCheck, Trash2, Users } from "lucide-react";

type Task = Database["public"]["Tables"]["planner_tasks"]["Row"];
type Assignment = Database["public"]["Tables"]["planner_assignments"]["Row"];
type PlannerEvent = Database["public"]["Tables"]["planner_events"]["Row"];
type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type PlannerComment = Database["public"]["Tables"]["planner_comments"]["Row"];
type Submission = Database["public"]["Tables"]["planner_submissions"]["Row"];
type Verification = Database["public"]["Tables"]["planner_verifications"]["Row"];
type ExtensionRequest = Database["public"]["Tables"]["planner_extension_requests"]["Row"];
type Notification = Database["public"]["Tables"]["planner_notifications"]["Row"];
type Responsibility = Database["public"]["Tables"]["planner_responsibilities"]["Row"];
type ActivityLog = Database["public"]["Tables"]["planner_activity_logs"]["Row"];
type PlannerTab = "overview" | "my-tasks" | "calendar" | "all-assignments" | "team" | "verification" | "reports";

const CATEGORIES = [
  "Administration", "Operations", "Management", "Finance", "Marketing",
  "Media and Communications", "Technology and Development", "Customer Relations",
  "General Company Duties", "Other",
];
const KAMPALA = "Africa/Kampala";
const FILE_LIMIT = 25 * 1024 * 1024;
const FILE_TYPES = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.png,.jpg,.jpeg";

const getKampalaDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: KAMPALA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const asKampalaDate = (date: string) => new Date(`${date}T12:00:00+03:00`);
const formatDate = (date: string | null) => date
  ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: KAMPALA }).format(asKampalaDate(date))
  : "No deadline";
const formatDateTime = (date: string) => new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: KAMPALA,
}).format(new Date(date));
const roleName = (role: string | null) => role ? role.charAt(0).toUpperCase() + role.slice(1) : "Member";
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Please try again.";
const statusLabel = (status: string) => status.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusVariant = (status: string): "default" | "secondary" | "destructive" | "outline" => {
  if (status === "completed" || status === "approved") return "default";
  if (status === "overdue" || status === "returned") return "destructive";
  if (status === "in_progress" || status === "submitted") return "secondary";
  return "outline";
};

export default function Planner() {
  const { user, roles } = useAuth();
  const { toast } = useToast();
  const canManage = roles.some((role) => role === "developer" || role === "secretary");
  const canOversee = canManage || roles.includes("admin");
  const [activeTab, setActiveTab] = useState<PlannerTab>("overview");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [events, setEvents] = useState<PlannerEvent[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileRoles, setProfileRoles] = useState<Map<string, string[]>>(new Map());
  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [departments, setDepartments] = useState<string[]>([]);
  const [responsibilities, setResponsibilities] = useState<Responsibility[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [comments, setComments] = useState<PlannerComment[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [verifications, setVerifications] = useState<Verification[]>([]);
  const [extensionRequests, setExtensionRequests] = useState<ExtensionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [deadlineFilter, setDeadlineFilter] = useState("all");
  const [calendarMode, setCalendarMode] = useState<"month" | "week" | "day" | "agenda">("month");
  const [calendarDate, setCalendarDate] = useState(() => new Date(`${getKampalaDateKey(new Date())}T12:00:00`));
  const [reportMember, setReportMember] = useState("all");
  const [reportDepartment, setReportDepartment] = useState("all");
  const [reportCategory, setReportCategory] = useState("all");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [submissionNotes, setSubmissionNotes] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [reviewFeedback, setReviewFeedback] = useState("");
  const [extensionDeadline, setExtensionDeadline] = useState("");
  const [extensionReason, setExtensionReason] = useState("");
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const [newCategory, setNewCategory] = useState("");
  const [newDepartment, setNewDepartment] = useState("");
  const [responsibilityMember, setResponsibilityMember] = useState("");
  const [responsibilityPosition, setResponsibilityPosition] = useState("");
  const [responsibilityDepartment, setResponsibilityDepartment] = useState("");
  const [responsibilityText, setResponsibilityText] = useState("");
  const [responsibilityReportingTo, setResponsibilityReportingTo] = useState("");

  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskCategory, setTaskCategory] = useState("General Company Duties");
  const [taskDepartment, setTaskDepartment] = useState("");
  const [taskPriority, setTaskPriority] = useState("normal");
  const [taskStartsAt, setTaskStartsAt] = useState("");
  const [taskDeadline, setTaskDeadline] = useState("");
  const [taskStartTime, setTaskStartTime] = useState("");
  const [taskEndTime, setTaskEndTime] = useState("");
  const [taskInstructions, setTaskInstructions] = useState("");
  const [taskReviewer, setTaskReviewer] = useState("");
  const [taskRecurrence, setTaskRecurrence] = useState("");
  const [taskAssignees, setTaskAssignees] = useState<string[]>([]);
  const [taskResponsibilities, setTaskResponsibilities] = useState<Record<string, string>>({});
  const [accountableMember, setAccountableMember] = useState("");
  const [taskFiles, setTaskFiles] = useState<File[]>([]);

  const [eventTitle, setEventTitle] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [eventType, setEventType] = useState("company");
  const [eventStartsAt, setEventStartsAt] = useState("");
  const [eventStartTime, setEventStartTime] = useState("");
  const [eventEndsAt, setEventEndsAt] = useState("");
  const [eventEndTime, setEventEndTime] = useState("");
  const [eventDepartment, setEventDepartment] = useState("");
  const [eventRecurrence, setEventRecurrence] = useState("");
  const [eventIsTargeted, setEventIsTargeted] = useState(false);
  const [eventParticipants, setEventParticipants] = useState<string[]>([]);

  const profilesById = useMemo(() => new Map(profiles.map((profile) => [profile.user_id, profile])), [profiles]);
  const reviewerProfiles = useMemo(
    () => profiles.filter((profile) => profileRoles.get(profile.user_id)?.some((role) => role === "developer" || role === "secretary")),
    [profileRoles, profiles],
  );
  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
  const selectedEvent = events.find((event) => event.id === selectedEventId) ?? null;
  const selectedAssignments = assignments.filter((assignment) => assignment.task_id === selectedTaskId);
  const myAssignments = assignments.filter((assignment) => assignment.assignee_id === user?.id);
  const unreadCount = notifications.filter((notification) => !notification.read_at).length;
  const tabItems: Array<{ value: PlannerTab; label: string }> = [
    { value: "overview", label: "Overview" },
    { value: "my-tasks", label: "My Tasks" },
    { value: "calendar", label: "Calendar" },
    ...(canOversee ? [{ value: "all-assignments" as const, label: "All Assignments" }] : []),
    ...(canOversee ? [{ value: "team" as const, label: "Team & Responsibilities" }] : []),
    ...(canOversee ? [{ value: "verification" as const, label: "Verification" }] : []),
    ...(canOversee ? [{ value: "reports" as const, label: "Reports" }] : []),
  ];

  const loadPlanner = useCallback(async () => {
    try {
      setLoading(true);
      if (user?.id) {
        const { error: reminderError } = await supabase.rpc("planner_refresh_deadline_notifications");
        if (reminderError) throw reminderError;
      }
      const [
        taskResult,
        assignmentResult,
        eventResult,
        categoryResult,
        departmentResult,
        responsibilityResult,
        notificationResult,
        activityResult,
        verificationResult,
      ] = await Promise.all([
        supabase.from("planner_tasks").select("*").order("deadline", { ascending: true, nullsFirst: false }),
        supabase.from("planner_assignments").select("*").order("created_at", { ascending: false }),
        supabase.from("planner_events").select("*").order("starts_at", { ascending: true }),
        supabase.from("planner_categories").select("name").eq("active", true).order("name"),
        supabase.from("planner_departments").select("name").eq("active", true).order("name"),
        supabase.from("planner_responsibilities").select("*").order("department"),
        supabase.from("planner_notifications").select("*").order("created_at", { ascending: false }).limit(50),
        supabase.from("planner_activity_logs").select("*").order("created_at", { ascending: false }).limit(30),
        canOversee
          ? supabase.from("planner_verifications").select("*").order("created_at", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);
      for (const result of [taskResult, assignmentResult, eventResult, categoryResult, departmentResult, responsibilityResult, notificationResult, activityResult, verificationResult]) {
        if (result.error) throw result.error;
      }
      setTasks(taskResult.data ?? []);
      setAssignments(assignmentResult.data ?? []);
      setEvents(eventResult.data ?? []);
      setCategories([...new Set([...(categoryResult.data ?? []).map((item) => item.name), ...CATEGORIES])]);
      setDepartments((departmentResult.data ?? []).map((item) => item.name));
      setResponsibilities(responsibilityResult.data ?? []);
      setNotifications(notificationResult.data ?? []);
      setActivity(activityResult.data ?? []);
      setVerifications(verificationResult.data ?? []);

      if (canOversee) {
        const [{ data: profileData, error: profileError }, { data: roleData, error: roleError }] = await Promise.all([
          supabase.from("profiles").select("*").eq("approval_status", "approved").order("display_name"),
          supabase.from("user_roles").select("user_id,role"),
        ]);
        if (profileError) throw profileError;
        if (roleError) throw roleError;
        setProfiles(profileData ?? []);
        setProfileRoles((roleData ?? []).reduce((map, row) => {
          const current = map.get(row.user_id) ?? [];
          map.set(row.user_id, [...current, row.role]);
          return map;
        }, new Map<string, string[]>()));
      }
    } catch (error) {
      toast({ title: "Unable to load Planner", description: errorMessage(error), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [canOversee, toast, user?.id]);

  useEffect(() => {
    document.title = "Planner — Pearl Admin";
    void loadPlanner();
  }, [loadPlanner]);

  const loadTaskDetails = useCallback(async (taskId: string) => {
    try {
      const [commentResult, submissionResult] = await Promise.all([
        supabase.from("planner_comments").select("*").eq("task_id", taskId).order("created_at"),
        supabase.from("planner_submissions").select("*").order("created_at", { ascending: false }),
      ]);
      if (commentResult.error) throw commentResult.error;
      if (submissionResult.error) throw submissionResult.error;
      const taskAssignmentIds = assignments.filter((item) => item.task_id === taskId).map((item) => item.id);
      const taskSubmissions = (submissionResult.data ?? []).filter((item) => taskAssignmentIds.includes(item.assignment_id));
      setComments(commentResult.data ?? []);
      setSubmissions(taskSubmissions);
      if (taskAssignmentIds.length) {
        const { data: requestRows, error } = await supabase.from("planner_extension_requests").select("*").in("assignment_id", taskAssignmentIds).order("created_at", { ascending: false });
        if (error) throw error;
        setExtensionRequests(requestRows ?? []);
      } else {
        setExtensionRequests([]);
      }
      if (canOversee && taskAssignmentIds.length) {
        const { data: allTaskVerifications, error } = await supabase
          .from("planner_verifications")
          .select("*")
          .in("assignment_id", taskAssignmentIds);
        if (error) throw error;
        setVerifications(allTaskVerifications ?? []);
      } else {
        setVerifications([]);
      }
      const taskFiles = tasks.find((task) => task.id === taskId)?.attachment_paths ?? [];
      const paths = [...taskFiles, ...taskSubmissions.flatMap((submission) => submission.evidence_paths)];
      const signedUrls = await Promise.all(paths.map(async (path) => {
        const { data, error } = await supabase.storage.from("planner-files").createSignedUrl(path, 3600);
        if (error) throw error;
        return [path, data.signedUrl] as const;
      }));
      setFileUrls(Object.fromEntries(signedUrls));
    } catch (error) {
      toast({ title: "Unable to load task activity", description: errorMessage(error), variant: "destructive" });
    }
  }, [assignments, canOversee, tasks, toast]);

  useEffect(() => {
    if (selectedTaskId) void loadTaskDetails(selectedTaskId);
  }, [loadTaskDetails, selectedTaskId]);

  const getTask = (taskId: string) => tasks.find((task) => task.id === taskId);
  const getPersonName = (userId: string) => {
    const profile = profilesById.get(userId);
    return profile?.display_name || profile?.email || (userId === user?.id ? user.email : null) || "Team member";
  };
  const myTaskIds = useMemo(() => new Set(myAssignments.map((assignment) => assignment.task_id)), [myAssignments]);
  const getProfileRoleLabel = (userId: string) => profileRoles.get(userId)?.map(roleName).join(", ") || "Member";
  const todayKey = getKampalaDateKey(new Date());
  const isOverdue = useCallback((task: Task) => Boolean(task.deadline && task.deadline < todayKey && task.status !== "completed"), [todayKey]);
  const activeTasks = useMemo(() => tasks.filter((task) => !task.archived_at), [tasks]);
  const myTasks = activeTasks.filter((task) => myTaskIds.has(task.id));
  const visibleTaskList = useMemo(() => tasks.filter((task) => {
    if (task.archived_at) return false;
    const scopedAssignments = assignments.filter((assignment) =>
      assignment.task_id === task.id && (activeTab !== "my-tasks" || assignment.assignee_id === user?.id),
    );
    const matchesStatus = statusFilter === "all"
      || (activeTab === "my-tasks"
        ? scopedAssignments.some((assignment) => assignment.status === statusFilter)
        : task.status === statusFilter || scopedAssignments.some((assignment) => assignment.status === statusFilter));
    const matchesPriority = priorityFilter === "all" || task.priority === priorityFilter;
    const matchesCategory = categoryFilter === "all" || task.category === categoryFilter;
    const matchesDepartment = departmentFilter === "all" || task.department === departmentFilter;
    const matchesDeadline = deadlineFilter === "all"
      || (deadlineFilter === "overdue" && isOverdue(task))
      || (deadlineFilter === "upcoming" && Boolean(task.deadline && task.deadline >= todayKey && task.deadline <= getKampalaDateKey(addDays(new Date(), 7))))
      || (deadlineFilter === "unscheduled" && !task.deadline);
    const inScope = activeTab === "my-tasks" ? myTaskIds.has(task.id) : canOversee;
    return inScope && matchesStatus && matchesPriority && matchesCategory && matchesDepartment && matchesDeadline;
  }), [activeTab, assignments, canOversee, categoryFilter, deadlineFilter, departmentFilter, isOverdue, myTaskIds, priorityFilter, statusFilter, tasks, todayKey, user?.id]);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTaskTitle("");
    setTaskDescription("");
    setTaskCategory("General Company Duties");
    setTaskDepartment("");
    setTaskPriority("normal");
    setTaskStartsAt("");
    setTaskDeadline("");
    setTaskStartTime("");
    setTaskEndTime("");
    setTaskInstructions("");
    setTaskReviewer("");
    setTaskRecurrence("");
    setTaskAssignees([]);
    setTaskResponsibilities({});
    setAccountableMember("");
    setTaskFiles([]);
  };

  const editTask = (task: Task) => {
    if (!canManage || task.archived_at) return;
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskDescription(task.description);
    setTaskCategory(task.category);
    setTaskDepartment(task.department);
    setTaskPriority(task.priority);
    setTaskStartsAt(task.starts_at ?? "");
    setTaskDeadline(task.deadline ?? "");
    setTaskStartTime(task.start_time?.slice(0, 5) ?? "");
    setTaskEndTime(task.end_time?.slice(0, 5) ?? "");
    setTaskInstructions(task.instructions);
    setTaskReviewer(task.reviewer_id ?? "");
    setTaskRecurrence(task.recurrence ?? "");
    setTaskFiles([]);
    setShowEventForm(false);
    setShowTaskForm(true);
  };

  const createTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage) return;
    if (!taskTitle.trim() || !taskReviewer || (!editingTaskId && (!taskAssignees.length || !accountableMember))) {
      toast({ title: "Complete the required fields", description: editingTaskId ? "Add a title and reviewer." : "Add a title, reviewer, assignee, and primary accountable member.", variant: "destructive" });
      return;
    }
    if (taskDeadline && taskStartsAt && taskDeadline < taskStartsAt) {
      toast({ title: "Check the task dates", description: "The deadline cannot be before the start date.", variant: "destructive" });
      return;
    }
    const taskId = editingTaskId ?? crypto.randomUUID();
    const uploadedPaths: string[] = [];
    try {
      setSaving(true);
      for (const file of taskFiles) {
        if (!user?.id || file.size <= 0 || file.size > FILE_LIMIT) {
          throw new Error("Each supporting file must be smaller than 25 MB.");
        }
        const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-|-$/g, "") || "attachment";
        const path = `${taskId}/${user.id}/${crypto.randomUUID()}-${safeName}`;
        const { error: uploadError } = await supabase.storage.from("planner-files").upload(path, file, { cacheControl: "3600", upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
      }
      const taskPayload = {
          id: taskId,
          title: taskTitle.trim(),
          description: taskDescription.trim(),
          category: taskCategory,
          department: taskDepartment.trim() || "General",
          priority: taskPriority,
          starts_at: taskStartsAt || null,
          deadline: taskDeadline || null,
          start_time: taskStartTime || null,
          end_time: taskEndTime || null,
          instructions: taskInstructions.trim(),
          reviewer_id: taskReviewer,
          recurrence: taskRecurrence || null,
          attachment_paths: uploadedPaths,
        };
      const { error } = editingTaskId
        ? await supabase.rpc("planner_update_task", { target_task_id: editingTaskId, task_payload: taskPayload })
        : await supabase.rpc("planner_create_task", {
          task_payload: taskPayload,
          assignment_payload: taskAssignees.map((assigneeId) => ({
          assignee_id: assigneeId,
          responsibility: taskResponsibilities[assigneeId]?.trim() ?? "",
          primary_accountable: assigneeId === accountableMember,
          })),
        });
      if (error) throw error;
      toast({ title: editingTaskId ? "Assignment updated" : "Assignment created", description: "Assigned members have been notified." });
      setShowTaskForm(false);
      resetTaskForm();
      await loadPlanner();
    } catch (error) {
      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage.from("planner-files").remove(uploadedPaths);
        if (cleanupError) {
          console.error("Failed to remove Planner attachments after task creation failed:", cleanupError);
        }
      }
      toast({ title: "Unable to create assignment", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const updateProgress = async (assignment: Assignment, progress: number) => {
    const boundedProgress = Math.min(99, Math.max(0, Math.round(progress)));
    const nextStatus = boundedProgress > 0 ? "in_progress" : assignment.status === "returned" ? "returned" : "pending";
    try {
      const { error } = await supabase.from("planner_assignments").update({ progress: boundedProgress, status: nextStatus }).eq("id", assignment.id);
      if (error) throw error;
      toast({ title: "Progress updated" });
      await loadPlanner();
    } catch (error) {
      toast({ title: "Unable to update progress", description: errorMessage(error), variant: "destructive" });
    }
  };

  const postComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTask || !user?.id || !commentText.trim()) return;
    const ownAssignment = selectedAssignments.find((assignment) => assignment.assignee_id === user.id);
    try {
      const { error } = await supabase.from("planner_comments").insert({
        task_id: selectedTask.id,
        assignment_id: ownAssignment?.id ?? null,
        author_id: user.id,
        body: commentText.trim(),
      });
      if (error) throw error;
      setCommentText("");
      await loadTaskDetails(selectedTask.id);
      await loadPlanner();
    } catch (error) {
      toast({ title: "Unable to post comment", description: errorMessage(error), variant: "destructive" });
    }
  };

  const uploadEvidence = async () => {
    if (!selectedTask || !user?.id || !selectedFiles.length) return [];
    const uploaded: string[] = [];
    for (const file of selectedFiles) {
      if (file.size <= 0 || file.size > FILE_LIMIT) throw new Error("Each evidence file must be smaller than 25 MB.");
      const safeName = file.name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-|-$/g, "") || "evidence";
      const path = `${selectedTask.id}/${user.id}/${crypto.randomUUID()}-${safeName}`;
      const { error } = await supabase.storage.from("planner-files").upload(path, file, { cacheControl: "3600", upsert: false });
      if (error) throw error;
      uploaded.push(path);
    }
    return uploaded;
  };

  const submitWork = async (assignment: Assignment) => {
    try {
      setSaving(true);
      const evidencePaths = await uploadEvidence();
      const { error } = await supabase.rpc("planner_submit_work", {
        target_assignment_id: assignment.id,
        submission_notes: submissionNotes.trim(),
        evidence_paths: evidencePaths,
      });
      if (error) throw error;
      toast({ title: "Work submitted", description: "Your reviewer has been notified." });
      setSubmissionNotes("");
      setSelectedFiles([]);
      await loadPlanner();
      if (selectedTaskId) await loadTaskDetails(selectedTaskId);
    } catch (error) {
      toast({ title: "Unable to submit work", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const reviewSubmission = async (submission: Submission, decision: "approved" | "returned") => {
    try {
      setSaving(true);
      const { error } = await supabase.rpc("planner_review_submission", {
        target_submission_id: submission.id,
        review_decision: decision,
        review_feedback: reviewFeedback.trim(),
      });
      if (error) throw error;
      toast({ title: decision === "approved" ? "Work approved" : "Work returned for corrections" });
      setReviewFeedback("");
      await loadPlanner();
      if (selectedTaskId) await loadTaskDetails(selectedTaskId);
    } catch (error) {
      toast({ title: "Unable to review submission", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const requestDeadlineExtension = async (assignment: Assignment) => {
    if (!extensionDeadline || !extensionReason.trim()) {
      toast({ title: "Add a proposed deadline and reason", variant: "destructive" });
      return;
    }
    try {
      const { error } = await supabase.rpc("planner_request_extension", {
        target_assignment_id: assignment.id,
        requested_deadline: extensionDeadline,
        request_reason: extensionReason.trim(),
      });
      if (error) throw error;
      setExtensionDeadline("");
      setExtensionReason("");
      toast({ title: "Extension request sent", description: "Your reviewer has been notified." });
      if (selectedTaskId) await loadTaskDetails(selectedTaskId);
      await loadPlanner();
    } catch (error) {
      toast({ title: "Unable to request an extension", description: errorMessage(error), variant: "destructive" });
    }
  };

  const reviewExtensionRequest = async (request: ExtensionRequest, decision: "approved" | "rejected") => {
    try {
      setSaving(true);
      const { error } = await supabase.rpc("planner_review_extension", {
        target_request_id: request.id,
        review_decision: decision,
        review_feedback: reviewFeedback.trim(),
      });
      if (error) throw error;
      setReviewFeedback("");
      toast({ title: decision === "approved" ? "Deadline extension approved" : "Deadline extension declined" });
      await loadPlanner();
      if (selectedTaskId) await loadTaskDetails(selectedTaskId);
    } catch (error) {
      toast({ title: "Unable to review extension request", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const createEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !user?.id || !eventTitle.trim() || !eventStartsAt || !eventStartTime) return;
    if (eventIsTargeted && !eventParticipants.length) {
      toast({ title: "Choose event participants", description: "Select at least one member or make the event visible to everyone.", variant: "destructive" });
      return;
    }
    try {
      setSaving(true);
      const startsAt = new Date(`${eventStartsAt}T${eventStartTime}:00+03:00`).toISOString();
      const endsAt = eventEndsAt && eventEndTime
        ? new Date(`${eventEndsAt}T${eventEndTime}:00+03:00`).toISOString()
        : null;
      const eventPayload = {
        title: eventTitle.trim(),
        description: eventDescription.trim(),
        event_type: eventType,
        starts_at: startsAt,
        ends_at: endsAt,
        department: eventDepartment.trim() || "General",
        participant_ids: eventIsTargeted ? eventParticipants : [],
        recurrence: eventRecurrence || null,
      };
      const result = editingEventId
        ? await supabase.from("planner_events").update(eventPayload).eq("id", editingEventId)
        : await supabase.from("planner_events").insert({ ...eventPayload, created_by: user.id });
      const { error } = result;
      if (error) throw error;
      toast({ title: editingEventId ? "Calendar event updated" : "Calendar event created" });
      setShowEventForm(false);
      resetEventForm();
      await loadPlanner();
    } catch (error) {
      toast({ title: "Unable to create calendar event", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEventTitle("");
    setEventDescription("");
    setEventType("company");
    setEventStartsAt("");
    setEventStartTime("");
    setEventEndsAt("");
    setEventEndTime("");
    setEventDepartment("");
    setEventRecurrence("");
    setEventIsTargeted(false);
    setEventParticipants([]);
  };

  const deleteTask = async (task: Task) => {
    if (!canManage || task.archived_at || !window.confirm(`Archive "${task.title}"? It will be removed from active views but kept in reports and history.`)) return;
    const { error } = await supabase.rpc("planner_archive_task", { target_task_id: task.id });
    if (error) {
      toast({ title: "Unable to archive assignment", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Assignment archived" });
    setSelectedTaskId(null);
    await loadPlanner();
  };

  const markNotificationRead = async (notification: Notification) => {
    if (notification.read_at) return;
    const { error } = await supabase.from("planner_notifications").update({ read_at: new Date().toISOString() }).eq("id", notification.id);
    if (error) {
      toast({ title: "Unable to update notification", description: error.message, variant: "destructive" });
      return;
    }
    setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item));
  };

  const saveResponsibility = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canManage || !user?.id || !responsibilityMember) return;
    try {
      setSaving(true);
      const { error } = await supabase.from("planner_responsibilities").upsert({
        member_id: responsibilityMember,
        position: responsibilityPosition.trim(),
        department: responsibilityDepartment.trim() || "General",
        responsibilities: responsibilityText.trim(),
        reporting_to: responsibilityReportingTo || null,
        created_by: user.id,
        active: true,
      }, { onConflict: "member_id" });
      if (error) throw error;
      setResponsibilityPosition("");
      setResponsibilityText("");
      setResponsibilityReportingTo("");
      toast({ title: "Responsibility register updated" });
      await loadPlanner();
    } catch (error) {
      toast({ title: "Unable to save responsibility", description: errorMessage(error), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggleResponsibilityActive = async (responsibility: Responsibility) => {
    if (!canManage) return;
    const { error } = await supabase.from("planner_responsibilities").update({ active: !responsibility.active }).eq("id", responsibility.id);
    if (error) {
      toast({ title: "Unable to update responsibility status", description: error.message, variant: "destructive" });
      return;
    }
    await loadPlanner();
  };

  const addNamedValue = async (kind: "category" | "department") => {
    const value = (kind === "category" ? newCategory : newDepartment).trim();
    if (!value) return;
    const table = kind === "category" ? "planner_categories" : "planner_departments";
    const { error } = await supabase.from(table).insert({ name: value, created_by: user?.id ?? null });
    if (error) {
      toast({ title: `Unable to add ${kind}`, description: error.message, variant: "destructive" });
      return;
    }
    if (kind === "category") setNewCategory("");
    else setNewDepartment("");
    await loadPlanner();
  };

  const filteredReports = assignments.filter((assignment) => {
    const task = getTask(assignment.task_id);
    if (!task) return false;
    return (reportMember === "all" || assignment.assignee_id === reportMember)
      && (reportDepartment === "all" || task.department === reportDepartment)
      && (reportCategory === "all" || task.category === reportCategory)
      && (!reportFrom || task.created_at.slice(0, 10) >= reportFrom)
      && (!reportTo || task.created_at.slice(0, 10) <= reportTo);
  });
  const departmentReports = [...new Set(filteredReports.map((assignment) => getTask(assignment.task_id)?.department ?? "General"))]
    .map((department) => {
      const rows = filteredReports.filter((assignment) => getTask(assignment.task_id)?.department === department);
      return {
        department,
        total: rows.length,
        completed: rows.filter((assignment) => assignment.status === "completed").length,
        overdue: rows.filter((assignment) => {
          const task = getTask(assignment.task_id);
          return Boolean(task?.deadline && task.deadline < todayKey && assignment.status !== "completed");
        }).length,
      };
    });
  const reportTotals = {
    total: filteredReports.length,
    completed: filteredReports.filter((item) => item.status === "completed").length,
    overdue: filteredReports.filter((item) => {
      const task = getTask(item.task_id);
      return Boolean(task?.deadline && task.deadline < todayKey && item.status !== "completed");
    }).length,
    returned: verifications.filter((item) => item.decision === "returned" && filteredReports.some((assignment) => assignment.id === item.assignment_id)).length,
  };
  const completionRate = reportTotals.total ? Math.round(reportTotals.completed / reportTotals.total * 100) : 0;
  const dueSoon = (canOversee ? activeTasks : myTasks).filter((task) =>
    task.deadline && task.deadline >= todayKey && task.deadline <= getKampalaDateKey(addDays(new Date(), 7)) && task.status !== "completed",
  );
  const upcomingEvents = events.filter((event) => {
    const eventDate = getKampalaDateKey(new Date(event.starts_at));
    return eventDate >= todayKey && eventDate <= getKampalaDateKey(addDays(new Date(), 7));
  });
  const currentUserTasks = canOversee ? activeTasks : myTasks;
  const counts = {
    total: (canOversee ? assignments : myAssignments).length,
    pending: (canOversee ? assignments : myAssignments).filter((item) => item.status === "pending").length,
    progress: (canOversee ? assignments : myAssignments).filter((item) => item.status === "in_progress").length,
    completed: (canOversee ? assignments : myAssignments).filter((item) => item.status === "completed").length,
    overdue: currentUserTasks.filter(isOverdue).length,
    submitted: (canOversee ? assignments : myAssignments).filter((item) => item.status === "submitted").length,
  };

  const calendarEntries = useMemo<CalendarEntryType[]>(() => {
    const taskEntries = activeTasks.flatMap((task) => {
      const own = assignments.some((assignment) => assignment.task_id === task.id && assignment.assignee_id === user?.id);
      if (!canOversee && !own) return [];
      const rows: CalendarEntryType[] = [];
      if (task.starts_at) rows.push({ id: `${task.id}-start`, date: task.starts_at, title: task.title, kind: "Assignment start", status: task.status, taskId: task.id });
      if (task.deadline) rows.push({ id: `${task.id}-deadline`, date: task.deadline, title: task.title, kind: "Deadline", status: isOverdue(task) ? "overdue" : task.status, taskId: task.id });
      return rows;
    });
    const eventEntries = events.map((event) => ({
      id: event.id,
      date: getKampalaDateKey(new Date(event.starts_at)),
      title: event.title,
      kind: event.event_type,
      status: "scheduled",
      taskId: "",
      event,
    }));
    return [...taskEntries, ...eventEntries].sort((a, b) => a.date.localeCompare(b.date));
  }, [activeTasks, assignments, canOversee, events, isOverdue, user?.id]);
  const calendarCells = useMemo(() => {
    if (calendarMode === "month") {
      const first = startOfWeek(startOfMonth(calendarDate), { weekStartsOn: 1 });
      const last = endOfWeek(endOfMonth(calendarDate), { weekStartsOn: 1 });
      const days: Date[] = [];
      for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
      return days;
    }
    if (calendarMode === "week") {
      const first = startOfWeek(calendarDate, { weekStartsOn: 1 });
      return Array.from({ length: 7 }, (_, index) => addDays(first, index));
    }
    if (calendarMode === "day") return [calendarDate];
    return [];
  }, [calendarDate, calendarMode]);
  const changeCalendarDate = (direction: -1 | 1) => {
    if (calendarMode === "month") setCalendarDate((date) => direction < 0 ? subMonths(date, 1) : addMonths(date, 1));
    else if (calendarMode === "week") setCalendarDate((date) => addDays(date, direction * 7));
    else setCalendarDate((date) => addDays(date, direction));
  };
  const calendarTitle = calendarMode === "month"
    ? format(calendarDate, "MMMM yyyy")
    : calendarMode === "week"
      ? `${format(startOfWeek(calendarDate, { weekStartsOn: 1 }), "d MMM")} – ${format(endOfWeek(calendarDate, { weekStartsOn: 1 }), "d MMM yyyy")}`
      : format(calendarDate, "d MMMM yyyy");

  const deleteEvent = async (event: PlannerEvent) => {
    if (!canManage || !window.confirm(`Delete calendar event "${event.title}"?`)) return;
    const { error } = await supabase.from("planner_events").delete().eq("id", event.id);
    if (error) {
      toast({ title: "Unable to delete event", description: error.message, variant: "destructive" });
      return;
    }
    if (selectedEventId === event.id) setSelectedEventId(null);
    await loadPlanner();
  };

  const editEvent = (event: PlannerEvent) => {
    const start = new Date(event.starts_at);
    const end = event.ends_at ? new Date(event.ends_at) : null;
    const getTime = (date: Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: KAMPALA }).format(date);
    setEditingEventId(event.id);
    setEventTitle(event.title);
    setEventDescription(event.description);
    setEventType(event.event_type);
    setEventStartsAt(getKampalaDateKey(start));
    setEventStartTime(getTime(start));
    setEventEndsAt(end ? getKampalaDateKey(end) : "");
    setEventEndTime(end ? getTime(end) : "");
    setEventDepartment(event.department);
    setEventRecurrence(event.recurrence ?? "");
    setEventIsTargeted(event.participant_ids.length > 0);
    setEventParticipants(event.participant_ids);
    setShowTaskForm(false);
    setShowEventForm(true);
  };

  const selectCalendarEntry = (entry: CalendarEntryType) => {
    if (entry.taskId) {
      setSelectedTaskId(entry.taskId);
      setSelectedEventId(null);
    }
    if (entry.event) {
      setSelectedEventId(entry.event.id);
      setSelectedTaskId(null);
    }
  };

  const submitTopTitle = canOversee ? "Company productivity" : "Your responsibilities";

  return (
    <AdminLayout title="Planner" description="Assignments, schedules, and accountability">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <section className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Pearl Planner</p>
            <h2 className="mt-1 text-2xl font-semibold">{submitTopTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Stay on top of assignments, deadlines, and team updates.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => void loadPlanner()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}Refresh
            </Button>
            {canManage && (
              <>
                <Button type="button" size="sm" onClick={() => { if (!showTaskForm) resetTaskForm(); setShowTaskForm((show) => !show); setShowEventForm(false); }}>
                  <Plus className="h-4 w-4" />New assignment
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => { if (!showEventForm) resetEventForm(); setShowEventForm((show) => !show); setShowTaskForm(false); }}>
                  <CalendarDays className="h-4 w-4" />Schedule event
                </Button>
              </>
            )}
          </div>
        </section>

        {showTaskForm && canManage && (
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3 border-b bg-muted/20">
              <div><CardTitle className="text-base">{editingTaskId ? "Edit assignment" : "Create assignment"}</CardTitle><p className="mt-1 text-sm text-muted-foreground">Set responsibilities, a deadline, and a reviewer.</p></div>
              <Button type="button" variant="ghost" size="sm" onClick={() => { setShowTaskForm(false); resetTaskForm(); }}>Close</Button>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              <form className="space-y-5" onSubmit={createTask}>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2 md:col-span-2"><Label htmlFor="planner-task-title">Task title *</Label><Input id="planner-task-title" required value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="e.g. Prepare monthly operations report" /></div>
                  <div className="space-y-2 md:col-span-2"><Label htmlFor="planner-task-description">Description</Label><Textarea id="planner-task-description" value={taskDescription} onChange={(event) => setTaskDescription(event.target.value)} rows={3} /></div>
                  <div className="space-y-2"><Label>Category</Label><Select value={taskCategory} onValueChange={setTaskCategory}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-2"><Label htmlFor="planner-task-department">Department</Label><Input id="planner-task-department" list="planner-departments" value={taskDepartment} onChange={(event) => setTaskDepartment(event.target.value)} placeholder="General" /><datalist id="planner-departments">{departments.map((department) => <option key={department} value={department} />)}</datalist></div>
                  <div className="space-y-2"><Label>Priority</Label><Select value={taskPriority} onValueChange={setTaskPriority}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="low">Low</SelectItem><SelectItem value="normal">Normal</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="urgent">Urgent</SelectItem></SelectContent></Select></div>
                  <div className="space-y-2"><Label>Reviewer *</Label><Select value={taskReviewer} onValueChange={setTaskReviewer}><SelectTrigger><SelectValue placeholder="Choose a Secretary or Developer" /></SelectTrigger><SelectContent>{reviewerProfiles.map((profile) => <SelectItem key={profile.user_id} value={profile.user_id}>{getPersonName(profile.user_id)} · {getProfileRoleLabel(profile.user_id)}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-2"><Label htmlFor="planner-start-date">Start date</Label><Input id="planner-start-date" type="date" value={taskStartsAt} onChange={(event) => setTaskStartsAt(event.target.value)} /></div>
                  <div className="space-y-2"><Label htmlFor="planner-deadline">Deadline</Label><Input id="planner-deadline" type="date" value={taskDeadline} onChange={(event) => setTaskDeadline(event.target.value)} /></div>
                  <div className="space-y-2"><Label htmlFor="planner-start-time">Start time (Kampala)</Label><Input id="planner-start-time" type="time" value={taskStartTime} onChange={(event) => setTaskStartTime(event.target.value)} /></div>
                  <div className="space-y-2"><Label htmlFor="planner-end-time">End time (Kampala)</Label><Input id="planner-end-time" type="time" value={taskEndTime} onChange={(event) => setTaskEndTime(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Repeat</Label><Select value={taskRecurrence || "none"} onValueChange={(value) => setTaskRecurrence(value === "none" ? "" : value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Does not repeat</SelectItem><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem></SelectContent></Select></div>
                  <div className="space-y-2 md:col-span-2"><Label htmlFor="planner-instructions">Instructions</Label><Textarea id="planner-instructions" value={taskInstructions} onChange={(event) => setTaskInstructions(event.target.value)} rows={3} /></div>
                  <div className="space-y-2 md:col-span-2"><Label htmlFor="planner-task-files">Supporting documents</Label><Input id="planner-task-files" type="file" accept={FILE_TYPES} multiple onChange={(event) => setTaskFiles(Array.from(event.target.files ?? []))} /><p className="text-xs text-muted-foreground">Up to 25 MB per file.</p></div>
                </div>
                {!editingTaskId && <div className="space-y-3">
                  <div><Label>Assigned members *</Label><p className="mt-1 text-xs text-muted-foreground">Choose one primary accountable person. Give each member an individual responsibility.</p></div>
                  {profiles.length === 0 ? <p className="text-sm text-muted-foreground">No approved team members are available.</p> : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {profiles.map((profile) => {
                        const checked = taskAssignees.includes(profile.user_id);
                        return (
                          <div key={profile.user_id} className="rounded-lg border p-3">
                            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                              <Checkbox checked={checked} onCheckedChange={(value) => {
                                setTaskAssignees((current) => {
                                  const next = value === true ? [...current, profile.user_id] : current.filter((id) => id !== profile.user_id);
                                  if (value === true && !accountableMember) setAccountableMember(profile.user_id);
                                  if (value !== true && accountableMember === profile.user_id) setAccountableMember(next[0] ?? "");
                                  return next;
                                });
                              }} />
                              <span>{getPersonName(profile.user_id)}</span><span className="ml-auto text-xs text-muted-foreground">{getProfileRoleLabel(profile.user_id)}</span>
                            </label>
                            {checked && (
                              <div className="mt-3 space-y-2 border-t pt-3">
                                <label className="flex items-center gap-2 text-xs">
                                  <input type="radio" name="primary-accountable" checked={accountableMember === profile.user_id} onChange={() => setAccountableMember(profile.user_id)} />
                                  Primary accountable member
                                </label>
                                <Input aria-label={`Responsibility for ${getPersonName(profile.user_id)}`} value={taskResponsibilities[profile.user_id] ?? ""} onChange={(event) => setTaskResponsibilities((current) => ({ ...current, [profile.user_id]: event.target.value }))} placeholder="Individual responsibility" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>}
                <div className="flex justify-end gap-2 border-t pt-4">
                  <Button type="button" variant="outline" onClick={() => { setShowTaskForm(false); resetTaskForm(); }}>Cancel</Button>
                  <Button type="submit" disabled={saving || (!editingTaskId && !profiles.length)}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingTaskId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}{editingTaskId ? "Update assignment" : "Create assignment"}</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {showEventForm && canManage && (
          <Card>
            <CardHeader className="flex-row items-center justify-between border-b bg-muted/20"><CardTitle className="text-base">{editingEventId ? "Edit Planner event" : "Schedule a Planner event"}</CardTitle><Button type="button" variant="ghost" size="sm" onClick={() => { setShowEventForm(false); resetEventForm(); }}>Close</Button></CardHeader>
            <CardContent className="p-4 sm:p-6">
              <form className="grid gap-4 md:grid-cols-2" onSubmit={createEvent}>
                <div className="space-y-2 md:col-span-2"><Label htmlFor="planner-event-title">Event title *</Label><Input id="planner-event-title" required value={eventTitle} onChange={(event) => setEventTitle(event.target.value)} /></div>
                <div className="space-y-2"><Label>Event type</Label><Select value={eventType} onValueChange={setEventType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="meeting">Meeting</SelectItem><SelectItem value="company">Company activity</SelectItem><SelectItem value="duty">Scheduled duty</SelectItem></SelectContent></Select></div>
                <div className="space-y-2"><Label htmlFor="planner-event-department">Department</Label><Input id="planner-event-department" value={eventDepartment} onChange={(event) => setEventDepartment(event.target.value)} placeholder="General" /></div>
                <div className="space-y-2"><Label htmlFor="planner-event-date">Date *</Label><Input id="planner-event-date" required type="date" value={eventStartsAt} onChange={(event) => setEventStartsAt(event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="planner-event-time">Start time (Kampala) *</Label><Input id="planner-event-time" required type="time" value={eventStartTime} onChange={(event) => setEventStartTime(event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="planner-event-end-date">End date</Label><Input id="planner-event-end-date" type="date" value={eventEndsAt} onChange={(event) => setEventEndsAt(event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="planner-event-end-time">End time (Kampala)</Label><Input id="planner-event-end-time" type="time" value={eventEndTime} onChange={(event) => setEventEndTime(event.target.value)} /></div>
                <div className="space-y-2"><Label>Repeat</Label><Select value={eventRecurrence || "none"} onValueChange={(value) => setEventRecurrence(value === "none" ? "" : value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Does not repeat</SelectItem><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem></SelectContent></Select></div>
                <div className="space-y-2 md:col-span-2"><Label htmlFor="planner-event-description">Description</Label><Textarea id="planner-event-description" value={eventDescription} onChange={(event) => setEventDescription(event.target.value)} rows={2} /></div>
                <label className="flex items-center gap-2 text-sm md:col-span-2"><Checkbox checked={eventIsTargeted} onCheckedChange={(value) => setEventIsTargeted(value === true)} />Limit event to selected members (otherwise all members can see it)</label>
                {eventIsTargeted && <div className="grid gap-2 sm:grid-cols-2 md:col-span-2">{profiles.map((profile) => <label key={profile.user_id} className="flex items-center gap-2 text-sm"><Checkbox checked={eventParticipants.includes(profile.user_id)} onCheckedChange={(value) => setEventParticipants((current) => value === true ? [...current, profile.user_id] : current.filter((id) => id !== profile.user_id))} />{getPersonName(profile.user_id)}</label>)}</div>}
                <div className="md:col-span-2 flex justify-end"><Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : editingEventId ? <Pencil className="h-4 w-4" /> : <CalendarDays className="h-4 w-4" />}{editingEventId ? "Update event" : "Save event"}</Button></div>
              </form>
            </CardContent>
          </Card>
        )}

        <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as PlannerTab)} className="space-y-4">
          <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-lg border bg-card p-1">
            {tabItems.map((item) => <TabsTrigger key={item.value} value={item.value} className="shrink-0">{item.label}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="overview" className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {[
                { label: "Total assignments", value: counts.total, icon: ListTodo },
                { label: "Pending", value: counts.pending, icon: Clock3 },
                { label: "In progress", value: counts.progress, icon: Activity },
                { label: "Completed", value: counts.completed, icon: CheckCircle2 },
                { label: "Overdue", value: counts.overdue, icon: AlertCircle },
                { label: "Awaiting review", value: counts.submitted, icon: ShieldCheck },
              ].map(({ label, value, icon: Icon }) => (
                <Card key={label}><CardContent className="flex items-center gap-3 p-4"><span className="grid h-9 w-9 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="h-4 w-4" /></span><div><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold">{value}</p></div></CardContent></Card>
              ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader className="flex-row items-center justify-between"><CardTitle className="text-base">Upcoming deadlines &amp; events</CardTitle><Button variant="link" size="sm" onClick={() => setActiveTab("calendar")}>Open calendar</Button></CardHeader>
                <CardContent className="space-y-2">
                  {dueSoon.length === 0 && upcomingEvents.length === 0 ? <p className="py-5 text-center text-sm text-muted-foreground">No deadlines or events in the next 7 days.</p> : dueSoon.slice(0, 7).map((task) => (
                    <button key={task.id} type="button" onClick={() => { setSelectedTaskId(task.id); setActiveTab(canOversee ? "all-assignments" : "my-tasks"); }} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted/40">
                      <CalendarDays className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{task.title}</span><span className="shrink-0 text-xs text-muted-foreground">{formatDate(task.deadline)}</span><Badge variant={isOverdue(task) ? "destructive" : "outline"}>{isOverdue(task) ? "Overdue" : statusLabel(task.status)}</Badge>
                    </button>
                  ))}
                  {upcomingEvents.slice(0, 7).map((event) => (
                    <button key={event.id} type="button" onClick={() => { setSelectedTaskId(null); setSelectedEventId(event.id); setActiveTab("calendar"); }} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:bg-muted/40">
                      <CalendarDays className="h-4 w-4 shrink-0 text-amber-600" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{event.title}</span><span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(event.starts_at)}</span><Badge variant="outline">{statusLabel(event.event_type)}</Badge>
                    </button>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex-row items-center justify-between"><CardTitle className="flex items-center gap-2 text-base"><Bell className="h-4 w-4" />Recent notifications</CardTitle>{unreadCount > 0 && <Badge>{unreadCount} unread</Badge>}</CardHeader>
                <CardContent className="space-y-2">
                  {notifications.slice(0, 6).map((notification) => (
                    <button key={notification.id} type="button" onClick={() => { void markNotificationRead(notification); if (notification.task_id) { setSelectedTaskId(notification.task_id); setSelectedEventId(null); setActiveTab(canOversee ? "all-assignments" : "my-tasks"); } else if (notification.event_id) { setSelectedTaskId(null); setSelectedEventId(notification.event_id); setActiveTab("calendar"); } }} className={`flex w-full gap-3 rounded-lg border p-3 text-left ${notification.read_at ? "opacity-70" : "bg-primary/[0.03]"}`}>
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" /><span className="min-w-0 flex-1"><span className="block text-sm">{notification.message}</span><span className="mt-1 block text-xs text-muted-foreground">{formatDateTime(notification.created_at)}</span></span>
                    </button>
                  ))}
                  {notifications.length === 0 && <p className="py-5 text-center text-sm text-muted-foreground">You’re all caught up.</p>}
                </CardContent>
              </Card>
            </div>
            {canOversee && (
              <Card>
                <CardHeader><CardTitle className="text-base">Team workload</CardTitle></CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {profiles.map((profile) => {
                    const memberAssignments = assignments.filter((assignment) => assignment.assignee_id === profile.user_id);
                    return <div key={profile.user_id} className="rounded-lg border p-3"><p className="truncate text-sm font-semibold">{getPersonName(profile.user_id)}</p><p className="mt-1 text-xs text-muted-foreground">{memberAssignments.filter((item) => item.status !== "completed").length} active · {memberAssignments.filter((item) => item.status === "completed").length} completed</p></div>;
                  })}
                  {profiles.length === 0 && <p className="text-sm text-muted-foreground">No team profile data available.</p>}
                </CardContent>
              </Card>
            )}
            {activity.length > 0 && <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Activity className="h-4 w-4" />Recent task activity</CardTitle></CardHeader><CardContent className="space-y-2">{activity.slice(0, 8).map((item) => <div key={item.id} className="flex items-start gap-3 border-b pb-2 last:border-0"><span className="mt-1 h-2 w-2 rounded-full bg-primary/70" /><div className="min-w-0 flex-1"><p className="text-sm">{getPersonName(item.actor_id ?? "")} {statusLabel(item.action).toLowerCase()} <span className="font-medium">{item.task_id ? getTask(item.task_id)?.title ?? "an assignment" : "a task"}</span></p><p className="text-xs text-muted-foreground">{formatDateTime(item.created_at)}</p></div></div>)}</CardContent></Card>}
          </TabsContent>

          <TabsContent value="my-tasks" className="space-y-4">
            <TaskWorkspace
              taskList={visibleTaskList}
              allTasks={tasks}
              assignmentRows={assignments}
              selectedTask={selectedTask}
              selectedTaskId={selectedTaskId}
              setSelectedTaskId={setSelectedTaskId}
              getPersonName={getPersonName}
              isOverdue={isOverdue}
              canManage={canManage}
              canOversee={canOversee}
              userId={user?.id ?? ""}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              priorityFilter={priorityFilter}
              setPriorityFilter={setPriorityFilter}
              categoryFilter={categoryFilter}
              setCategoryFilter={setCategoryFilter}
              departmentFilter={departmentFilter}
              setDepartmentFilter={setDepartmentFilter}
              deadlineFilter={deadlineFilter}
              setDeadlineFilter={setDeadlineFilter}
              categories={categories}
              departments={departments}
              selectedAssignments={selectedAssignments}
              comments={comments}
              submissions={submissions}
              verifications={verifications}
              extensionRequests={extensionRequests}
              profilesById={profilesById}
              fileUrls={fileUrls}
              commentText={commentText}
              setCommentText={setCommentText}
              postComment={postComment}
              updateProgress={updateProgress}
              submissionNotes={submissionNotes}
              setSubmissionNotes={setSubmissionNotes}
              selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles}
              submitWork={submitWork}
              reviewFeedback={reviewFeedback}
              setReviewFeedback={setReviewFeedback}
              reviewSubmission={reviewSubmission}
              extensionDeadline={extensionDeadline}
              setExtensionDeadline={setExtensionDeadline}
              extensionReason={extensionReason}
              setExtensionReason={setExtensionReason}
              requestDeadlineExtension={requestDeadlineExtension}
              reviewExtensionRequest={reviewExtensionRequest}
              saving={saving}
              deleteTask={deleteTask}
              editTask={editTask}
            />
          </TabsContent>

          <TabsContent value="all-assignments" className="space-y-4">
            <TaskWorkspace
              taskList={visibleTaskList}
              allTasks={tasks}
              assignmentRows={assignments}
              selectedTask={selectedTask}
              selectedTaskId={selectedTaskId}
              setSelectedTaskId={setSelectedTaskId}
              getPersonName={getPersonName}
              isOverdue={isOverdue}
              canManage={canManage}
              canOversee={canOversee}
              userId={user?.id ?? ""}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              priorityFilter={priorityFilter}
              setPriorityFilter={setPriorityFilter}
              categoryFilter={categoryFilter}
              setCategoryFilter={setCategoryFilter}
              departmentFilter={departmentFilter}
              setDepartmentFilter={setDepartmentFilter}
              deadlineFilter={deadlineFilter}
              setDeadlineFilter={setDeadlineFilter}
              categories={categories}
              departments={departments}
              selectedAssignments={selectedAssignments}
              comments={comments}
              submissions={submissions}
              verifications={verifications}
              extensionRequests={extensionRequests}
              profilesById={profilesById}
              fileUrls={fileUrls}
              commentText={commentText}
              setCommentText={setCommentText}
              postComment={postComment}
              updateProgress={updateProgress}
              submissionNotes={submissionNotes}
              setSubmissionNotes={setSubmissionNotes}
              selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles}
              submitWork={submitWork}
              reviewFeedback={reviewFeedback}
              setReviewFeedback={setReviewFeedback}
              reviewSubmission={reviewSubmission}
              extensionDeadline={extensionDeadline}
              setExtensionDeadline={setExtensionDeadline}
              extensionReason={extensionReason}
              setExtensionReason={setExtensionReason}
              requestDeadlineExtension={requestDeadlineExtension}
              reviewExtensionRequest={reviewExtensionRequest}
              saving={saving}
              deleteTask={deleteTask}
              editTask={editTask}
            />
          </TabsContent>

          <TabsContent value="calendar" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3 border-b bg-muted/20">
                <div className="flex items-center gap-2"><Button type="button" variant="outline" size="icon" aria-label="Previous period" onClick={() => changeCalendarDate(-1)}><ArrowLeft className="h-4 w-4" /></Button><Button type="button" variant="outline" size="icon" aria-label="Next period" onClick={() => changeCalendarDate(1)}><ArrowRight className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="sm" onClick={() => setCalendarDate(new Date(`${getKampalaDateKey(new Date())}T12:00:00`))}>Today</Button><CardTitle className="ml-1 text-base">{calendarTitle}</CardTitle></div>
                <div className="flex items-center gap-1 rounded-lg border bg-background p-1">{(["month", "week", "day", "agenda"] as const).map((mode) => <Button key={mode} type="button" size="sm" variant={calendarMode === mode ? "default" : "ghost"} onClick={() => setCalendarMode(mode)}>{mode[0].toUpperCase() + mode.slice(1)}</Button>)}</div>
              </CardHeader>
              <CardContent className="p-3 sm:p-5">
                {calendarMode === "month" && <div className="mb-2 grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div key={day} className="py-2">{day}</div>)}</div>}
                {calendarMode === "agenda" ? (
                  <div className="space-y-2">{calendarEntries.filter((entry) => entry.date >= todayKey || (entry.kind === "Deadline" && entry.status === "overdue")).map((entry) => <CalendarEntry key={entry.id} entry={entry} onSelect={() => selectCalendarEntry(entry)} canManage={canManage} onDelete={entry.event ? () => void deleteEvent(entry.event) : undefined} onEdit={entry.event ? () => editEvent(entry.event!) : undefined} />)}{calendarEntries.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No scheduled events or task dates.</p>}</div>
                ) : (
                  <div className={`grid gap-2 ${calendarMode === "month" ? "grid-cols-7" : "grid-cols-1"}`}>
                    {calendarCells.map((cell) => {
                      const key = format(cell, "yyyy-MM-dd");
                      const dayEntries = calendarEntries.filter((entry) => entry.date === key);
                      return <div key={key} className={`min-h-28 rounded-lg border p-2 ${calendarMode === "month" && !isSameMonth(cell, calendarDate) ? "bg-muted/30 text-muted-foreground" : ""} ${isSameDay(cell, new Date(`${todayKey}T12:00:00`)) ? "border-primary/50 bg-primary/[0.03]" : ""}`}>
                        <div className="mb-2 text-xs font-semibold">{format(cell, calendarMode === "month" ? "d" : "EEEE, d MMM")}</div>
                        <div className="space-y-1">{dayEntries.slice(0, calendarMode === "month" ? 3 : undefined).map((entry) => <CalendarEntry key={entry.id} entry={entry} onSelect={() => selectCalendarEntry(entry)} canManage={canManage} onDelete={entry.event ? () => void deleteEvent(entry.event) : undefined} onEdit={entry.event ? () => editEvent(entry.event!) : undefined} compact />)}{dayEntries.length > 3 && <p className="text-[10px] text-muted-foreground">+{dayEntries.length - 3} more</p>}</div>
                      </div>;
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
            {selectedEvent && <Card><CardHeader className="flex-row items-start justify-between gap-3"><div><CardTitle className="text-base">{selectedEvent.title}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{statusLabel(selectedEvent.event_type)} · {selectedEvent.department}</p></div><div className="flex gap-1">{canManage && <><Button type="button" size="sm" variant="outline" onClick={() => editEvent(selectedEvent)}>Edit event</Button><Button type="button" size="icon" variant="ghost" aria-label="Delete event" onClick={() => void deleteEvent(selectedEvent)}><Trash2 className="h-4 w-4 text-destructive" /></Button></>}<Button type="button" size="icon" variant="ghost" aria-label="Close event details" onClick={() => setSelectedEventId(null)}><ArrowLeft className="h-4 w-4" /></Button></div></CardHeader><CardContent className="grid gap-3 border-t p-4 sm:grid-cols-2"><div><p className="text-xs text-muted-foreground">Starts</p><p className="text-sm font-medium">{formatDateTime(selectedEvent.starts_at)}</p></div>{selectedEvent.ends_at && <div><p className="text-xs text-muted-foreground">Ends</p><p className="text-sm font-medium">{formatDateTime(selectedEvent.ends_at)}</p></div>}{selectedEvent.recurrence && <div><p className="text-xs text-muted-foreground">Repeats</p><p className="text-sm">{statusLabel(selectedEvent.recurrence)}</p></div>}<div className="sm:col-span-2"><p className="whitespace-pre-wrap text-sm">{selectedEvent.description || "No description provided."}</p></div><p className="text-xs text-muted-foreground sm:col-span-2">{selectedEvent.participant_ids.length ? `Participants: ${selectedEvent.participant_ids.map(getPersonName).join(", ")}` : "Visible to all Planner members"}</p></CardContent></Card>}
            {selectedTask && <TaskWorkspace
              taskList={[selectedTask]} allTasks={tasks} assignmentRows={assignments} selectedTask={selectedTask} selectedTaskId={selectedTaskId}
              setSelectedTaskId={setSelectedTaskId} getPersonName={getPersonName} isOverdue={isOverdue} canManage={canManage} canOversee={canOversee}
              userId={user?.id ?? ""} statusFilter={statusFilter} setStatusFilter={setStatusFilter} priorityFilter={priorityFilter}
              setPriorityFilter={setPriorityFilter} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter}
              departmentFilter={departmentFilter} setDepartmentFilter={setDepartmentFilter} deadlineFilter={deadlineFilter}
              setDeadlineFilter={setDeadlineFilter} categories={categories} departments={departments}
              selectedAssignments={selectedAssignments} comments={comments} submissions={submissions} verifications={verifications} extensionRequests={extensionRequests}
              profilesById={profilesById} fileUrls={fileUrls} commentText={commentText} setCommentText={setCommentText} postComment={postComment}
              updateProgress={updateProgress} submissionNotes={submissionNotes} setSubmissionNotes={setSubmissionNotes} selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles} submitWork={submitWork} reviewFeedback={reviewFeedback} setReviewFeedback={setReviewFeedback}
              reviewSubmission={reviewSubmission} extensionDeadline={extensionDeadline} setExtensionDeadline={setExtensionDeadline}
              extensionReason={extensionReason} setExtensionReason={setExtensionReason} requestDeadlineExtension={requestDeadlineExtension}
              reviewExtensionRequest={reviewExtensionRequest} saving={saving} deleteTask={deleteTask} editTask={editTask}
            />}
          </TabsContent>

          <TabsContent value="team" className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.8fr)]">
              <Card>
                <CardHeader><CardTitle className="text-base">Permanent responsibilities</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {responsibilities.map((item) => <div key={item.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-semibold">{getPersonName(item.member_id)}{item.position ? ` · ${item.position}` : ""}</p><p className="text-xs text-muted-foreground">{item.department}{item.reporting_to ? ` · Reports to ${getPersonName(item.reporting_to)}` : ""}</p></div><div className="flex items-center gap-2"><Badge variant={item.active ? "default" : "outline"}>{item.active ? "Active" : "Inactive"}</Badge>{canManage && <Button type="button" size="sm" variant="ghost" onClick={() => void toggleResponsibilityActive(item)}>{item.active ? "Deactivate" : "Reactivate"}</Button>}</div></div><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.responsibilities || "No responsibilities recorded."}</p></div>)}
                  {responsibilities.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No permanent responsibilities have been added.</p>}
                </CardContent>
              </Card>
              {canManage && <div className="space-y-4">
                <Card><CardHeader><CardTitle className="text-base">Update responsibility register</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={saveResponsibility}>
                  <div className="space-y-2"><Label>Team member</Label><Select value={responsibilityMember} onValueChange={setResponsibilityMember}><SelectTrigger><SelectValue placeholder="Select member" /></SelectTrigger><SelectContent>{profiles.map((profile) => <SelectItem key={profile.user_id} value={profile.user_id}>{getPersonName(profile.user_id)}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-2"><Label htmlFor="planner-position">Official position</Label><Input id="planner-position" value={responsibilityPosition} onChange={(event) => setResponsibilityPosition(event.target.value)} /></div>
                  <div className="space-y-2"><Label htmlFor="planner-responsibility-dept">Department</Label><Input id="planner-responsibility-dept" value={responsibilityDepartment} onChange={(event) => setResponsibilityDepartment(event.target.value)} /></div>
                  <div className="space-y-2"><Label>Reporting authority</Label><Select value={responsibilityReportingTo || "none"} onValueChange={(value) => setResponsibilityReportingTo(value === "none" ? "" : value)}><SelectTrigger><SelectValue placeholder="No reporting manager" /></SelectTrigger><SelectContent><SelectItem value="none">No reporting manager</SelectItem>{profiles.filter((profile) => profile.user_id !== responsibilityMember).map((profile) => <SelectItem key={profile.user_id} value={profile.user_id}>{getPersonName(profile.user_id)}</SelectItem>)}</SelectContent></Select></div>
                  <div className="space-y-2"><Label htmlFor="planner-responsibilities">Permanent responsibilities</Label><Textarea id="planner-responsibilities" value={responsibilityText} onChange={(event) => setResponsibilityText(event.target.value)} rows={4} /></div>
                  <Button type="submit" disabled={saving || !responsibilityMember}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}Save member responsibilities</Button>
                </form></CardContent></Card>
                <Card><CardHeader><CardTitle className="text-base">Manage categories and departments</CardTitle></CardHeader><CardContent className="space-y-4">
                  <div className="flex gap-2"><Input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="New task category" /><Button type="button" variant="outline" onClick={() => void addNamedValue("category")}>Add</Button></div>
                  <div className="flex gap-2"><Input value={newDepartment} onChange={(event) => setNewDepartment(event.target.value)} placeholder="New department" /><Button type="button" variant="outline" onClick={() => void addNamedValue("department")}>Add</Button></div>
                  <div className="flex flex-wrap gap-1">{categories.map((category) => <Badge key={category} variant="outline">{category}</Badge>)}</div>
                </CardContent></Card>
              </div>}
            </div>
          </TabsContent>

          <TabsContent value="verification" className="space-y-4">
            <Card><CardHeader><CardTitle className="text-base">Submissions awaiting review</CardTitle></CardHeader><CardContent className="space-y-3">
              {assignments.filter((assignment) => assignment.status === "submitted").map((assignment) => {
                const task = getTask(assignment.task_id);
                const submission = submissions.find((item) => item.assignment_id === assignment.id);
                return <div key={assignment.id} className="rounded-lg border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{task?.title ?? "Assignment"}</p><p className="mt-1 text-sm text-muted-foreground">{getPersonName(assignment.assignee_id)} · {formatDate(task?.deadline ?? null)}</p><p className="mt-2 text-sm">{submission?.notes || "No submission note provided."}</p></div><Button type="button" onClick={() => { setSelectedTaskId(assignment.task_id); setActiveTab("all-assignments"); }}>Review details</Button></div></div>;
              })}
              {assignments.every((assignment) => assignment.status !== "submitted") && <p className="py-8 text-center text-sm text-muted-foreground">Nothing is awaiting verification.</p>}
            </CardContent></Card>
            {selectedTask && <TaskWorkspace
              taskList={[selectedTask]} allTasks={tasks} assignmentRows={assignments} selectedTask={selectedTask} selectedTaskId={selectedTaskId}
              setSelectedTaskId={setSelectedTaskId} getPersonName={getPersonName} isOverdue={isOverdue} canManage={canManage} canOversee={canOversee}
              userId={user?.id ?? ""} statusFilter={statusFilter} setStatusFilter={setStatusFilter} priorityFilter={priorityFilter}
              setPriorityFilter={setPriorityFilter} categoryFilter={categoryFilter} setCategoryFilter={setCategoryFilter}
              departmentFilter={departmentFilter} setDepartmentFilter={setDepartmentFilter} deadlineFilter={deadlineFilter}
              setDeadlineFilter={setDeadlineFilter} categories={categories} departments={departments}
              selectedAssignments={selectedAssignments} comments={comments} submissions={submissions} verifications={verifications} extensionRequests={extensionRequests}
              profilesById={profilesById} fileUrls={fileUrls} commentText={commentText} setCommentText={setCommentText} postComment={postComment}
              updateProgress={updateProgress} submissionNotes={submissionNotes} setSubmissionNotes={setSubmissionNotes} selectedFiles={selectedFiles}
              setSelectedFiles={setSelectedFiles} submitWork={submitWork} reviewFeedback={reviewFeedback} setReviewFeedback={setReviewFeedback}
              reviewSubmission={reviewSubmission} extensionDeadline={extensionDeadline} setExtensionDeadline={setExtensionDeadline}
              extensionReason={extensionReason} setExtensionReason={setExtensionReason} requestDeadlineExtension={requestDeadlineExtension}
              reviewExtensionRequest={reviewExtensionRequest} saving={saving} deleteTask={deleteTask} editTask={editTask}
            />}
          </TabsContent>

          <TabsContent value="reports" className="space-y-4">
            <Card><CardHeader><CardTitle className="text-base">Productivity report filters</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <Select value={reportMember} onValueChange={setReportMember}><SelectTrigger aria-label="Filter by member"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All members</SelectItem>{profiles.map((profile) => <SelectItem key={profile.user_id} value={profile.user_id}>{getPersonName(profile.user_id)}</SelectItem>)}</SelectContent></Select>
              <Select value={reportDepartment} onValueChange={setReportDepartment}><SelectTrigger aria-label="Filter by department"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All departments</SelectItem>{departments.map((department) => <SelectItem key={department} value={department}>{department}</SelectItem>)}</SelectContent></Select>
              <Select value={reportCategory} onValueChange={setReportCategory}><SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select>
              <Input aria-label="Report start date" type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} />
              <Input aria-label="Report end date" type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} />
            </CardContent></Card>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[["Assignments", reportTotals.total], ["Completed", reportTotals.completed], ["Overdue", reportTotals.overdue], ["Returned for corrections", reportTotals.returned], ["Completion rate", `${completionRate}%`]].map(([label, value]) => <Card key={String(label)}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></CardContent></Card>)}
            </div>
            <Card><CardHeader><CardTitle className="text-base">Member workload and outcomes</CardTitle></CardHeader><CardContent className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="py-2 pr-3">Member</th><th className="py-2 pr-3">Assignments</th><th className="py-2 pr-3">Completed</th><th className="py-2 pr-3">On time</th><th className="py-2 pr-3">Overdue</th><th className="py-2">Returned</th></tr></thead><tbody>
                {profiles.filter((profile) => reportMember === "all" || reportMember === profile.user_id).map((profile) => {
                  const rows = filteredReports.filter((item) => item.assignee_id === profile.user_id);
                  const completed = rows.filter((item) => item.status === "completed");
                  const onTime = completed.filter((item) => { const task = getTask(item.task_id); return !task?.deadline || !item.completed_at || getKampalaDateKey(new Date(item.completed_at)) <= task.deadline; }).length;
                  const late = rows.filter((item) => { const task = getTask(item.task_id); return Boolean(task?.deadline && task.deadline < todayKey && item.status !== "completed"); }).length;
                  const returned = verifications.filter((review) => review.decision === "returned" && rows.some((item) => item.id === review.assignment_id)).length;
                  return <tr key={profile.user_id} className="border-b last:border-0"><td className="py-3 pr-3 font-medium">{getPersonName(profile.user_id)}</td><td className="py-3 pr-3">{rows.length}</td><td className="py-3 pr-3">{completed.length}</td><td className="py-3 pr-3">{onTime}</td><td className="py-3 pr-3">{late}</td><td className="py-3">{returned}</td></tr>;
                })}
              </tbody></table>
            </CardContent></Card>
            <Card><CardHeader><CardTitle className="text-base">Department productivity</CardTitle></CardHeader><CardContent className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm"><thead><tr className="border-b text-xs text-muted-foreground"><th className="py-2 pr-3">Department</th><th className="py-2 pr-3">Assignments</th><th className="py-2 pr-3">Completed</th><th className="py-2">Overdue</th></tr></thead><tbody>
                {departmentReports.map((report) => <tr key={report.department} className="border-b last:border-0"><td className="py-3 pr-3 font-medium">{report.department}</td><td className="py-3 pr-3">{report.total}</td><td className="py-3 pr-3">{report.completed}</td><td className="py-3">{report.overdue}</td></tr>)}
                {departmentReports.length === 0 && <tr><td colSpan={4} className="py-5 text-center text-muted-foreground">No assignments match the selected report filters.</td></tr>}
              </tbody></table>
            </CardContent></Card>
          </TabsContent>
        </Tabs>
        {loading && <div className="flex items-center justify-center gap-2 py-4 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading Planner data…</div>}
      </div>
    </AdminLayout>
  );
}

type CalendarEntryType = {
  id: string;
  date: string;
  title: string;
  kind: string;
  status: string;
  taskId: string;
  event?: PlannerEvent;
};

function CalendarEntry({ entry, onSelect, canManage, onDelete, onEdit, compact = false }: {
  entry: CalendarEntryType;
  onSelect: () => void;
  canManage: boolean;
  onDelete?: () => void;
  onEdit?: () => void;
  compact?: boolean;
}) {
  return (
    <div className={`flex items-center gap-1 rounded-md border px-1.5 py-1 text-left ${compact ? "text-[10px]" : "text-xs"}`}>
      <button type="button" onClick={onSelect} className="min-w-0 flex-1 truncate text-left">
        <span className="font-medium">{entry.title}</span><span className="ml-1 text-muted-foreground">{entry.kind}</span>
        {entry.event && <span className="ml-1 text-muted-foreground">{new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: KAMPALA }).format(new Date(entry.event.starts_at))}</span>}
      </button>
      {canManage && onEdit && <button type="button" aria-label={`Edit ${entry.title}`} onClick={onEdit} className="text-muted-foreground hover:text-primary"><Pencil className="h-3 w-3" /></button>}
      {canManage && onDelete && <button type="button" aria-label={`Delete ${entry.title}`} onClick={onDelete} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-3 w-3" /></button>}
    </div>
  );
}

function TaskWorkspace(props: {
  taskList: Task[];
  allTasks: Task[];
  assignmentRows: Assignment[];
  selectedTask: Task | null;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;
  getPersonName: (id: string) => string;
  isOverdue: (task: Task) => boolean;
  canManage: boolean;
  canOversee: boolean;
  userId: string;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  priorityFilter: string;
  setPriorityFilter: (value: string) => void;
  categoryFilter: string;
  setCategoryFilter: (value: string) => void;
  departmentFilter: string;
  setDepartmentFilter: (value: string) => void;
  deadlineFilter: string;
  setDeadlineFilter: (value: string) => void;
  categories: string[];
  departments: string[];
  selectedAssignments: Assignment[];
  comments: PlannerComment[];
  submissions: Submission[];
  verifications: Verification[];
  extensionRequests: ExtensionRequest[];
  profilesById: Map<string, Profile>;
  fileUrls: Record<string, string>;
  commentText: string;
  setCommentText: (value: string) => void;
  postComment: (event: FormEvent<HTMLFormElement>) => void;
  updateProgress: (assignment: Assignment, progress: number) => void;
  submissionNotes: string;
  setSubmissionNotes: (value: string) => void;
  selectedFiles: File[];
  setSelectedFiles: (files: File[]) => void;
  submitWork: (assignment: Assignment) => void;
  reviewFeedback: string;
  setReviewFeedback: (value: string) => void;
  reviewSubmission: (submission: Submission, decision: "approved" | "returned") => void;
  extensionDeadline: string;
  setExtensionDeadline: (value: string) => void;
  extensionReason: string;
  setExtensionReason: (value: string) => void;
  requestDeadlineExtension: (assignment: Assignment) => Promise<void>;
  reviewExtensionRequest: (request: ExtensionRequest, decision: "approved" | "rejected") => Promise<void>;
  saving: boolean;
  deleteTask: (task: Task) => void;
  editTask: (task: Task) => void;
}) {
  const {
    taskList, assignmentRows, selectedTask, selectedTaskId, setSelectedTaskId, getPersonName, isOverdue,
    canManage, canOversee, userId, statusFilter, setStatusFilter, priorityFilter, setPriorityFilter,
    categoryFilter, setCategoryFilter, departmentFilter, setDepartmentFilter, deadlineFilter, setDeadlineFilter,
    categories, departments, selectedAssignments, comments, submissions, verifications,
    extensionRequests, extensionDeadline, setExtensionDeadline, extensionReason, setExtensionReason,
    requestDeadlineExtension, reviewExtensionRequest, editTask,
    fileUrls, commentText, setCommentText, postComment, updateProgress, submissionNotes, setSubmissionNotes,
    selectedFiles, setSelectedFiles, submitWork, reviewFeedback, setReviewFeedback, reviewSubmission, saving, deleteTask,
  } = props;
  const myAssignment = selectedAssignments.find((assignment) => assignment.assignee_id === userId);
  const [progressDraft, setProgressDraft] = useState(myAssignment?.progress ?? 0);

  useEffect(() => {
    setProgressDraft(myAssignment?.progress ?? 0);
  }, [myAssignment?.id, myAssignment?.progress]);

  return (
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <Card className="min-w-0">
        <CardHeader className="border-b bg-muted/20"><CardTitle className="text-base">{canOversee ? "Assignments" : "My assignments"}</CardTitle></CardHeader>
        <CardContent className="space-y-3 p-3 sm:p-4">
          <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger aria-label="Filter by status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{["assigned", "pending", "in_progress", "submitted", "completed", "returned"].map((status) => <SelectItem key={status} value={status}>{statusLabel(status)}</SelectItem>)}</SelectContent></Select>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}><SelectTrigger aria-label="Filter by priority"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All priorities</SelectItem>{["low", "normal", "high", "urgent"].map((priority) => <SelectItem key={priority} value={priority}>{statusLabel(priority)}</SelectItem>)}</SelectContent></Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}><SelectTrigger aria-label="Filter by category"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}</SelectContent></Select>
            <Select value={departmentFilter} onValueChange={setDepartmentFilter}><SelectTrigger aria-label="Filter by department"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All departments</SelectItem>{departments.map((department) => <SelectItem key={department} value={department}>{department}</SelectItem>)}</SelectContent></Select>
            <Select value={deadlineFilter} onValueChange={setDeadlineFilter}><SelectTrigger aria-label="Filter by deadline"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All deadlines</SelectItem><SelectItem value="upcoming">Due in 7 days</SelectItem><SelectItem value="overdue">Overdue</SelectItem><SelectItem value="unscheduled">No deadline</SelectItem></SelectContent></Select>
          </div>
          <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
            {taskList.map((task) => {
              const rows = assignmentRows.filter((assignment) => assignment.task_id === task.id);
              return <button key={task.id} type="button" onClick={() => setSelectedTaskId(task.id)} className={`w-full rounded-lg border p-3 text-left transition hover:bg-muted/30 ${selectedTaskId === task.id ? "border-primary/50 bg-primary/[0.03]" : ""}`}>
                <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{task.title}</p><p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{task.description || task.instructions || "No description provided."}</p></div><Badge variant={isOverdue(task) ? "destructive" : statusVariant(task.status)}>{isOverdue(task) ? "Overdue" : statusLabel(task.status)}</Badge></div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground"><span>{task.category}</span><span>·</span><span>{task.department}</span><span>·</span><span>{task.priority} priority</span><span className="ml-auto">Due {formatDate(task.deadline)}</span></div>
                <p className="mt-2 truncate text-xs text-muted-foreground">{rows.map((row) => getPersonName(row.assignee_id)).join(", ")}</p>
              </button>;
            })}
            {taskList.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No assignments match these filters.</p>}
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0">
        {selectedTask ? (
          <>
            <CardHeader className="border-b bg-muted/20">
              <div className="flex items-start justify-between gap-2"><div className="min-w-0"><CardTitle className="text-base">{selectedTask.title}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{selectedTask.category} · {selectedTask.department}</p></div><div className="flex items-center gap-1">{selectedTask.archived_at && <Badge variant="outline">Archived</Badge>}<Badge variant={isOverdue(selectedTask) ? "destructive" : statusVariant(selectedTask.status)}>{isOverdue(selectedTask) ? "Overdue" : statusLabel(selectedTask.status)}</Badge>{canManage && !selectedTask.archived_at && <><Button type="button" variant="ghost" size="icon" aria-label="Edit assignment" onClick={() => editTask(selectedTask)}><Pencil className="h-4 w-4" /></Button><Button type="button" variant="ghost" size="icon" aria-label="Archive assignment" onClick={() => void deleteTask(selectedTask)}><Archive className="h-4 w-4 text-destructive" /></Button></>}<Button type="button" variant="ghost" size="icon" aria-label="Close assignment details" onClick={() => setSelectedTaskId(null)}><ArrowLeft className="h-4 w-4" /></Button></div></div>
            </CardHeader>
            <CardContent className="max-h-[75vh] space-y-5 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div><p className="text-xs text-muted-foreground">Priority</p><p className="text-sm font-medium">{statusLabel(selectedTask.priority)}</p></div>
                <div><p className="text-xs text-muted-foreground">Deadline</p><p className="text-sm font-medium">{formatDate(selectedTask.deadline)}</p></div>
                {selectedTask.starts_at && <div><p className="text-xs text-muted-foreground">Starts</p><p className="text-sm font-medium">{formatDate(selectedTask.starts_at)}{selectedTask.start_time ? ` · ${selectedTask.start_time.slice(0, 5)} Kampala` : ""}</p></div>}
                <div><p className="text-xs text-muted-foreground">Reviewer</p><p className="text-sm font-medium">{selectedTask.reviewer_id ? getPersonName(selectedTask.reviewer_id) : "Not assigned"}</p></div>
              </div>
              {selectedTask.description && <p className="whitespace-pre-wrap text-sm">{selectedTask.description}</p>}
              {selectedTask.instructions && <div className="rounded-lg bg-muted/30 p-3"><p className="text-xs font-semibold">Instructions</p><p className="mt-1 whitespace-pre-wrap text-sm">{selectedTask.instructions}</p></div>}
              {selectedTask.attachment_paths.length > 0 && <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Supporting documents</p>{selectedTask.attachment_paths.map((path) => <a key={path} href={fileUrls[path]} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm text-primary underline"><FileText className="h-4 w-4" />{path.split("/").pop()}</a>)}</div>}
              <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Individual responsibilities</p>{selectedAssignments.map((assignment) => <div key={assignment.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{getPersonName(assignment.assignee_id)} {assignment.primary_accountable && <Badge variant="outline" className="ml-1">Accountable</Badge>}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.responsibility || "Responsibility not specified"}</p></div><Badge variant={statusVariant(assignment.status)}>{statusLabel(assignment.status)} · {assignment.progress}%</Badge></div>)}</div>
              {myAssignment && !selectedTask.archived_at && !["submitted", "completed"].includes(myAssignment.status) && <div className="space-y-3 rounded-lg border bg-muted/15 p-3"><p className="text-sm font-semibold">Update your progress</p><div className="flex items-center gap-3"><Input type="range" min="0" max="99" value={progressDraft} onChange={(event) => setProgressDraft(Number(event.target.value))} aria-label="Task progress" /><span className="w-10 text-right text-sm tabular-nums">{progressDraft}%</span><Button type="button" size="sm" variant="outline" onClick={() => void updateProgress(myAssignment, progressDraft)} disabled={progressDraft === myAssignment.progress}>Save</Button></div><Textarea value={submissionNotes} onChange={(event) => setSubmissionNotes(event.target.value)} placeholder="Completion notes or evidence summary" rows={2} /><Input type="file" accept={FILE_TYPES} multiple aria-label="Attach completion evidence" onChange={(event) => setSelectedFiles(Array.from(event.target.files ?? []))} /><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{selectedFiles.length} evidence file(s) selected</p><Button type="button" size="sm" onClick={() => void submitWork(myAssignment)} disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Submit for verification</Button></div></div>}
              {myAssignment && !selectedTask.archived_at && !["submitted", "completed"].includes(myAssignment.status) && <div className="space-y-2 rounded-lg border p-3"><p className="text-sm font-semibold">Request a deadline extension</p><div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"><Input type="date" aria-label="Requested deadline" value={extensionDeadline} onChange={(event) => setExtensionDeadline(event.target.value)} /><Input aria-label="Reason for extension request" value={extensionReason} onChange={(event) => setExtensionReason(event.target.value)} placeholder="Reason for request" /><Button type="button" size="sm" variant="outline" onClick={() => void requestDeadlineExtension(myAssignment)}>Request</Button></div></div>}
              {extensionRequests.filter((request) => selectedAssignments.some((assignment) => assignment.id === request.assignment_id)).length > 0 && <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Deadline extension requests</p>{extensionRequests.filter((request) => selectedAssignments.some((assignment) => assignment.id === request.assignment_id)).map((request) => <div key={request.id} className="space-y-2 rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{getPersonName(request.requested_by)} · proposed {formatDate(request.requested_deadline)}</p><Badge variant={statusVariant(request.status)}>{statusLabel(request.status)}</Badge></div><p className="text-sm">{request.reason}</p>{request.feedback && <p className="text-sm text-muted-foreground">Reviewer: {request.feedback}</p>}{canManage && request.status === "pending" && <div className="flex justify-end gap-2"><Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void reviewExtensionRequest(request, "rejected")}>Decline</Button><Button type="button" size="sm" disabled={saving} onClick={() => void reviewExtensionRequest(request, "approved")}><Check className="h-4 w-4" />Approve</Button></div>}</div>)}</div>}
              {submissions.length > 0 && <div className="space-y-3"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Submissions and verification history</p>{submissions.map((submission) => {
                const assignment = selectedAssignments.find((item) => item.id === submission.assignment_id);
                const review = verifications.find((item) => item.submission_id === submission.id);
                return <div key={submission.id} className="space-y-2 rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{getPersonName(submission.submitted_by)} · {formatDateTime(submission.created_at)}</p>{review && <Badge variant={statusVariant(review.decision)}>{statusLabel(review.decision)}</Badge>}</div>{submission.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{submission.notes}</p>}{submission.evidence_paths.map((path) => <a key={path} href={fileUrls[path]} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-xs text-primary underline"><FileText className="h-3.5 w-3.5" />{path.split("/").pop()}</a>)}{review?.feedback && <p className="rounded bg-muted/30 p-2 text-sm">Reviewer feedback: {review.feedback}</p>}{canManage && assignment?.status === "submitted" && <div className="space-y-2 border-t pt-3"><Textarea value={reviewFeedback} onChange={(event) => setReviewFeedback(event.target.value)} placeholder="Feedback (required when returning for corrections)" rows={2} /><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="outline" onClick={() => void reviewSubmission(submission, "returned")} disabled={saving || !reviewFeedback.trim()}><ArrowLeft className="h-4 w-4" />Return for corrections</Button><Button type="button" size="sm" onClick={() => void reviewSubmission(submission, "approved")} disabled={saving}><Check className="h-4 w-4" />Approve</Button></div></div>}</div>;
              })}</div>}
              <div className="space-y-3 border-t pt-4"><p className="flex items-center gap-2 text-sm font-semibold"><MessageSquare className="h-4 w-4" />Progress comments</p><div className="space-y-2">{comments.map((comment) => <div key={comment.id} className="rounded-lg bg-muted/30 p-3"><div className="flex justify-between gap-2"><span className="text-xs font-medium">{getPersonName(comment.author_id)}</span><time className="text-[11px] text-muted-foreground">{formatDateTime(comment.created_at)}</time></div><p className="mt-1 whitespace-pre-wrap text-sm">{comment.body}</p></div>)}{comments.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}</div><form className="flex items-start gap-2" onSubmit={postComment}><Textarea value={commentText} onChange={(event) => setCommentText(event.target.value)} placeholder="Add a progress update or ask a question" rows={2} /><Button type="submit" size="icon" aria-label="Post comment" disabled={!commentText.trim()}><Send className="h-4 w-4" /></Button></form></div>
            </CardContent>
          </>
        ) : <CardContent className="flex min-h-72 flex-col items-center justify-center gap-2 p-8 text-center"><FileText className="h-8 w-8 text-muted-foreground/60" /><p className="font-medium">Select an assignment</p><p className="max-w-sm text-sm text-muted-foreground">View task details, update progress, add comments, submit evidence, or review work.</p></CardContent>}
      </Card>
    </div>
  );
}
