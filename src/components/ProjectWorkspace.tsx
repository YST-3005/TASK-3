import { useEffect, useState, useCallback, useMemo, useRef, type FormEvent } from 'react';
import {
  Plus,
  Bell,
  Search,
  Calendar,
  MessageSquare,
  CheckSquare,
  FolderPlus,
  Trash2,
  X,
  Users,
} from 'lucide-react';
import { apiRequest, getAuthToken, formatRelativeTime } from '../api';
import { Avatar } from './Avatar';
import { TaskDetailModal } from './TaskDetailModal';
import { OverviewPanel } from './OverviewPanel';
import type {
  NotificationItem,
  Project,
  ProjectTask,
  PublicUser,
  TaskPriority,
  TaskStatus,
  WorkspaceState,
} from '../types';

export type WorkspaceView = 'board' | 'list' | 'overview';

interface ProjectWorkspaceProps {
  view: WorkspaceView;
  user: PublicUser | null;
  onRequestAuth: (reason?: string) => void;
}

const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'in_review', label: 'In Review' },
  { key: 'done', label: 'Done' },
];

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];
const PROJECT_COLORS = ['#0F766E', '#1D4ED8', '#B45309', '#374151', '#6D28D9', '#0369A1'];

function priorityTextClass(p: TaskPriority): string {
  if (p === 'Urgent') return 'text-red-700 font-semibold';
  if (p === 'High') return 'text-amber-700 font-medium';
  if (p === 'Medium') return 'text-zinc-700';
  return 'text-zinc-500';
}

function isOverdue(dueDate: string, status: TaskStatus): boolean {
  if (status === 'done') return false;
  return dueDate < new Date().toISOString().slice(0, 10);
}

