import { Avatar } from './Avatar';
import type { Project, ProjectTask, PublicUser, TaskPriority, TaskStatus } from '../types';

interface OverviewPanelProps {
  project: Project;
  tasks: ProjectTask[];
  members: PublicUser[];
  onOpenTask: (task: ProjectTask) => void;
}

const STATUS_ROWS: { key: TaskStatus; label: string; color: string }[] = [
  { key: 'backlog', label: 'Backlog', color: '#71717A' },
  { key: 'in_progress', label: 'In Progress', color: '#1D4ED8' },
  { key: 'in_review', label: 'In Review', color: '#B45309' },
  { key: 'done', label: 'Done', color: '#0F766E' },
];

const PRIORITY_ROWS: TaskPriority[] = ['Urgent', 'High', 'Medium', 'Low'];

export function OverviewPanel({ project, tasks, members, onOpenTask }: OverviewPanelProps) {
  const total = tasks.length;
  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const activeCount = tasks.filter((t) => t.status === 'in_progress' || t.status === 'in_review').length;
  const today = new Date().toISOString().slice(0, 10);
  const overdueTasks = tasks.filter((t) => t.status !== 'done' && t.dueDate < today);
  const completionPct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  const projectMembers = members.filter((m) => project.memberIds.includes(m.id));
  const upcomingTasks = tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Top 4 KPI strip computed directly from DB state */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Completion Rate</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900 mt-1">
            {completionPct}%
          </p>
          <p className="text-xs text-zinc-500 mt-1 font-mono tabular-nums">
            {doneCount} of {total} tasks done
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Active Work</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900 mt-1">
            {activeCount}
          </p>
          <p className="text-xs text-zinc-500 mt-1">In Progress or In Review</p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Overdue Tasks</p>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              overdueTasks.length > 0 ? 'text-red-700' : 'text-zinc-900'
            }`}
          >
            {overdueTasks.length}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {overdueTasks.length > 0 ? 'Needs attention' : 'All on schedule'}
          </p>
        </div>

        <div className="bg-white border border-zinc-200 rounded-xl p-5">
          <p className="text-xs text-zinc-500">Team Members</p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-zinc-900 mt-1">
            {projectMembers.length}
          </p>
          <p className="text-xs text-zinc-500 mt-1">Assigned to {project.key}</p>
        </div>
      </div>

      {/* Breakdown Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900">Status Breakdown</h2>
          <div className="space-y-3.5">
            {STATUS_ROWS.map((row) => {
              const count = tasks.filter((t) => t.status === row.key).length;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={row.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-700 font-medium">{row.label}</span>
                    <span className="font-mono tabular-nums text-zinc-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-zinc-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
          <h2 className="text-sm font-semibold text-zinc-900">Priority Distribution</h2>
          <div className="divide-y divide-zinc-100 text-sm">
            {PRIORITY_ROWS.map((prio) => {
              const count = tasks.filter((t) => t.priority === prio).length;
              const openCount = tasks.filter((t) => t.priority === prio && t.status !== 'done').length;
              return (
                <div key={prio} className="flex items-center justify-between py-2.5">
                  <span className="font-medium text-zinc-800">{prio}</span>
                  <span className="text-xs font-mono tabular-nums text-zinc-500">
                    {openCount} open · {count} total
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Team Workload & Upcoming Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-900">Team Workload</h2>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 text-xs text-zinc-500">
              <tr>
                <th className="text-left font-medium px-6 py-2.5">Member</th>
                <th className="text-right font-medium px-4 py-2.5">Open</th>
                <th className="text-right font-medium px-6 py-2.5">Done</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {projectMembers.map((member) => {
                const open = tasks.filter((t) => t.assigneeId === member.id && t.status !== 'done').length;
                const done = tasks.filter((t) => t.assigneeId === member.id && t.status === 'done').length;
                return (
                  <tr key={member.id} className="hover:bg-zinc-50/70">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={member.name} color={member.avatarColor} size="sm" />
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-900 truncate">{member.name}</p>
                          <p className="text-xs text-zinc-500 truncate">{member.role}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-right px-4 py-3 font-mono tabular-nums text-zinc-700">{open}</td>
                    <td className="text-right px-6 py-3 font-mono tabular-nums text-zinc-500">{done}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-zinc-100">
            <h2 className="text-sm font-semibold text-zinc-900">Upcoming Deadlines</h2>
          </div>
          {upcomingTasks.length === 0 ? (
            <p className="text-xs text-zinc-500 p-6 text-center">Every task in this project is done.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {upcomingTasks.map((task) => {
                const overdue = task.dueDate < today;
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="w-full text-left flex items-center justify-between gap-4 px-6 py-3 hover:bg-zinc-50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-zinc-900 truncate">
                          <span className="font-mono text-xs text-zinc-400 mr-2">{task.code}</span>
                          {task.title}
                        </p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {task.priority} · {task.assigneeName || 'Unassigned'}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                          overdue ? 'text-red-700 font-medium' : 'text-zinc-500'
                        }`}
                      >
                        {overdue ? 'Overdue · ' : ''}
                        {task.dueDate}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
