import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  Project,
  ProjectTask,
  PublicUser,
  SubtaskItem,
  TaskPriority,
  TaskStatus,
  NotificationItem,
} from '../src/types.ts';
import { hashPassword } from './auth.ts';

export interface StoredUser {
  id: string;
  name: string;
  handle: string;
  email: string;
  passwordHash: string;
  role: string;
  avatarColor: string;
  joinedAt: string;
  isGuest?: boolean;
}

export interface StoredComment {
  id: string;
  taskId: string;
  userId: string;
  content: string;
  createdAt: string;
}

export interface StoredActivity {
  id: string;
  taskId: string;
  userId: string;
  action: string;
  createdAt: string;
}

export interface StoredTask {
  id: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string;
  tags: string[];
  subtasks: SubtaskItem[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PmDatabase {
  users: StoredUser[];
  projects: Project[];
  tasks: StoredTask[];
  comments: StoredComment[];
  activities: StoredActivity[];
  notifications: NotificationItem[];
  taskSeqByKey: Record<string, number>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'pm_db.json');

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function statusLabel(status: TaskStatus): string {
  if (status === 'backlog') return 'Backlog';
  if (status === 'in_progress') return 'In Progress';
  if (status === 'in_review') return 'In Review';
  return 'Done';
}

function createSeedDatabase(): PmDatabase {
  const randomSeedPwd = () => hashPassword(crypto.randomBytes(24).toString('hex'));

  const users: StoredUser[] = [
    {
      id: 'usr_aarav',
      name: 'Aarav Mehta',
      handle: 'aaravmehta',
      email: 'aarav@example.com',
      passwordHash: randomSeedPwd(),
      role: 'Tech Lead',
      avatarColor: '#0F766E',
      joinedAt: '2026-09-10T09:00:00.000Z',
    },
    {
      id: 'usr_maya',
      name: 'Maya Patel',
      handle: 'mayapatel',
      email: 'maya@example.com',
      passwordHash: randomSeedPwd(),
      role: 'Product Designer',
      avatarColor: '#1D4ED8',
      joinedAt: '2026-09-14T11:30:00.000Z',
    },
    {
      id: 'usr_daniel',
      name: 'Daniel Brooks',
      handle: 'danielbrooks',
      email: 'daniel@example.com',
      passwordHash: randomSeedPwd(),
      role: 'Backend Engineer',
      avatarColor: '#374151',
      joinedAt: '2026-09-22T14:00:00.000Z',
    },
    {
      id: 'usr_elena',
      name: 'Elena Nair',
      handle: 'elenanair',
      email: 'elena@example.com',
      passwordHash: randomSeedPwd(),
      role: 'QA & Release Lead',
      avatarColor: '#B45309',
      joinedAt: '2026-10-03T10:15:00.000Z',
    },
  ];

  const projects: Project[] = [
    {
      id: 'proj_core',
      name: 'Core Platform v2',
      key: 'CP',
      description: 'End-to-end delivery of REST APIs, real-time WebSocket sync, authentication hardening, and QA sign-off.',
      color: '#0F766E',
      memberIds: ['usr_aarav', 'usr_maya', 'usr_daniel', 'usr_elena'],
      createdBy: 'usr_aarav',
      createdAt: '2026-12-01T09:00:00.000Z',
    },
    {
      id: 'proj_design',
      name: 'Design System Refresh',
      key: 'DS',
      description: 'Unified typography scale, accessible focus rings, tabular numerals, and responsive board components.',
      color: '#1D4ED8',
      memberIds: ['usr_aarav', 'usr_maya', 'usr_elena'],
      createdBy: 'usr_maya',
      createdAt: '2026-12-05T10:30:00.000Z',
    },
    {
      id: 'proj_docs',
      name: 'Internship Launch Kit',
      key: 'LK',
      description: 'Documentation, README checklists, test plans, and LinkedIn demo recording before January 20.',
      color: '#B45309',
      memberIds: ['usr_aarav', 'usr_daniel', 'usr_elena'],
      createdBy: 'usr_elena',
      createdAt: '2026-12-10T12:00:00.000Z',
    },
  ];

  const tasks: StoredTask[] = [
    {
      id: 'tsk_1',
      projectId: 'proj_core',
      code: 'CP-1',
      title: 'Implement scrypt password hashing & HMAC tokens',
      description: 'Build stateless bearer authentication with random per-user salts, constant-time verification, and in-memory client token storage.',
      status: 'done',
      priority: 'Urgent',
      assigneeId: 'usr_daniel',
      dueDate: '2026-12-20',
      tags: ['Security', 'Backend'],
      subtasks: [
        { id: 'sub_1', title: 'Add crypto.scryptSync helper with 16-byte salt', completed: true },
        { id: 'sub_2', title: 'Verify tokens using timingSafeEqual', completed: true },
        { id: 'sub_3', title: 'Add guest reviewer ephemeral session route', completed: true },
      ],
      createdBy: 'usr_aarav',
      createdAt: '2026-12-11T09:00:00.000Z',
      updatedAt: '2026-12-19T16:10:00.000Z',
    },
    {
      id: 'tsk_2',
      projectId: 'proj_core',
      code: 'CP-2',
      title: 'Wire real-time WebSocket event broadcasting',
      description: 'Broadcast project, task, comment, and notification updates across connected clients with auto-reconnect and idempotent client reconciliation.',
      status: 'in_progress',
      priority: 'High',
      assigneeId: 'usr_aarav',
      dueDate: '2026-12-29',
      tags: ['WebSockets', 'Realtime'],
      subtasks: [
        { id: 'sub_4', title: 'Attach WebSocketServer to HTTP server on /ws', completed: true },
        { id: 'sub_5', title: 'Track live online member count', completed: true },
        { id: 'sub_6', title: 'Test simultaneous edits in two browser tabs', completed: false },
      ],
      createdBy: 'usr_aarav',
      createdAt: '2026-12-14T10:30:00.000Z',
      updatedAt: '2026-12-22T14:20:00.000Z',
    },
    {
      id: 'tsk_3',
      projectId: 'proj_core',
      code: 'CP-3',
      title: 'Audit API validation & ownership checks',
      description: 'Verify every PATCH and DELETE route checks authentication, project membership, and field bounds before writing to the database.',
      status: 'in_review',
      priority: 'High',
      assigneeId: 'usr_elena',
      dueDate: '2026-12-21',
      tags: ['QA', 'Security'],
      subtasks: [
        { id: 'sub_7', title: 'Check invalid status/priority rejection', completed: true },
        { id: 'sub_8', title: 'Confirm project delete restricted to creator', completed: true },
        { id: 'sub_9', title: 'Sign off QA regression checklist', completed: false },
      ],
      createdBy: 'usr_elena',
      createdAt: '2026-12-15T11:00:00.000Z',
      updatedAt: '2026-12-22T09:15:00.000Z',
    },
    {
      id: 'tsk_4',
      projectId: 'proj_core',
      code: 'CP-4',
      title: 'Add inline task subtasks & progress bar',
      description: 'Allow team members to break task cards into checkable sub-items persisted on the server and visualized on Kanban cards and list rows.',
      status: 'in_progress',
      priority: 'Medium',
      assigneeId: 'usr_maya',
      dueDate: '2026-12-30',
      tags: ['Frontend', 'UX'],
      subtasks: [
        { id: 'sub_10', title: 'Design compact subtask checklist row', completed: true },
        { id: 'sub_11', title: 'Persist toggle state via PATCH endpoint', completed: true },
      ],
      createdBy: 'usr_maya',
      createdAt: '2026-12-16T14:00:00.000Z',
      updatedAt: '2026-12-21T17:45:00.000Z',
    },
    {
      id: 'tsk_5',
      projectId: 'proj_core',
      code: 'CP-5',
      title: 'Add keyboard shortcut guide for board navigation',
      description: 'Document quick keys for creating tasks, switching between Board/List/Overview views, and closing modals cleanly with Escape.',
      status: 'backlog',
      priority: 'Low',
      assigneeId: null,
      dueDate: '2027-01-08',
      tags: ['Docs', 'Accessibility'],
      subtasks: [],
      createdBy: 'usr_aarav',
      createdAt: '2026-12-18T12:00:00.000Z',
      updatedAt: '2026-12-18T12:00:00.000Z',
    },
    {
      id: 'tsk_6',
      projectId: 'proj_design',
      code: 'DS-1',
      title: 'Standardize tabular numerals across metrics',
      description: 'Ensure all task counts, dates, IDs, and workload percentages align cleanly without jitter during real-time updates.',
      status: 'done',
      priority: 'Medium',
      assigneeId: 'usr_maya',
      dueDate: '2026-12-19',
      tags: ['Typography'],
      subtasks: [
        { id: 'sub_12', title: 'Apply tabular-nums on Overview cards', completed: true },
        { id: 'sub_13', title: 'Align due date columns in List view', completed: true },
      ],
      createdBy: 'usr_maya',
      createdAt: '2026-12-09T09:30:00.000Z',
      updatedAt: '2026-12-19T11:00:00.000Z',
    },
    {
      id: 'tsk_7',
      projectId: 'proj_design',
      code: 'DS-2',
      title: 'Refine mobile drag-and-drop fallback controls',
      description: 'Provide accessible status selectors inside the task detail modal so touch users can move cards cleanly without dragging.',
      status: 'in_review',
      priority: 'Medium',
      assigneeId: 'usr_elena',
      dueDate: '2026-12-28',
      tags: ['Mobile', 'A11y'],
      subtasks: [],
      createdBy: 'usr_maya',
      createdAt: '2026-12-13T15:00:00.000Z',
      updatedAt: '2026-12-22T10:30:00.000Z',
    },
    {
      id: 'tsk_8',
      projectId: 'proj_docs',
      code: 'LK-1',
      title: 'Publish API & WebSocket architecture README',
      description: 'Document local run steps, REST endpoints, real-time event payloads, security safeguards, and database tables.',
      status: 'in_progress',
      priority: 'High',
      assigneeId: 'usr_daniel',
      dueDate: '2027-01-05',
      tags: ['Documentation'],
      subtasks: [
        { id: 'sub_14', title: 'Add REST endpoint summary table', completed: true },
        { id: 'sub_15', title: 'List WebSocket broadcast event schemas', completed: false },
      ],
      createdBy: 'usr_elena',
      createdAt: '2026-12-17T08:45:00.000Z',
      updatedAt: '2026-12-22T18:00:00.000Z',
    },
    {
      id: 'tsk_9',
      projectId: 'proj_docs',
      code: 'LK-2',
      title: 'Record optional LinkedIn demo walkthrough',
      description: 'Show creating a group project, assigning a task, toggling subtasks, posting comments, and watching live WebSocket sync across two windows.',
      status: 'backlog',
      priority: 'Low',
      assigneeId: 'usr_aarav',
      dueDate: '2027-01-16',
      tags: ['Submission'],
      subtasks: [],
      createdBy: 'usr_elena',
      createdAt: '2026-12-18T10:00:00.000Z',
      updatedAt: '2026-12-18T10:00:00.000Z',
    },
  ];

  const comments: StoredComment[] = [
    {
      id: 'cmt_1',
      taskId: 'tsk_2',
      userId: 'usr_daniel',
      content: 'Tested reconnection after throttling the network—idempotent ID checks prevented duplicate cards.',
      createdAt: '2026-12-22T14:20:00.000Z',
    },
    {
      id: 'cmt_2',
      taskId: 'tsk_2',
      userId: 'usr_maya',
      content: 'Nice! The live toast notification feels crisp without interrupting active modal edits.',
      createdAt: '2026-12-22T15:05:00.000Z',
    },
    {
      id: 'cmt_3',
      taskId: 'tsk_3',
      userId: 'usr_elena',
      content: 'Flagging this due date as slightly overdue while waiting on final regression sign-off.',
      createdAt: '2026-12-22T09:15:00.000Z',
    },
  ];

  const activities: StoredActivity[] = [
    {
      id: 'act_1',
      taskId: 'tsk_1',
      userId: 'usr_daniel',
      action: 'moved this task to Done',
      createdAt: '2026-12-19T16:10:00.000Z',
    },
    {
      id: 'act_2',
      taskId: 'tsk_2',
      userId: 'usr_aarav',
      action: 'created this task in In Progress',
      createdAt: '2026-12-14T10:30:00.000Z',
    },
    {
      id: 'act_3',
      taskId: 'tsk_3',
      userId: 'usr_elena',
      action: 'moved this task to In Review',
      createdAt: '2026-12-22T09:15:00.000Z',
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: 'notif_1',
      recipientId: 'all',
      actorId: 'usr_daniel',
      actorName: 'Daniel Brooks',
      actorColor: '#374151',
      projectId: 'proj_core',
      taskId: 'tsk_2',
      message: 'commented on CP-2: Wire real-time WebSocket event broadcasting.',
      readBy: [],
      createdAt: '2026-12-22T14:20:00.000Z',
    },
    {
      id: 'notif_2',
      recipientId: 'all',
      actorId: 'usr_elena',
      actorName: 'Elena Nair',
      actorColor: '#B45309',
      projectId: 'proj_core',
      taskId: 'tsk_3',
      message: 'moved CP-3 to In Review.',
      readBy: [],
      createdAt: '2026-12-22T09:15:00.000Z',
    },
  ];

  return {
    users,
    projects,
    tasks,
    comments,
    activities,
    notifications,
    taskSeqByKey: { CP: 5, DS: 2, LK: 2 },
  };
}

let cachedDb: PmDatabase | null = null;

export function getDb(): PmDatabase {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as PmDatabase;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.projects) && Array.isArray(parsed.tasks)) {
        cachedDb = parsed;
        return cachedDb;
      }
    } catch {
      // regenerate clean seed
    }
  }
  cachedDb = createSeedDatabase();
  saveDb();
  return cachedDb;
}