export function ProjectWorkspace({ view, user, onRequestAuth }: ProjectWorkspaceProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [members, setMembers] = useState<PublicUser[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [onlineCount, setOnlineCount] = useState(1);
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskPriority>('All');
  const [onlyMine, setOnlyMine] = useState(false);

  const [selectedTask, setSelectedTask] = useState<ProjectTask | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<TaskStatus | null>(null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<string | null>(null);

  // Create Project Modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projName, setProjName] = useState('');
  const [projKey, setProjKey] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projColor, setProjColor] = useState(PROJECT_COLORS[0]);
  const [projMembers, setProjMembers] = useState<string[]>([]);

  // Create Task Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('backlog');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('Medium');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [taskDue, setTaskDue] = useState('2027-01-10');
  const [taskTags, setTaskTags] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentUserRef = useRef<PublicUser | null>(user);
  currentUserRef.current = user;

  const showToast = useCallback((message: string) => {
    setLiveToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setLiveToast(null), 3500);
  }, []);

  const fetchWorkspace = useCallback(async () => {
    try {
      const state = await apiRequest<WorkspaceState>('/api/workspace');
      setProjects(state.projects);
      setTasks(state.tasks);
      setMembers(state.members);
      setNotifications(state.notifications);
      setOnlineCount(state.onlineCount);
      setActiveProjectId((prev) =>
        prev && state.projects.some((p) => p.id === prev) ? prev : state.projects[0]?.id || ''
      );
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace, user?.id]);

  // Real-time WebSocket connection with idempotent reconciliation & auto-reconnect
  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthToken();
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws${qs}`);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        fetchWorkspace();
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'presence:update' && typeof msg.onlineCount === 'number') {
            setOnlineCount(msg.onlineCount);
          } else if (msg.type === 'member:joined' && msg.member) {
            setMembers((prev) =>
              prev.some((m) => m.id === msg.member.id) ? prev : [...prev, msg.member]
            );
          } else if (msg.type === 'project:created' && msg.project) {
            setProjects((prev) =>
              prev.some((p) => p.id === msg.project.id) ? prev : [...prev, msg.project]
            );
          } else if (msg.type === 'project:deleted' && msg.projectId) {
            setProjects((prev) => {
              const next = prev.filter((p) => p.id !== msg.projectId);
              setActiveProjectId((curr) => (curr === msg.projectId ? next[0]?.id || '' : curr));
              return next;
            });
            setTasks((prev) => prev.filter((t) => t.projectId !== msg.projectId));
          } else if (msg.type === 'task:created' && msg.task) {
            setTasks((prev) =>
              prev.some((t) => t.id === msg.task.id) ? prev : [...prev, msg.task]
            );
          } else if (msg.type === 'task:updated' && msg.task) {
            setTasks((prev) => prev.map((t) => (t.id === msg.task.id ? msg.task : t)));
            setSelectedTask((prev) => (prev && prev.id === msg.task.id ? msg.task : prev));
          } else if (msg.type === 'task:deleted' && msg.taskId) {
            setTasks((prev) => prev.filter((t) => t.id !== msg.taskId));
            setSelectedTask((prev) => (prev && prev.id === msg.taskId ? null : prev));
          } else if (msg.type === 'notification:created' && msg.notification) {
            const notif = msg.notification as NotificationItem;
            const me = currentUserRef.current;
            const isMine = Boolean(me && notif.actorId === me.id);
            setNotifications((prev) =>
              prev.some((n) => n.id === notif.id)
                ? prev
                : [{ ...notif, read: isMine }, ...prev].slice(0, 25)
            );
            if (!isMine) {
              showToast(`${notif.actorName} ${notif.message}`);
            }
          }
        } catch {
          // ignore malformed payload
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    }

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      wsRef.current?.close();
    };
  }, [fetchWorkspace, showToast]);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const projectTasks = useMemo(() => {
    if (!activeProject) return [];
    return tasks.filter((t) => t.projectId === activeProject.id);
  }, [tasks, activeProject]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projectTasks.filter((t) => {
      const matchPrio = priorityFilter === 'All' || t.priority === priorityFilter;
      const matchMine = !onlyMine || (user && t.assigneeId === user.id);
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q)) ||
        (t.assigneeName && t.assigneeName.toLowerCase().includes(q));
      return matchPrio && matchMine && matchQ;
    });
  }, [projectTasks, searchQuery, priorityFilter, onlyMine, user]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  function openNewProjectModal() {
    if (!user) {
      onRequestAuth('Sign in or continue as guest to create a group project.');
      return;
    }
    setProjMembers(members.map((m) => m.id));
    setProjectModalOpen(true);
  }

  async function handleCreateProject(e: FormEvent) {
    e.preventDefault();
    try {
      const created = await apiRequest<Project>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          name: projName,
          key: projKey,
          description: projDesc,
          color: projColor,
          memberIds: projMembers,
        }),
      });
      setProjects((prev) => (prev.some((p) => p.id === created.id) ? prev : [...prev, created]));
      setActiveProjectId(created.id);
      setProjName('');
      setProjKey('');
      setProjDesc('');
      setProjectModalOpen(false);
    } catch {
      // ignore
    }
  }

  async function handleDeleteProject(projectId: string) {
    if (!user) return;
    try {
      await apiRequest(`/api/projects/${projectId}`, { method: 'DELETE' });
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId);
        setActiveProjectId(next[0]?.id || '');
        return next;
      });
      setTasks((prev) => prev.filter((t) => t.projectId !== projectId));
    } catch {
      // ignore
    }
  }

  function openNewTaskModal(status: TaskStatus = 'backlog') {
    if (!user) {
      onRequestAuth('Sign in to create and assign tasks.');
      return;
    }
    setTaskStatus(status);
    setTaskModalOpen(true);
  }

  async function handleCreateTask(e: FormEvent) {
    e.preventDefault();
    if (!activeProject) return;
    const tags = taskTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const created = await apiRequest<ProjectTask>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          projectId: activeProject.id,
          title: taskTitle,
          description: taskDesc,
          status: taskStatus,
          priority: taskPriority,
          assigneeId: taskAssignee || null,
          dueDate: taskDue,
          tags,
        }),
      });
      setTasks((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
      setTaskTitle('');
      setTaskDesc('');
      setTaskTags('');
      setTaskModalOpen(false);
    } catch {
      // ignore
    }
  }

  async function quickPatchTask(taskId: string, patch: Record<string, unknown>) {
    if (!user) {
      onRequestAuth('Sign in to move or update tasks.');
      return;
    }
    try {
      const updated = await apiRequest<ProjectTask>(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      setSelectedTask((prev) => (prev && prev.id === taskId ? updated : prev));
    } catch {
      // ignore
    }
  }

  async function toggleNotifications() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && user && unreadCount > 0) {
      try {
        await apiRequest('/api/notifications/read', { method: 'POST' });
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      } catch {
        // ignore
      }
    }
  }

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Sidebar: Group Projects & Team */}
      <aside className="lg:col-span-3 xl:col-span-2 space-y-5">
        <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-zinc-900">Projects</h2>
            <button
              type="button"
              onClick={openNewProjectModal}
              className="p-1 text-zinc-500 hover:text-[#0F766E] rounded hover:bg-zinc-100 cursor-pointer"
              aria-label="New group project"
              title="Create group project"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
          </div>

          <ul className="space-y-1">
            {projects.map((proj) => {
              const active = activeProject?.id === proj.id;
              const count = tasks.filter((t) => t.projectId === proj.id && t.status !== 'done').length;
              return (
                <li key={proj.id}>
                  <button
                    type="button"
                    onClick={() => setActiveProjectId(proj.id)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-900 text-white font-medium'
                        : 'text-zinc-700 hover:bg-zinc-100'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: proj.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{proj.name}</span>
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[11px] shrink-0 ${
                        active ? 'text-zinc-300' : 'text-zinc-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-zinc-900 font-semibold">
            <span>Team</span>
            <span className="font-mono tabular-nums text-zinc-400 font-normal">
              {members.length}
            </span>
          </div>
          <ul className="space-y-2.5">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-2.5 min-w-0">
                <Avatar name={m.name} color={m.avatarColor} size="sm" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-zinc-900 truncate">{m.name}</p>
                  <p className="text-[11px] text-zinc-500 truncate">{m.role}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main Content Area */}
      <section className="lg:col-span-9 xl:col-span-10 space-y-5 min-w-0">
        {/* Project Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-zinc-200">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs text-zinc-500">
              {activeProject?.key || 'WS'} ·{' '}
              {wsConnected ? `Live sync active (${onlineCount} online)` : 'Connecting'}
            </p>
            <h1 className="text-2xl font-semibold text-zinc-900 tracking-tight">
              {activeProject?.name || 'Loading workspace...'}
            </h1>
            {activeProject && (
              <p className="text-sm text-zinc-600 leading-relaxed">{activeProject.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeProject && user && activeProject.createdBy === user.id && projects.length > 1 && (
              <button
                type="button"
                onClick={() => handleDeleteProject(activeProject.id)}
                className="p-2 text-zinc-400 hover:text-red-600 bg-white border border-zinc-200 rounded-lg cursor-pointer"
                title="Delete project"
                aria-label="Delete project"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={toggleNotifications}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Updates</span>
                {unreadCount > 0 && (
                  <span className="font-mono tabular-nums text-[#0F766E] font-semibold">
                    ({unreadCount})
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-zinc-200 rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100">
                    <span className="text-xs font-semibold text-zinc-900">Real-Time Updates</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-zinc-400 hover:text-zinc-900 cursor-pointer"
                      aria-label="Close notifications"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-zinc-100 thin-scrollbar">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-zinc-500 p-5 text-center">No updates yet.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            setActiveProjectId(n.projectId);
                            const t = tasks.find((x) => x.id === n.taskId);
                            if (t) setSelectedTask(t);
                          }}
                          className="w-full text-left flex items-start gap-2.5 px-4 py-3 hover:bg-zinc-50 cursor-pointer"
                        >
                          <Avatar name={n.actorName} color={n.actorColor} size="sm" />
                          <div className="min-w-0 text-xs">
                            <p className="text-zinc-800 leading-relaxed">
                              <span className="font-semibold">{n.actorName}</span> {n.message}
                            </p>
                            <p className="text-[11px] text-zinc-400 mt-0.5">
                              {formatRelativeTime(n.createdAt)}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => openNewTaskModal('backlog')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Task</span>
            </button>
          </div>
        </div>

        {/* Filter Toolbar (Board & List) */}
        {view !== 'overview' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by title, code, tag, or owner..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as typeof priorityFilter)}
                aria-label="Filter by priority"
                className="px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg text-zinc-700"
              >
                <option value="All">All Priorities</option>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    onRequestAuth('Sign in to filter tasks assigned to you.');
                    return;
                  }
                  setOnlyMine((prev) => !prev);
                }}
                className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  onlyMine
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                Assigned to me
              </button>
            </div>
          </div>
        )}

        {/* Active View Content */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 bg-zinc-100 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : !activeProject ? (
          <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-3">
            <p className="text-sm text-zinc-600">No projects yet. Create your first group project.</p>
            <button
              type="button"
              onClick={openNewProjectModal}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg cursor-pointer"
            >
              Create Project
            </button>
          </div>
        ) : view === 'overview' ? (
          <OverviewPanel
            project={activeProject}
            tasks={projectTasks}
            members={members}
            onOpenTask={(t) => setSelectedTask(t)}
          />
        ) : view === 'list' ? (
          <div className="bg-white border border-zinc-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm min-w-[760px]">
              <thead className="bg-zinc-50 text-xs text-zinc-500 border-b border-zinc-200">
                <tr>
                  <th className="text-left font-medium px-4 py-3 w-24">Key</th>
                  <th className="text-left font-medium px-4 py-3">Task</th>
                  <th className="text-left font-medium px-4 py-3 w-36">Status</th>
                  <th className="text-left font-medium px-4 py-3 w-28">Priority</th>
                  <th className="text-left font-medium px-4 py-3 w-40">Assignee</th>
                  <th className="text-right font-medium px-4 py-3 w-32">Due</th>
                  <th className="text-right font-medium px-4 py-3 w-24">Progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredTasks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center text-xs text-zinc-500 py-10">
                      No tasks match your filters.
                    </td>
                  </tr>
                ) : (
                  filteredTasks.map((task) => {
                    const doneSub = task.subtasks.filter((s) => s.completed).length;
                    const overdue = isOverdue(task.dueDate, task.status);
                    return (
                      <tr key={task.id} className="hover:bg-zinc-50/80 transition-colors">
                        <td className="px-4 py-2.5 font-mono text-xs text-zinc-500">
                          {task.code}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTask(task)}
                            className="text-left font-medium text-zinc-900 hover:text-[#0F766E] cursor-pointer"
                          >
                            {task.title}
                          </button>
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            value={task.status}
                            onChange={(e) => quickPatchTask(task.id, { status: e.target.value })}
                            className="px-2 py-1 text-xs bg-white border border-zinc-200 rounded-md"
                          >
                            {COLUMNS.map((c) => (
                              <option key={c.key} value={c.key}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className={`px-4 py-2.5 text-xs ${priorityTextClass(task.priority)}`}>
                          {task.priority}
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            value={task.assigneeId || ''}
                            onChange={(e) =>
                              quickPatchTask(task.id, { assigneeId: e.target.value || null })
                            }
                            className="w-full px-2 py-1 text-xs bg-white border border-zinc-200 rounded-md"
                          >
                            <option value="">Unassigned</option>
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono tabular-nums text-xs ${
                            overdue ? 'text-red-700 font-medium' : 'text-zinc-500'
                          }`}
                        >
                          {overdue ? 'Overdue · ' : ''}
                          {task.dueDate.slice(5)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs text-zinc-500">
                          {task.subtasks.length > 0 ? `${doneSub}/${task.subtasks.length}` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Kanban Board View */
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
            {COLUMNS.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.key);
              const isDropTarget = dragOverCol === col.key;
              return (
                <section
                  key={col.key}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverCol(col.key);
                  }}
                  onDragLeave={() => setDragOverCol(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverCol(null);
                    if (draggedTaskId) {
                      quickPatchTask(draggedTaskId, { status: col.key });
                      setDraggedTaskId(null);
                    }
                  }}
                  className={`bg-zinc-100/80 border rounded-xl p-3 min-h-[460px] flex flex-col gap-2.5 transition-colors ${
                    isDropTarget ? 'border-[#0F766E] bg-[#0F766E]/5' : 'border-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between px-1 py-0.5">
                    <h2 className="text-xs font-semibold text-zinc-800">
                      {col.label}{' '}
                      <span className="font-mono tabular-nums text-zinc-400 font-normal ml-1">
                        {colTasks.length}
                      </span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => openNewTaskModal(col.key)}
                      className="p-1 text-zinc-500 hover:text-zinc-900 rounded hover:bg-zinc-200/80 cursor-pointer"
                      aria-label={`Add task to ${col.label}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    {colTasks.map((task) => {
                      const doneSub = task.subtasks.filter((s) => s.completed).length;
                      const overdue = isOverdue(task.dueDate, task.status);
                      return (
                        <article
                          key={task.id}
                          draggable
                          onDragStart={() => setDraggedTaskId(task.id)}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverCol(null);
                          }}
                          onClick={() => setSelectedTask(task)}
                          className="bg-white border border-zinc-200 rounded-lg p-3.5 space-y-2.5 cursor-pointer hover:border-zinc-300 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-zinc-400">{task.code}</span>
                            <span className={priorityTextClass(task.priority)}>{task.priority}</span>
                          </div>

                          <h3 className="text-sm font-medium text-zinc-900 leading-snug">
                            {task.title}
                          </h3>

                          {task.tags.length > 0 && (
                            <p className="text-[11px] text-zinc-500 truncate">
                              {task.tags.join(' · ')}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-zinc-100">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {task.assigneeName ? (
                                <Avatar
                                  name={task.assigneeName}
                                  color={task.assigneeColor || '#374151'}
                                  size="sm"
                                />
                              ) : (
                                <span className="text-[11px] text-zinc-400">Unassigned</span>
                              )}
                              <span
                                className={`text-[11px] font-mono tabular-nums inline-flex items-center gap-1 ml-1 ${
                                  overdue ? 'text-red-700 font-medium' : 'text-zinc-400'
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                {overdue ? 'Late' : task.dueDate.slice(5)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 font-mono tabular-nums shrink-0">
                              {task.subtasks.length > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <CheckSquare className="w-3 h-3" />
                                  {doneSub}/{task.subtasks.length}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-0.5">
                                <MessageSquare className="w-3 h-3" />
                                {task.comments.length}
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}

                    {colTasks.length === 0 && (
                      <p className="text-xs text-zinc-400 text-center py-8 border border-dashed border-zinc-300 rounded-lg">
                        Drop a task here
                      </p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </section>

      {/* Task Detail Modal */}
      {selectedTask && activeProject && (
        <TaskDetailModal
          task={selectedTask}
          projectKey={activeProject.key}
          members={members}
          currentUser={user}
          onClose={() => setSelectedTask(null)}
          onTaskUpdated={(updated) => {
            setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            setSelectedTask(updated);
          }}
          onTaskDeleted={(taskId) => {
            setTasks((prev) => prev.filter((t) => t.id !== taskId));
            setSelectedTask(null);
          }}
          onRequestAuth={onRequestAuth}
        />
      )}

      {/* New Group Project Modal */}
      {projectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900">Create Group Project</h2>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-zinc-700 mb-1">Project name</label>
                <input
                  type="text"
                  required
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="Mobile App v1"
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Key</label>
                <input
                  type="text"
                  maxLength={4}
                  value={projKey}
                  onChange={(e) => setProjKey(e.target.value.toUpperCase())}
                  placeholder="MA"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
              <textarea
                rows={2}
                value={projDesc}
                onChange={(e) => setProjDesc(e.target.value)}
                placeholder="Goals, deliverables, and sprint scope..."
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg resize-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">Project Color</label>
              <div className="flex items-center gap-2">
                {PROJECT_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setProjColor(swatch)}
                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                      projColor === swatch ? 'border-zinc-900' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: swatch }}
                    aria-label={`Color ${swatch}`}
                  />
                ))}
              </div>
            </div>
            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-700 mb-2">
                <Users className="w-3.5 h-3.5" />
                <span>Invite team members</span>
              </label>
              <div className="space-y-1.5 max-h-36 overflow-y-auto thin-scrollbar">
                {members.map((m) => {
                  const checked = projMembers.includes(m.id) || m.id === user?.id;
                  return (
                    <label
                      key={m.id}
                      className="flex items-center gap-2.5 text-xs text-zinc-700 px-2 py-1.5 rounded-md hover:bg-zinc-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={m.id === user?.id}
                        onChange={(e) =>
                          setProjMembers((prev) =>
                            e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id)
                          )
                        }
                      />
                      <Avatar name={m.name} color={m.avatarColor} size="sm" />
                      <span>{m.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
            >
              Create Group Project
            </button>
          </form>
        </div>
      )}

      {/* New Task Modal */}
      {taskModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateTask}
            className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-zinc-900">Create Task</h2>
              <button
                type="button"
                onClick={() => setTaskModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-900 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task title"
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
            />
            <textarea
              rows={3}
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              placeholder="Describe the work and acceptance criteria..."
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg resize-none"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={taskStatus}
                onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              >
                {COLUMNS.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={taskAssignee}
                onChange={(e) => setTaskAssignee(e.target.value)}
                className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              >
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
              />
            </div>
            <input
              type="text"
              value={taskTags}
              onChange={(e) => setTaskTags(e.target.value)}
              placeholder="Labels separated by commas (e.g. API, UI)"
              className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg"
            />
            <button
              type="submit"
              className="w-full py-2.5 text-sm font-medium text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
            >
              Add Task Card
            </button>
          </form>
        </div>
      )}

      {/* Live WebSocket Activity Toast */}
      {liveToast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-zinc-900 text-white text-xs px-4 py-3 rounded-lg shadow-xl">
          {liveToast}
        </div>
      )}
    </div>
  );
}
