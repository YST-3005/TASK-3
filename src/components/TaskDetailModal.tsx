import { useState, type FormEvent } from 'react';
import {
  X,
  Trash2,
  Send,
  Plus,
  CheckSquare,
  Square,
  Calendar,
  Clock,
} from 'lucide-react';
import { apiRequest, formatRelativeTime } from '../api';
import { Avatar } from './Avatar';
import type {
  ProjectTask,
  PublicUser,
  SubtaskItem,
  TaskPriority,
  TaskStatus,
} from '../types';

interface TaskDetailModalProps {
  task: ProjectTask;
  projectKey: string;
  members: PublicUser[];
  currentUser: PublicUser | null;
  onClose: () => void;
  onTaskUpdated: (task: ProjectTask) => void;
  onTaskDeleted: (taskId: string) => void;
  onRequestAuth: (reason?: string) => void;
}

const STATUSES: { key: TaskStatus; label: string }[] = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'in_review', label: 'In Review' },
  { key: 'done', label: 'Done' },
];

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Urgent'];

function isOverdue(dueDate: string, status: TaskStatus): boolean {
  if (status === 'done') return false;
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

export function TaskDetailModal({
  task,
  projectKey,
  members,
  currentUser,
  onClose,
  onTaskUpdated,
  onTaskDeleted,
  onRequestAuth,
}: TaskDetailModalProps) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [newSubtask, setNewSubtask] = useState('');
  const [commentText, setCommentText] = useState('');
  const [rightTab, setRightTab] = useState<'comments' | 'activity'>('comments');
  const [savingText, setSavingText] = useState(false);

  async function patchTask(payload: Record<string, unknown>) {
    if (!currentUser) {
      onRequestAuth('Sign in to update tasks.');
      return;
    }
    try {
      const updated = await apiRequest<ProjectTask>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onTaskUpdated(updated);
    } catch {
      // ignore
    }
  }

  async function saveTitleAndDesc() {
    if (!currentUser) return;
    if (title.trim() === task.title && description.trim() === task.description) return;
    if (title.trim().length < 2) return;
    setSavingText(true);
    try {
      await patchTask({ title: title.trim(), description: description.trim() });
    } finally {
      setSavingText(false);
    }
  }

  async function handleAddSubtask(e: FormEvent) {
    e.preventDefault();
    const clean = newSubtask.trim();
    if (!clean) return;
    const next: SubtaskItem[] = [
      ...task.subtasks,
      { id: `sub_${Date.now()}`, title: clean, completed: false },
    ];
    await patchTask({ subtasks: next });
    setNewSubtask('');
  }

  async function handleToggleSubtask(subId: string) {
    const next = task.subtasks.map((s) =>
      s.id === subId ? { ...s, completed: !s.completed } : s
    );
    await patchTask({ subtasks: next });
  }

  async function handleDeleteSubtask(subId: string) {
    const next = task.subtasks.filter((s) => s.id !== subId);
    await patchTask({ subtasks: next });
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!currentUser) {
      onRequestAuth('Sign in to post a comment on this task.');
      return;
    }
    const clean = commentText.trim();
    if (!clean) return;
    try {
      const updated = await apiRequest<ProjectTask>(`/api/tasks/${task.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: clean }),
      });
      onTaskUpdated(updated);
      setCommentText('');
    } catch {
      // ignore
    }
  }

  async function handleDeleteComment(commentId: string) {
    try {
      const updated = await apiRequest<ProjectTask>(`/api/comments/${commentId}`, {
        method: 'DELETE',
      });
      onTaskUpdated(updated);
    } catch {
      // ignore
    }
  }

  async function handleDeleteTask() {
    if (!currentUser) {
      onRequestAuth('Sign in to delete tasks.');
      return;
    }
    try {
      await apiRequest(`/api/tasks/${task.id}`, { method: 'DELETE' });
      onTaskDeleted(task.id);
    } catch {
      // ignore
    }
  }

  const completedSubtasks = task.subtasks.filter((s) => s.completed).length;
  const subtaskPct =
    task.subtasks.length > 0 ? Math.round((completedSubtasks / task.subtasks.length) * 100) : 0;
  const overdue = isOverdue(task.dueDate, task.status);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-4 px-6 py-4 border-b border-zinc-200">
          <div className="flex items-center gap-2.5 text-xs text-zinc-500">
            <span className="font-mono font-medium text-zinc-900">{task.code || projectKey}</span>
            <span aria-hidden="true">·</span>
            <span>Updated {formatRelativeTime(task.updatedAt)}</span>
            {overdue && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-red-700 font-medium">Overdue</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleDeleteTask}
              className="p-2 text-zinc-400 hover:text-red-600 rounded-lg hover:bg-zinc-100 cursor-pointer"
              aria-label="Delete task"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100 cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body Split */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 thin-scrollbar">
          {/* Left: Details & Subtasks */}
          <div className="lg:col-span-7 p-6 space-y-6">
            <div className="space-y-2.5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={saveTitleAndDesc}
                aria-label="Task title"
                className="w-full text-xl font-semibold text-zinc-900 tracking-tight bg-transparent border border-transparent hover:border-zinc-200 focus:border-[#0F766E] rounded-lg px-2 py-1 -mx-2 focus:outline-none"
              />
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onBlur={saveTitleAndDesc}
                placeholder="Add context, links, or acceptance criteria..."
                className="w-full text-sm text-zinc-700 leading-relaxed bg-zinc-50/70 border border-zinc-200 focus:bg-white focus:border-[#0F766E] rounded-lg p-3 focus:outline-none resize-none"
              />
              {savingText && <p className="text-[11px] text-zinc-400">Saving changes...</p>}
            </div>

            {/* Metadata Controls */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">Status</label>
                <select
                  value={task.status}
                  onChange={(e) => patchTask({ status: e.target.value as TaskStatus })}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                >
                  {STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">Priority</label>
                <select
                  value={task.priority}
                  onChange={(e) => patchTask({ priority: e.target.value as TaskPriority })}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">Assignee</label>
                <select
                  value={task.assigneeId || ''}
                  onChange={(e) => patchTask({ assigneeId: e.target.value || null })}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-zinc-200 rounded-lg"
                >
                  <option value="">Unassigned</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">Due Date</label>
                <input
                  type="date"
                  value={task.dueDate}
                  onChange={(e) => patchTask({ dueDate: e.target.value })}
                  className="w-full px-2 py-2 text-xs font-mono bg-white border border-zinc-200 rounded-lg"
                />
              </div>
            </div>

            {task.tags.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>Labels: {task.tags.join(' · ')}</span>
              </div>
            )}

            {/* Subtasks Section */}
            <div className="pt-4 border-t border-zinc-200 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Subtasks{' '}
                  <span className="font-mono tabular-nums text-xs text-zinc-500 font-normal ml-1">
                    {completedSubtasks}/{task.subtasks.length}
                  </span>
                </h3>
                {task.subtasks.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-zinc-500">
                    {subtaskPct}% complete
                  </span>
                )}
              </div>

              {task.subtasks.length > 0 && (
                <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0F766E] transition-all duration-300"
                    style={{ width: `${subtaskPct}%` }}
                  />
                </div>
              )}

              <ul className="space-y-1.5">
                {task.subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-50"
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleSubtask(sub.id)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                    >
                      {sub.completed ? (
                        <CheckSquare className="w-4 h-4 text-[#0F766E] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                      <span
                        className={`text-sm truncate ${
                          sub.completed ? 'line-through text-zinc-400' : 'text-zinc-800'
                        }`}
                      >
                        {sub.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSubtask(sub.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-zinc-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove subtask"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleAddSubtask} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add a checklist item..."
                  className="flex-1 px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 rounded-lg cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>

          {/* Right: Comments & Activity */}
          <div className="lg:col-span-5 flex flex-col bg-zinc-50/50">
            <div className="flex items-center gap-1 p-1 m-4 mb-2 bg-zinc-100 rounded-lg">
              <button
                type="button"
                onClick={() => setRightTab('comments')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  rightTab === 'comments'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Comments ({task.comments.length})
              </button>
              <button
                type="button"
                onClick={() => setRightTab('activity')}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  rightTab === 'activity'
                    ? 'bg-white text-zinc-900 shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Activity ({task.activities.length})
              </button>
            </div>

            {rightTab === 'comments' ? (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-2 space-y-3 min-h-[220px] thin-scrollbar">
                  {task.comments.length === 0 ? (
                    <p className="text-xs text-zinc-500 py-8 text-center">
                      No comments yet. Discuss next steps with your team.
                    </p>
                  ) : (
                    task.comments.map((comment) => (
                      <div key={comment.id} className="flex items-start gap-2.5">
                        <Avatar name={comment.authorName} color={comment.authorColor} size="sm" />
                        <div className="flex-1 min-w-0 bg-white border border-zinc-200 rounded-lg px-3.5 py-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-zinc-900 truncate">
                              {comment.authorName}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-[11px] text-zinc-400">
                                {formatRelativeTime(comment.createdAt)}
                              </span>
                              {currentUser && currentUser.id === comment.userId && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(comment.id)}
                                  className="text-zinc-300 hover:text-red-600 cursor-pointer"
                                  aria-label="Delete comment"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-zinc-700 leading-relaxed break-words">
                            {comment.content}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleAddComment}
                  className="p-4 border-t border-zinc-200 bg-white flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Write a comment..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0F766E]/25"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center p-2 text-white bg-[#0F766E] hover:bg-[#0D625C] rounded-lg cursor-pointer"
                    aria-label="Send comment"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 thin-scrollbar">
                {task.activities.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-8">No recorded activity yet.</p>
                ) : (
                  task.activities.map((item) => (
                    <div key={item.id} className="flex items-start gap-2.5 text-xs">
                      <Clock className="w-3.5 h-3.5 text-zinc-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-zinc-700">
                          <span className="font-semibold text-zinc-900">{item.actorName}</span>{' '}
                          {item.action}
                        </p>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          {formatRelativeTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
