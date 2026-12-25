require('dotenv').config();
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { COOKIE_NAME, signSession, attachUser, requireAuth } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());
app.use(cookieParser());
app.use(attachUser);
app.use(express.static(path.join(__dirname, 'public')));

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

// Auth routes
app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!name || !email || password.length < 6) {
    return res.status(400).json({ error: 'Name, valid email, and password (6+ chars) are required' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'Email already registered' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
    .run(name, email, passwordHash);

  const user = { id: Number(result.lastInsertRowid), name, email };
  res.cookie(COOKIE_NAME, signSession(user), getCookieOptions());
  return res.status(201).json({ user });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const row = db
    .prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?')
    .get(email);

  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const user = { id: row.id, name: row.name, email: row.email };
  res.cookie(COOKIE_NAME, signSession(user), getCookieOptions());
  return res.json({ user });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, sameSite: 'lax' });
  return res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  return res.json({ user: req.user || null });
});

// Team members for assignee dropdown
app.get('/api/users', requireAuth, (req, res) => {
  const users = db.prepare('SELECT id, name, email FROM users ORDER BY name ASC').all();
  return res.json({ users });
});

// Tasks CRUD
app.get('/api/tasks', requireAuth, (req, res) => {
  const status = req.query.status;
  const assigneeId = req.query.assignee_id;

  let sql = `
    SELECT
      t.*,
      creator.name AS creator_name,
      assignee.name AS assignee_name,
      (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count
    FROM tasks t
    JOIN users creator ON creator.id = t.created_by
    LEFT JOIN users assignee ON assignee.id = t.assignee_id
    WHERE 1=1
  `;
  const params = [];

  if (status && ['todo', 'in_progress', 'done'].includes(status)) {
    sql += ' AND t.status = ?';
    params.push(status);
  }
  if (assigneeId && /^\d+$/.test(String(assigneeId))) {
    sql += ' AND t.assignee_id = ?';
    params.push(Number(assigneeId));
  }

  sql += ' ORDER BY t.updated_at DESC, t.id DESC';
  const tasks = db.prepare(sql).all(...params);
  return res.json({ tasks });
});

app.post('/api/tasks', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const status = ['todo', 'in_progress', 'done'].includes(req.body?.status) ? req.body.status : 'todo';
  const priority = ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : 'medium';
  const dueDate = String(req.body?.due_date || '').trim();
  const assigneeId = req.body?.assignee_id ? Number(req.body.assignee_id) : req.user.id;

  if (!title) {
    return res.status(400).json({ error: 'Task title is required' });
  }

  const result = db
    .prepare(`
      INSERT INTO tasks (title, description, status, priority, due_date, created_by, assignee_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(title, description, status, priority, dueDate, req.user.id, assigneeId);

  const task = db
    .prepare(`
      SELECT t.*, creator.name AS creator_name, assignee.name AS assignee_name, 0 AS comment_count
      FROM tasks t
      JOIN users creator ON creator.id = t.created_by
      LEFT JOIN users assignee ON assignee.id = t.assignee_id
      WHERE t.id = ?
    `)
    .get(result.lastInsertRowid);

  return res.status(201).json({ task });
});

app.patch('/api/tasks/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Task not found' });

  const title = req.body?.title !== undefined ? String(req.body.title).trim() : existing.title;
  const description = req.body?.description !== undefined ? String(req.body.description).trim() : existing.description;
  const status = ['todo', 'in_progress', 'done'].includes(req.body?.status) ? req.body.status : existing.status;
  const priority = ['low', 'medium', 'high'].includes(req.body?.priority) ? req.body.priority : existing.priority;
  const dueDate = req.body?.due_date !== undefined ? String(req.body.due_date).trim() : existing.due_date;
  const assigneeId =
    req.body?.assignee_id !== undefined
      ? (req.body.assignee_id ? Number(req.body.assignee_id) : null)
      : existing.assignee_id;

  if (!title) return res.status(400).json({ error: 'Task title cannot be empty' });

  db.prepare(`
    UPDATE tasks
    SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, assignee_id = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(title, description, status, priority, dueDate, assigneeId, id);

  const task = db
    .prepare(`
      SELECT t.*, creator.name AS creator_name, assignee.name AS assignee_name,
             (SELECT COUNT(*) FROM comments c WHERE c.task_id = t.id) AS comment_count
      FROM tasks t
      JOIN users creator ON creator.id = t.created_by
      LEFT JOIN users assignee ON assignee.id = t.assignee_id
      WHERE t.id = ?
    `)
    .get(id);

  return res.json({ task });
});

app.delete('/api/tasks/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Task not found' });
  return res.json({ ok: true });
});

// Comments
app.get('/api/tasks/:id/comments', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const comments = db
    .prepare(`
      SELECT c.*, u.name AS author_name
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.task_id = ?
      ORDER BY c.created_at ASC, c.id ASC
    `)
    .all(id);
  return res.json({ comments });
});

app.post('/api/tasks/:id/comments', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const body = String(req.body?.body || '').trim();
  if (!body) return res.status(400).json({ error: 'Comment cannot be empty' });

  const task = db.prepare('SELECT id FROM tasks WHERE id = ?').get(id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const result = db
    .prepare('INSERT INTO comments (task_id, user_id, body) VALUES (?, ?, ?)')
    .run(id, req.user.id, body);

  db.prepare('UPDATE tasks SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);

  const comment = db
    .prepare(`
      SELECT c.*, u.name AS author_name
      FROM comments c
      JOIN users u ON u.id = c.user_id
      WHERE c.id = ?
    `)
    .get(result.lastInsertRowid);

  return res.status(201).json({ comment });
});

app.listen(PORT, () => {
  console.log(`Task Collab server running at http://localhost:${PORT}`);
});