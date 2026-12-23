import http from 'http';
import path from 'path';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  getDb,
  saveDb,
  generateId,
  statusLabel,
  toPublicUser,
  hydrateTask,
  logActivity,
  pushNotification,
  type StoredTask,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  optionalAuth,
  requireAuth,
  type AuthenticatedRequest,
} from './server/auth.ts';
import type { TaskPriority, TaskStatus } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const AVATAR_COLORS = ['#0F766E', '#1D4ED8', '#374151', '#B45309', '#6D28D9', '#0369A1'];
const PROJECT_COLORS = ['#0F766E', '#1D4ED8', '#B45309', '#374151', '#6D28D9', '#0369A1'];
const VALID_STATUSES: TaskStatus[] = ['backlog', 'in_progress', 'in_review', 'done'];
const VALID_PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const wsClients = new Map<WebSocket, { userId: string | null }>();

  function broadcastEvent(event: Record<string, unknown>) {
    const payload = JSON.stringify(event);
    for (const [socket] of wsClients) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(payload);
      }
    }
  }

  function broadcastPresence() {
    broadcastEvent({ type: 'presence:update', onlineCount: wsClients.size });
  }

  wss.on('connection', (socket, req) => {
    let userId: string | null = null;
    try {
      const reqUrl = new URL(req.url || '/ws', 'http://localhost');
      const token = reqUrl.searchParams.get('token');
      if (token) {
        const verified = verifyToken(token);
        if (verified) userId = verified.uid;
      }
    } catch {
      userId = null;
    }
    wsClients.set(socket, { userId });
    broadcastPresence();

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg && msg.type === 'auth') {
          const verified = typeof msg.token === 'string' ? verifyToken(msg.token) : null;
          wsClients.set(socket, { userId: verified ? verified.uid : null });
        }
      } catch {
        // ignore malformed frames
      }
    });

    socket.on('close', () => {
      wsClients.delete(socket);
      broadcastPresence();
    });
  });

  // --- Authentication ---
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({ user: toPublicUser(user, user.id) });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, role } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 60) : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 120) : '';
    const cleanPassword = typeof password === 'string' ? password : '';
    const cleanRole = typeof role === 'string' && role.trim() ? role.trim().slice(0, 40) : 'Collaborator';

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (cleanPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const db = getDb();
    if (db.users.some((u) => u.email === cleanEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const baseHandle = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16) || 'member';
    let handle = baseHandle;
    let suffix = 1;
    while (db.users.some((u) => u.handle === handle)) {
      handle = `${baseHandle}${suffix++}`;
    }

    const newUser = {
      id: generateId('usr'),
      name: cleanName,
      handle,
      email: cleanEmail,
      passwordHash: hashPassword(cleanPassword),
      role: cleanRole,
      avatarColor: AVATAR_COLORS[db.users.length % AVATAR_COLORS.length],
      joinedAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    for (const p of db.projects) {
      if (!p.memberIds.includes(newUser.id)) p.memberIds.push(newUser.id);
    }
    saveDb();

    broadcastEvent({ type: 'member:joined', member: toPublicUser(newUser) });
    res.status(201).json({ token: signToken(newUser.id), user: toPublicUser(newUser, newUser.id) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password : '';
    const db = getDb();
    const user = db.users.find((u) => u.email === cleanEmail);
    if (!user || !verifyPassword(cleanPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }
    res.json({ token: signToken(user.id), user: toPublicUser(user, user.id) });
  });

  app.post('/api/auth/guest', (_req, res) => {
    const db = getDb();
    const guestId = generateId('gst');
    const tag = guestId.slice(-4).toUpperCase();
    const guestUser = {
      id: guestId,
      name: `Guest Reviewer ${tag}`,
      handle: `reviewer_${tag.toLowerCase()}`,
      email: `guest-${tag.toLowerCase()}@preview.local`,
      passwordHash: hashPassword(generateId('pwd')),
      role: 'Evaluator',
      avatarColor: AVATAR_COLORS[db.users.length % AVATAR_COLORS.length],
      joinedAt: new Date().toISOString(),
      isGuest: true,
    };
    db.users.push(guestUser);
    for (const p of db.projects) {
      if (!p.memberIds.includes(guestId)) p.memberIds.push(guestId);
    }
    saveDb();

    broadcastEvent({ type: 'member:joined', member: toPublicUser(guestUser) });
    res.status(201).json({ token: signToken(guestId), user: toPublicUser(guestUser, guestId) });
  });

  // --- Full Workspace Snapshot ---
  app.get('/api/workspace', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const members = db.users
      .filter((u) => !u.isGuest || u.id === req.userId)
      .map((u) => toPublicUser(u, req.userId));
    const notifications = db.notifications
      .filter((n) => n.recipientId === 'all' || n.recipientId === req.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 25)
      .map((n) => ({
        ...n,
        read: req.userId ? n.readBy.includes(req.userId) : false,
      }));
    const tasks = db.tasks.map((t) => hydrateTask(t.id)).filter(Boolean);
    res.json({
      projects: db.projects,
      tasks,
      members,
      notifications,
      onlineCount: Math.max(1, wsClients.size),
    });
  });

  // --- Projects ---
  app.post('/api/projects', requireAuth, (req: AuthenticatedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 60) : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 240) : '';
    const color = typeof req.body?.color === 'string' && PROJECT_COLORS.includes(req.body.color)
      ? req.body.color
      : PROJECT_COLORS[0];

    if (name.length < 2) {
      res.status(400).json({ error: 'Project name must be at least 2 characters.' });
      return;
    }

    const db = getDb();
    const rawKey = typeof req.body?.key === 'string' ? req.body.key.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    let key =
      rawKey.slice(0, 4) ||
      name
        .split(/\s+/)
        .map((w: string) => w[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 3) ||
      'PRJ';

    let suffix = 2;
    const baseKey = key;
    while (db.projects.some((p) => p.key === key)) {
      key = `${baseKey.slice(0, 2)}${suffix++}`;
    }

    const rawMembers = Array.isArray(req.body?.memberIds) ? req.body.memberIds : [];
    const memberSet = new Set<string>([req.userId!]);
    for (const id of rawMembers) {
      if (typeof id === 'string' && db.users.some((u) => u.id === id)) memberSet.add(id);
    }

    const project = {
      id: generateId('proj'),
      name,
      key,
      description: description || 'Collaborative group project board.',
      color,
      memberIds: Array.from(memberSet),
      createdBy: req.userId!,
      createdAt: new Date().toISOString(),
    };
    db.projects.push(project);
    db.taskSeqByKey[key] = 0;

    const notif = pushNotification({
      actorId: req.userId!,
      projectId: project.id,
      message: `created group project "${project.name}" (${project.key}).`,
    });
    saveDb();

    broadcastEvent({ type: 'project:created', project });
    if (notif) broadcastEvent({ type: 'notification:created', notification: notif });
    res.status(201).json(project);
  });

  app.delete('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const target = db.projects[idx];
    if (target.createdBy !== req.userId) {
      res.status(403).json({ error: 'Only the project creator can delete this project.' });
      return;
    }
    if (db.projects.length <= 1) {
      res.status(400).json({ error: 'Keep at least one project in the workspace.' });
      return;
    }
    db.projects.splice(idx, 1);
    const removedTaskIds = new Set(db.tasks.filter((t) => t.projectId === target.id).map((t) => t.id));
    db.tasks = db.tasks.filter((t) => t.projectId !== target.id);
    db.comments = db.comments.filter((c) => !removedTaskIds.has(c.taskId));
    db.activities = db.activities.filter((a) => !removedTaskIds.has(a.taskId));
    db.notifications = db.notifications.filter((n) => n.projectId !== target.id);
    saveDb();

    broadcastEvent({ type: 'project:deleted', projectId: target.id });
    res.json({ deletedId: target.id });
  });

  // --- Tasks ---
  app.post('/api/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId : '';
    const project = db.projects.find((p) => p.id === projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    if (title.length < 2) {
      res.status(400).json({ error: 'Task title is required.' });
      return;
    }

    const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 800) : '';
    const status: TaskStatus = VALID_STATUSES.includes(req.body?.status) ? req.body.status : 'backlog';
    const priority: TaskPriority = VALID_PRIORITIES.includes(req.body?.priority) ? req.body.priority : 'Medium';
    const assigneeId =
      typeof req.body?.assigneeId === 'string' && db.users.some((u) => u.id === req.body.assigneeId)
        ? req.body.assigneeId
        : null;
    const dueDate =
      typeof req.body?.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dueDate)
        ? req.body.dueDate
        : '2027-01-10';
    const tags = Array.isArray(req.body?.tags)
      ? req.body.tags
          .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t: string) => t.trim().slice(0, 18))
          .slice(0, 4)
      : [];

    const seq = (db.taskSeqByKey[project.key] || 0) + 1;
    db.taskSeqByKey[project.key] = seq;
    const now = new Date().toISOString();

    const task: StoredTask = {
      id: generateId('tsk'),
      projectId: project.id,
      code: `${project.key}-${seq}`,
      title,
      description,
      status,
      priority,
      assigneeId,
      dueDate,
      tags,
      subtasks: [],
      createdBy: req.userId!,
      createdAt: now,
      updatedAt: now,
    };
    db.tasks.push(task);
    logActivity(task.id, req.userId!, `created this task in ${statusLabel(status)}`);

    const notif = pushNotification({
      actorId: req.userId!,
      projectId: project.id,
      taskId: task.id,
      message: `created ${task.code}: ${task.title}.`,
    });
    saveDb();

    const hydrated = hydrateTask(task.id);
    broadcastEvent({ type: 'task:created', task: hydrated });
    if (notif) broadcastEvent({ type: 'notification:created', notification: notif });
    res.status(201).json(hydrated);
  });

  app.patch('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const task = db.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const prevStatus = task.status;
    const prevAssignee = task.assigneeId;
    const changes: string[] = [];

    if (typeof req.body?.title === 'string' && req.body.title.trim().length >= 2) {
      task.title = req.body.title.trim().slice(0, 120);
    }
    if (typeof req.body?.description === 'string') {
      task.description = req.body.description.trim().slice(0, 800);
    }
    if (VALID_STATUSES.includes(req.body?.status) && req.body.status !== prevStatus) {
      task.status = req.body.status;
      changes.push(`moved ${task.code} to ${statusLabel(task.status)}`);
      logActivity(task.id, req.userId!, `moved this task to ${statusLabel(task.status)}`);
    }
    if (VALID_PRIORITIES.includes(req.body?.priority)) {
      if (req.body.priority !== task.priority) {
        logActivity(task.id, req.userId!, `changed priority to ${req.body.priority}`);
      }
      task.priority = req.body.priority;
    }
    if (req.body?.assigneeId === null && prevAssignee !== null) {
      task.assigneeId = null;
      logActivity(task.id, req.userId!, 'removed the assignee');
    } else if (
      typeof req.body?.assigneeId === 'string' &&
      db.users.some((u) => u.id === req.body.assigneeId) &&
      req.body.assigneeId !== prevAssignee
    ) {
      task.assigneeId = req.body.assigneeId;
      const newAssignee = db.users.find((u) => u.id === task.assigneeId);
      const actionMsg = `assigned ${task.code} to ${newAssignee?.name ?? 'member'}`;
      changes.push(actionMsg);
      logActivity(task.id, req.userId!, `assigned this task to ${newAssignee?.name ?? 'member'}`);
    }
    if (typeof req.body?.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.dueDate)) {
      task.dueDate = req.body.dueDate;
    }
    if (Array.isArray(req.body?.tags)) {
      task.tags = req.body.tags
        .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t: string) => t.trim().slice(0, 18))
        .slice(0, 4);
    }
    if (Array.isArray(req.body?.subtasks)) {
      task.subtasks = req.body.subtasks
        .filter((s: unknown): s is { id?: unknown; title?: unknown; completed?: unknown } => Boolean(s && typeof s === 'object'))
        .map((s: { id?: unknown; title?: unknown; completed?: unknown }) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : generateId('sub'),
          title: typeof s.title === 'string' ? s.title.trim().slice(0, 100) : '',
          completed: Boolean(s.completed),
        }))
        .filter((s: { id: string; title: string; completed: boolean }) => s.title.length > 0)
        .slice(0, 20);
    }

    task.updatedAt = new Date().toISOString();

    let notif = null;
    if (changes.length > 0) {
      notif = pushNotification({
        actorId: req.userId!,
        projectId: task.projectId,
        taskId: task.id,
        message: `${changes[0]}.`,
      });
    }
    saveDb();

    const hydrated = hydrateTask(task.id);
    broadcastEvent({ type: 'task:updated', task: hydrated });
    if (notif) broadcastEvent({ type: 'notification:created', notification: notif });
    res.json(hydrated);
  });

  app.delete('/api/tasks/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    const target = db.tasks[idx];
    db.tasks.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.taskId !== target.id);
    db.activities = db.activities.filter((a) => a.taskId !== target.id);
    saveDb();

    broadcastEvent({ type: 'task:deleted', taskId: target.id });
    res.json({ deletedId: target.id });
  });

  // --- Comments ---
  app.post('/api/tasks/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
    const content = typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 600) : '';
    if (!content) {
      res.status(400).json({ error: 'Comment cannot be empty.' });
      return;
    }
    const db = getDb();
    const task = db.tasks.find((t) => t.id === req.params.id);
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.comments.push({
      id: generateId('cmt'),
      taskId: task.id,
      userId: req.userId!,
      content,
      createdAt: now,
    });
    task.updatedAt = now;

    const notif = pushNotification({
      actorId: req.userId!,
      projectId: task.projectId,
      taskId: task.id,
      message: `commented on ${task.code}: ${task.title}.`,
    });
    saveDb();

    const hydrated = hydrateTask(task.id);
    broadcastEvent({ type: 'task:updated', task: hydrated });
    if (notif) broadcastEvent({ type: 'notification:created', notification: notif });
    res.status(201).json(hydrated);
  });

  app.delete('/api/comments/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const idx = db.comments.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (db.comments[idx].userId !== req.userId) {
      res.status(403).json({ error: 'You can only delete your own comments.' });
      return;
    }
    const taskId = db.comments[idx].taskId;
    db.comments.splice(idx, 1);
    saveDb();

    const hydrated = hydrateTask(taskId);
    broadcastEvent({ type: 'task:updated', task: hydrated });
    res.json(hydrated);
  });

  // --- Notifications ---
  app.post('/api/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    for (const n of db.notifications) {
      if (!n.readBy.includes(req.userId!)) {
        n.readBy.push(req.userId!);
      }
    }
    saveDb();
    res.json({ ok: true });
  });

  // Vite middleware in dev, static dist in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kestrel Project Management Tool running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
