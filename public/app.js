const state = { user: null, users: [], tasks: [], authMode: 'login', activeCommentTaskId: null, pollTimer: null };
const els = {
  authView: document.getElementById('auth-view'), appView: document.getElementById('app-view'),
  tabLogin: document.getElementById('tab-login'), tabRegister: document.getElementById('tab-register'),
  authForm: document.getElementById('auth-form'), nameGroup: document.getElementById('name-group'),
  authName: document.getElementById('auth-name'), authEmail: document.getElementById('auth-email'),
  authPassword: document.getElementById('auth-password'), authSubmit: document.getElementById('auth-submit'),
  authError: document.getElementById('auth-error'), currentUserLabel: document.getElementById('current-user-label'),
  logoutBtn: document.getElementById('logout-btn'), openCreateBtn: document.getElementById('open-create-btn'),
  filterStatus: document.getElementById('filter-status'), filterAssignee: document.getElementById('filter-assignee'),
  pollStatus: document.getElementById('poll-status'),
  cols: { todo: document.getElementById('col-todo'), in_progress: document.getElementById('col-in_progress'), done: document.getElementById('col-done') },
  counts: { todo: document.getElementById('count-todo'), in_progress: document.getElementById('count-in_progress'), done: document.getElementById('count-done') },
  taskModal: document.getElementById('task-modal'), taskForm: document.getElementById('task-form'),
  taskModalTitle: document.getElementById('task-modal-title'), closeTaskModal: document.getElementById('close-task-modal'),
  taskId: document.getElementById('task-id'), taskTitle: document.getElementById('task-title'),
  taskDescription: document.getElementById('task-description'), taskStatus: document.getElementById('task-status'),
  taskPriority: document.getElementById('task-priority'), taskAssignee: document.getElementById('task-assignee'),
  taskDueDate: document.getElementById('task-due-date'), taskError: document.getElementById('task-error'),
  deleteTaskBtn: document.getElementById('delete-task-btn'), commentsModal: document.getElementById('comments-modal'),
  closeCommentsModal: document.getElementById('close-comments-modal'), commentsTaskTitle: document.getElementById('comments-task-title'),
  commentsTaskMeta: document.getElementById('comments-task-meta'), commentsList: document.getElementById('comments-list'),
  commentForm: document.getElementById('comment-form'), commentInput: document.getElementById('comment-input'),
};
const api = async (url, opt = {}) => {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opt });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
};
const esc = (s) => String(s || '').replace(/[&<>"']/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
const setAuthMode = (m) => {
  state.authMode = m;
  els.tabLogin.classList.toggle('active', m === 'login');
  els.tabRegister.classList.toggle('active', m === 'register');
  els.nameGroup.classList.toggle('hidden', m !== 'register');
  els.authSubmit.textContent = m === 'login' ? 'Login' : 'Create Account';
  els.authError.classList.add('hidden');
};
const renderAssignees = () => {
  const cur = els.filterAssignee.value;
  els.filterAssignee.innerHTML = '<option value="">All Teammates</option>';
  els.taskAssignee.innerHTML = '<option value="">Unassigned</option>';
  state.users.forEach((u) => { els.filterAssignee.add(new Option(u.name, u.id)); els.taskAssignee.add(new Option(u.name, u.id)); });
  els.filterAssignee.value = cur;
};
const renderBoard = () => {
  const g = { todo: [], in_progress: [], done: [] };
  state.tasks.forEach((t) => g[t.status] && g[t.status].push(t));
  for (const st of ['todo', 'in_progress', 'done']) {
    els.cols[st].innerHTML = '';
    els.counts[st].textContent = String(g[st].length);
    g[st].forEach((t) => {
      const card = document.createElement('article');
      card.className = 'task-card'; card.draggable = true; card.dataset.id = t.id;
      card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', String(t.id)));
      const next = st === 'todo' ? ['in_progress', 'Start'] : st === 'in_progress' ? ['done', 'Complete'] : null;
      card.innerHTML = `<div class="task-top"><h3 class="task-title">${esc(t.title)}</h3><span class="pill ${esc(t.priority)}">${esc(t.priority)}</span></div>
        ${t.description ? `<p class="muted" style="margin:0">${esc(t.description)}</p>` : ''}
        <div class="task-meta"><span>Assignee: ${esc(t.assignee_name || 'Unassigned')}</span>${t.due_date ? `<span>Due: ${esc(t.due_date)}</span>` : ''}<span>?? ${t.comment_count || 0}</span></div>
        <div class="task-actions">${next ? `<button class="btn ghost" data-move="${t.id}" data-to="${next[0]}">${next[1]}</button>` : ''}<button class="btn ghost" data-edit="${t.id}">Edit</button><button class="btn ghost" data-comments="${t.id}">Comments</button></div>`;
      els.cols[st].appendChild(card);
    });
  }
};
const loadWorkspace = async () => {
  const q = new URLSearchParams({ ...(els.filterStatus.value ? { status: els.filterStatus.value } : {}), ...(els.filterAssignee.value ? { assignee_id: els.filterAssignee.value } : {}) });
  const [{ users }, { tasks }] = await Promise.all([api('/api/users'), api(`/api/tasks?${q}`)]);
  state.users = users; state.tasks = tasks; renderAssignees(); renderBoard();
  els.pollStatus.textContent = `Live sync: ${new Date().toLocaleTimeString()}`;
};
const openTaskModal = (t = null) => {
  els.taskError.classList.add('hidden');
  els.taskModalTitle.textContent = t ? 'Edit Task' : 'New Task';
  els.taskId.value = t?.id || ''; els.taskTitle.value = t?.title || ''; els.taskDescription.value = t?.description || '';
  els.taskStatus.value = t?.status || 'todo'; els.taskPriority.value = t?.priority || 'medium';
  els.taskAssignee.value = t?.assignee_id || state.user?.id || ''; els.taskDueDate.value = t?.due_date || '';
  els.deleteTaskBtn.classList.toggle('hidden', !t); els.taskModal.showModal();
};
const loadComments = async () => {
  if (!state.activeCommentTaskId) return;
  const { comments } = await api(`/api/tasks/${state.activeCommentTaskId}/comments`);
  els.commentsList.innerHTML = comments.length ? comments.map((c) => `<div class="comment-item"><div class="task-meta"><strong>${esc(c.author_name)}</strong> · <span>${esc(c.created_at)}</span></div><p style="margin:6px 0 0">${esc(c.body)}</p></div>`).join('') : '<p class="muted">No comments yet.</p>';
};
els.tabLogin.onclick = () => setAuthMode('login');
els.tabRegister.onclick = () => setAuthMode('register');
els.authForm.onsubmit = async (e) => {
  e.preventDefault(); els.authError.classList.add('hidden');
  try {
    const { user } = await api(state.authMode === 'login' ? '/api/auth/login' : '/api/auth/register', {
      method: 'POST', body: JSON.stringify({ email: els.authEmail.value.trim(), password: els.authPassword.value, ...(state.authMode === 'register' ? { name: els.authName.value.trim() } : {}) }),
    });
    await showApp(user);
  } catch (err) { els.authError.textContent = err.message; els.authError.classList.remove('hidden'); }
};
els.logoutBtn.onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); clearInterval(state.pollTimer); els.appView.classList.add('hidden'); els.authView.classList.remove('hidden'); };
els.openCreateBtn.onclick = () => openTaskModal(null);
els.closeTaskModal.onclick = () => els.taskModal.close();
els.closeCommentsModal.onclick = () => { state.activeCommentTaskId = null; els.commentsModal.close(); };
els.taskForm.onsubmit = async (e) => {
  e.preventDefault();
  const id = els.taskId.value;
  const payload = { title: els.taskTitle.value.trim(), description: els.taskDescription.value.trim(), status: els.taskStatus.value, priority: els.taskPriority.value, assignee_id: els.taskAssignee.value ? Number(els.taskAssignee.value) : null, due_date: els.taskDueDate.value };
  try { await api(id ? `/api/tasks/${id}` : '/api/tasks', { method: id ? 'PATCH' : 'POST', body: JSON.stringify(payload) }); els.taskModal.close(); await loadWorkspace(); }
  catch (err) { els.taskError.textContent = err.message; els.taskError.classList.remove('hidden'); }
};
els.deleteTaskBtn.onclick = async () => { if (els.taskId.value) { await api(`/api/tasks/${els.taskId.value}`, { method: 'DELETE' }); els.taskModal.close(); await loadWorkspace(); } };
els.commentForm.onsubmit = async (e) => { e.preventDefault(); const body = els.commentInput.value.trim(); if (!body || !state.activeCommentTaskId) return; await api(`/api/tasks/${state.activeCommentTaskId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }); els.commentInput.value = ''; await loadComments(); await loadWorkspace(); };
for (const [status, col] of Object.entries(els.cols)) {
  col.ondragover = (e) => { e.preventDefault(); col.classList.add('drag-over'); };
  col.ondragleave = () => col.classList.remove('drag-over');
  col.ondrop = async (e) => { e.preventDefault(); col.classList.remove('drag-over'); const id = e.dataTransfer.getData('text/plain'); if (id) { await api(`/api/tasks/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); await loadWorkspace(); } };
}
document.onclick = async (e) => {
  const m = e.target.closest('[data-move]'); if (m) { await api(`/api/tasks/${m.dataset.move}`, { method: 'PATCH', body: JSON.stringify({ status: m.dataset.to }) }); return loadWorkspace(); }
  const ed = e.target.closest('[data-edit]'); if (ed) { const t = state.tasks.find((x) => x.id === Number(ed.dataset.edit)); if (t) openTaskModal(t); return; }
  const cm = e.target.closest('[data-comments]'); if (cm) { const t = state.tasks.find((x) => x.id === Number(cm.dataset.comments)); if (!t) return; state.activeCommentTaskId = t.id; els.commentsTaskTitle.textContent = t.title; els.commentsTaskMeta.textContent = `Assigned to ${t.assignee_name || 'Unassigned'} · ${t.status.replace('_', ' ')}`; els.commentInput.value = ''; await loadComments(); els.commentsModal.showModal(); }
};
els.filterStatus.onchange = els.filterAssignee.onchange = loadWorkspace;
async function showApp(user) {
  state.user = user; els.currentUserLabel.textContent = `Signed in as ${user.name} (${user.email})`;
  els.authView.classList.add('hidden'); els.appView.classList.remove('hidden'); await loadWorkspace();
  clearInterval(state.pollTimer);
  state.pollTimer = setInterval(async () => { if (!els.appView.classList.contains('hidden')) { await loadWorkspace().catch(() => {}); if (els.commentsModal.open) await loadComments().catch(() => {}); } }, 5000);
}
(async () => { const { user } = await api('/api/auth/me'); if (user) await showApp(user); })();
