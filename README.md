# Kestrel — Project Management Tool (`CodeAlpha_ProjectManagement`)

Full-stack submission for **CodeAlpha Full Stack Development Internship — Task 3: Project Management Tool**.

Kestrel is a collaborative Trello- and Asana-inspired project management workspace built with **React, TypeScript, Tailwind CSS, Express.js, WebSockets (`ws`), and a normalized JSON database**. Teams can create group projects, organize task cards across Kanban boards or dense list views, assign tasks, track subtasks, communicate via threaded comments, inspect real-time project analytics, and receive live WebSocket notifications.

---

## Core Internship Requirements Covered

| Requirement | Implementation |
| --- | --- |
| **Create Group Projects** | Create group projects with custom keys (e.g., `CP`, `DS`, `MA`), color markers, descriptions, and multi-member invitations. Creators can delete projects they own. |
| **Assign Tasks** | Full CRUD for tasks with sequential project codes (`CP-1`, `CP-2`), assignees, priorities (`Low`, `Medium`, `High`, `Urgent`), due dates, and labels. |
| **Comment & Communicate** | Real-time threaded comments inside every task card with timestamps, author avatars, and owner-only comment deletion. |
| **Authentication System** | Registration, sign-in, and zero-config Guest Reviewer session powered by salted `crypto.scryptSync` password hashing and HMAC-SHA256 bearer tokens. |
| **Project Boards & Task Cards** | Interactive 4-column drag-and-drop Kanban board (`Backlog`, `In Progress`, `In Review`, `Done`) plus accessible status dropdowns inside modals and list rows. |
| **Backend Database** | Atomic file-backed relational-style JSON database (`data/pm_db.json`) managing **`users`**, **`projects`**, **`tasks`**, **`comments`**, **`activities`**, and **`notifications`**. |
| **Bonus: WebSockets & Notifications** | Real-time bidirectional WebSocket server (`/ws`) broadcasting project/task changes, comments, live online presence counts, and instant activity notifications across connected clients. |

---

## Unique Standout Features

1. **Three Seamless Views (`Board` · `List` · `Overview`)** — Switch between a drag-and-drop Kanban board, an Asana-style compact table with inline status/assignee editors, and a real-time analytics overview.
2. **Subtasks & Completion Progress** — Break any task into checkable sub-items persisted on the server, complete with live completion bars (`2/3 done`) on cards, list rows, and the task modal.
3. **Automatic Task Audit Trail** — Every status move, priority change, and assignee update is logged automatically under the task's **Activity** tab.
4. **Real Database Overview Analytics** — Live completion rate, active work count, overdue alerts, status distribution bars, priority breakdown, team workload table, and upcoming deadlines.
5. **Overdue Deadline Highlighting** — Past-due incomplete tasks are explicitly labeled `"Overdue"` / `"Late"` (paired with accessible contrast, never color alone).
6. **Smart Workspace Filtering** — Filter tasks live by keyword, key code (`CP-2`), label, priority level, or **"Assigned to me"**.
7. **Live Collaboration Toasts & Auto-Reconnect** — When a collaborator updates a task or comments in another browser tab, a subtle live toast appears and the board reconciles idempotently by ID.

---

## Security Safeguards

- **Password Hashing:** Per-user random salt + `crypto.scryptSync`, checked with `crypto.timingSafeEqual`.
- **Stateless Bearer Sessions:** HMAC-SHA256 signed tokens held strictly in client JS memory (never written to `localStorage` or `sessionStorage`).
- **Server-Side Access Checks:** Protected routes require authentication; deleting a project is restricted to its creator, and deleting a comment is restricted to its author.
- **Input Validation:** Every field (status, priority, dates, tags, subtask titles, comments) is type-checked, allowlist-validated, and length-capped on the server.
- **Safe Text Rendering:** All user-generated text renders exclusively through React JSX text bindings.

---

## Project Structure

```text
├── server.ts                    # Express.js REST API, auth routes, and WebSocket server
├── server/
│   ├── auth.ts                  # scrypt password hashing & HMAC-SHA256 token verification
│   └── db.ts                    # Normalized JSON database (users, projects, tasks, comments, activities, notifications)
├── src/
│   ├── App.tsx                  # 3-zone top bar shell (Board, List, Overview)
│   ├── api.ts                   # In-memory token API client & relative date helpers
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── index.css                # Tailwind CSS v4 typography & theme setup
│   └── components/
│       ├── ProjectWorkspace.tsx # Sidebar, Kanban board, List view, modals, WebSocket client
│       ├── TaskDetailModal.tsx  # Inline edit, subtasks checklist, comments, activity log
│       ├── OverviewPanel.tsx    # Real DB analytics, team workload, upcoming deadlines
│       ├── AuthModal.tsx        # Register, Sign In, and Guest Reviewer modal
│       └── Avatar.tsx           # Accessible initials avatar component
├── data/
│   └── pm_db.json               # Auto-created persistent database file
├── index.html                   # Entry HTML & font imports
├── package.json                 # Scripts & dependencies
└── .env.example                 # Environment variable template
```

---

## REST API & WebSocket Reference

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register a new team member |
| `POST` | `/api/auth/login` | Public | Sign in and obtain a bearer token |
| `POST` | `/api/auth/guest` | Public | Create an ephemeral guest reviewer session |
| `GET` | `/api/auth/me` | Required | Return current authenticated user |
| `GET` | `/api/workspace` | Optional | Fetch projects, hydrated tasks, members, notifications, and presence count |
| `POST` | `/api/projects` | Required | Create a new group project with selected members |
| `DELETE` | `/api/projects/:id` | Creator | Delete a project and its tasks/comments |
| `POST` | `/api/tasks` | Required | Create a new task card with auto-incremented project code |
| `PATCH` | `/api/tasks/:id` | Required | Update status, priority, assignee, due date, tags, or subtasks |
| `DELETE` | `/api/tasks/:id` | Required | Delete a task card and its related comments/activity |
| `POST` | `/api/tasks/:id/comments` | Required | Post a comment inside a task |
| `DELETE` | `/api/comments/:id` | Owner | Delete own comment |
| `POST` | `/api/notifications/read` | Required | Mark all notifications as read |

**WebSocket Channel:** `ws://<host>/ws` — broadcasts `presence:update`, `member:joined`, `project:created`, `project:deleted`, `task:created`, `task:updated`, `task:deleted`, and `notification:created`.

---

## How to Run Locally

### Prerequisites
- Node.js 18+ (Node 20+ recommended)
- npm

### Setup & Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (optional)
cp .env.example .env

# 3. Start Express + Vite + WebSocket server
npm run dev
```

Open **`http://localhost:3000`** in **two browser tabs** to test real-time drag-and-drop task moves, comments, and live notifications over WebSockets.

### Production Build

```bash
npm run build
NODE_ENV=production npm start
```
