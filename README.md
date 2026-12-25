# Task Collaboration Tool

A full-stack Kanban-style task collaboration web application developed for **CodTech IT Solutions — Task 2**. It enables teams to register accounts, create and assign tasks across workflow stages, track priorities and deadlines, and discuss work via real-time synchronized comment threads.

---

## Key Features

- **Cookie-Based Authentication:** User registration, login, and logout backed by `bcryptjs` password hashing and HMAC-SHA256 signed `HttpOnly` session cookies.
- **Interactive Kanban Board:** Three-column workflow (**To Do**, **In Progress**, **Done**) supporting both HTML5 drag-and-drop and one-click status transitions (`Start` / `Complete`).
- **Task Assignment & Metadata:** Create, edit, and delete tasks with priority badges (`Low`, `Medium`, `High`), due dates, descriptions, and teammate assignment.
- **Filtering & Live Synchronization:** Filter tasks dynamically by status or assignee, with automatic 5-second background polling to keep boards and open comment threads synced across active sessions.
- **Per-Task Comment Threads:** Dedicated discussion modal for each task showing author names, timestamps, and live comment counts.
- **Dark Glassmorphism UI:** Responsive, high-contrast dark interface built with vanilla HTML, CSS, and JavaScript.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Runtime & Server** | Node.js, Express.js |
| **Database** | SQLite (`better-sqlite3`) with foreign-key constraints |
| **Security & Auth** | `bcryptjs`, Node `crypto` (HMAC-SHA256), `cookie-parser`, `dotenv` |
| **Frontend** | HTML5, CSS3, Vanilla JavaScript (ES6+) |
| **Dev Tooling** | `nodemon` |

---

## Project Structure

```text
codetech-task2-collab/
├── middleware/
│   └── auth.js          # Session signing, verification, and route protection middleware
├── public/
│   ├── index.html       # Auth view, Kanban board, task modal, and comments modal
│   ├── styles.css       # Dark glassmorphism theme and responsive board layout
│   └── app.js           # Client state, API helpers, drag-and-drop, and live polling
├── screenshots/
│   ├── register.png     # Registration & login interface
│   ├── home page.png    # Shared Kanban workspace
│   └── new tasks.png    # Task creation modal
├── .env.example         # Environment variable template
├── .gitignore           # Ignored files (node_modules, .env, collab.db)
├── db.js                # SQLite connection and schema initialization
├── package.json         # Project metadata and npm scripts
├── server.js            # Express server, static hosting, and REST API routes
└── README.md            # Project documentation

- **Name:** S. Kanika
- **Intern ID:** CIS1495
- **Domain:** Full Stack Web Development