export function saveDb(): void {
  if (!cachedDb) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cachedDb, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

export function toPublicUser(user: StoredUser, viewerId?: string): PublicUser {
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    email: viewerId === user.id ? user.email : '',
    role: user.role,
    avatarColor: user.avatarColor,
    joinedAt: user.joinedAt,
    isGuest: user.isGuest,
  };
}

export function hydrateTask(taskId: string): ProjectTask | null {
  const db = getDb();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task) return null;
  const assignee = task.assigneeId ? db.users.find((u) => u.id === task.assigneeId) : undefined;
  const comments = db.comments
    .filter((c) => c.taskId === task.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((c) => {
      const author = db.users.find((u) => u.id === c.userId);
      return {
        id: c.id,
        taskId: c.taskId,
        userId: c.userId,
        authorName: author?.name ?? 'Team Member',
        authorColor: author?.avatarColor ?? '#374151',
        content: c.content,
        createdAt: c.createdAt,
      };
    });
  const activities = db.activities
    .filter((a) => a.taskId === task.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((a) => {
      const actor = db.users.find((u) => u.id === a.userId);
      return {
        id: a.id,
        taskId: a.taskId,
        userId: a.userId,
        actorName: actor?.name ?? 'Someone',
        action: a.action,
        createdAt: a.createdAt,
      };
    });

  return {
    ...task,
    assigneeName: assignee?.name ?? null,
    assigneeColor: assignee?.avatarColor ?? null,
    comments,
    activities,
  };
}

export function logActivity(taskId: string, userId: string, action: string) {
  const db = getDb();
  db.activities.push({
    id: generateId('act'),
    taskId,
    userId,
    action,
    createdAt: new Date().toISOString(),
  });
}

export function pushNotification(params: {
  actorId: string;
  projectId: string;
  taskId?: string;
  message: string;
  recipientId?: string;
}): NotificationItem | null {
  const db = getDb();
  const actor = db.users.find((u) => u.id === params.actorId);
  if (!actor) return null;
  const item: NotificationItem = {
    id: generateId('notif'),
    recipientId: params.recipientId ?? 'all',
    actorId: actor.id,
    actorName: actor.name,
    actorColor: actor.avatarColor,
    projectId: params.projectId,
    taskId: params.taskId,
    message: params.message,
    readBy: [actor.id],
    createdAt: new Date().toISOString(),
  };
  db.notifications.push(item);
  if (db.notifications.length > 60) {
    db.notifications = db.notifications.slice(-60);
  }
  return item;
}
