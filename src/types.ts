export type TaskStatus = 'backlog' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface PublicUser {
  id: string;
  name: string;
  handle: string;
  email: string;
  role: string;
  avatarColor: string;
  joinedAt: string;
  isGuest?: boolean;
}

export interface SubtaskItem {
  id: string;
  title: string;
  completed: boolean;
}

export interface TaskComment {
  id: string;
  taskId: string;
  userId: string;
  authorName: string;
  authorColor: string;
  content: string;
  createdAt: string;
}

export interface TaskActivity {
  id: string;
  taskId: string;
  userId: string;
  actorName: string;
  action: string;
  createdAt: string;
}

export interface ProjectTask {
  id: string;
  projectId: string;
  code: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  assigneeName: string | null;
  assigneeColor: string | null;
  dueDate: string;
  tags: string[];
  subtasks: SubtaskItem[];
  comments: TaskComment[];
  activities: TaskActivity[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  key: string;
  description: string;
  color: string;
  memberIds: string[];
  createdBy: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  recipientId: string; // userId or 'all'
  actorId: string;
  actorName: string;
  actorColor: string;
  projectId: string;
  taskId?: string;
  message: string;
  readBy: string[];
  read?: boolean;
  createdAt: string;
}

export interface WorkspaceState {
  projects: Project[];
  tasks: ProjectTask[];
  members: PublicUser[];
  notifications: NotificationItem[];
  onlineCount: number;
}
