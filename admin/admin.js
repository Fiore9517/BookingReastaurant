const { createClient } = supabase;
const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);

let allBookings = [];
let currentView = 'oggi';
let currentModal = null;

// ══════════════════════════════
// AUTH
// ══════════════════════════════
async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pass  = document.getElementById('login-pass').value;
  const errEl = document.getElementById('login-err');
  errEl.textContent = '';

  const { error } = await sb.auth.signInWithPassword({ email, password: pass });
  if (error) {
    errEl.textContent = 'Credenziali non valide. Riprova.';
    return;
  }
  showDashboard(email);
}

async function doLogout() {
  await sb.auth.signOut();
  document.getElementById('dashboard').style.display = 'none';
  document.getElementById('login-screen').style.display = 'flex';
}

// Check session on load
sb.auth.getSession().then(({ data: { session } }) => {
  if (session) showDashboard(session.user.email);
});

function showDashboard(email) {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('dashboard').style.display = 'block';
  document.getElementById('top-user').textContent = email;
  document.getElementById('top-ristorante').textContent = CONFIG.NOME_RISTORANTE;
  loadBookings();
  subscribeRealtime();
}

// ══════════════════════════════
// DATA
// ══════════════════════════════
async function loadBookings() {
  const { data, error } = await sb
    .from('prenotazioni')
    .select('*')
    .order('data', { ascending: true })
    .order('ora',  { ascending: true });

  if (error) { console.error(error); return; }
  allBookings = data || [];
  updateBadges();
  updateStats();
  renderBookings();
}

function subscribeRealtime() {
  sb.channel('prenotazioni-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'prenotazioni' }, () => {
      loadBookings();
    })
    .subscribe();
}

// ══════════════════════════════
// FILTERS
// ══════════════════════════════
function todayStr() { return new Date().toISOString().split('T')[0]; }
function tomorrowStr() {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

const VIEW_TITLES = {
  oggi: 'Prenotazioni di oggi',
  domani: 'Prenotazioni di domani',
  tutte: 'Tutte le prenotazioni',
  attesa: 'In attesa di conferma',
  confermate: 'Prenotazioni confermate',
  rifiutate: 'Prenotazioni rifiutate',
};

function setView(view, btn) {
  currentView = view;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('view-title').textContent = VIEW_TITLES[view] || '';
  renderBookings();
}

function filterBookings() {
  const search = (document.getElementById('search-input').value || '').toLowerCase().trim();
  return allBookings.filter(b => {
    if (currentView === 'oggi')      { if (b.data !== todayStr()) return false; }
    if (currentView === 'domani')    { if (b.data !== tomorrowStr()) return false; }
    if (currentView === 'attesa')    { if (b.status !== 'in_attesa') return false; }
    if (currentView === 'confermate'){ if (b.status !== 'confermata') return false; }
    if (currentView === 'rifiutate') { if (b.status !== 'rifiutata') return false; }
    if (search) {
      return b.nome.toLowerCase().includes(search) || (b.telefono || '').includes(search);
    }
    return true;
  });
}

// ══════════════════════════════
// RENDER
// ══════════════════════════════
function renderBookings() {
  const grid = document.getElementById('bookings-grid');
  const filtered = filterBookings();
  if (!filtered.length) {
    grid.innerHTML = '<div class="empty-state">Nessuna prenotazione trovata.</div>';
    return;
  }
  grid.innerHTML = filtered.map(b => bookingCard(b)).join('');
}

function formatDate(d) {
  if (!d) return '';
  const [y, m, g] = d.split('-');
  return `${g}/${m}/${y}`;
}

const STATUS_PILLS = {
  in_attesa:  '<span class="status-pill pill-attesa">⏳ In attesa</span>',
  confermata: '<span class="status-pill pill-confermata">✓ Confermata</span>',
  rifiutata:  '<span class="status-pill pill-rifiutata">✗ Rifiutata</span>',
};

function bookingCard(b) {
  const cssClass = b.status === 'in_attesa' ? 'attesa' : b.status === 'confermata' ? 'confermata' : 'rifiutata';
  const intol = (b.intolleranze || []).map(i => `<span class="intol-tag">${i}</span>`).join('');
  const bambini = b.bambini > 0 ? ` + ${b.bambini} 👶` : '';
  const actions = b.status === 'in_attesa' ? `
    <div class="bk-actions">
      <button class="act-btn act-ok"  onclick="event.stopPropagation(); changeStatus(${b.id},'confermata')">✓ Conferma</button>
      <button class="act-btn act-no"  onclick="event.stopPropagation(); changeStatus(${b.id},'rifiutata')">✗ Rifiuta</button>
    </div>` : '';
  return `
    <div class="bk-card ${cssClass}" onclick="openModal(${b.id})">
      <div class="bk-header">
        <div class="bk-name">${esc(b.nome)}</div>
        ${STATUS_PILLS[b.status] || ''}
      </div>
      <div class="bk-meta">
        <span>📅 ${formatDate(b.data)}</span>
        <span>🕐 ${b.ora}</span>
        <span>👥 ${b.persone}${bambini}</span>
      </div>
      ${intol ? `<div class="bk-intol">${intol}</div>` : ''}
      ${actions}
    </div>`;
}

// ══════════════════════════════
// MODAL DETTAGLIO
// ══════════════════════════════
function openModal(id) {
  const b = allBookings.find(x => x.id === id);
  if (!b) return;
  currentModal = id;
  const intol = (b.intolleranze || []).join(', ') || '—';
  const bambini = b.bambini > 0 ? `${b.bambini}` : '0';
  const actions = b.status === 'in_attesa' ? `
    <div class="modal-actions">
      <button class="act-btn act-ok"  onclick="changeStatus(${b.id},'confermata'); closeModal()">✓ Conferma</button>
      <button class="act-btn act-no"  onclick="changeStatus(${b.id},'rifiutata'); closeModal()">✗ Rifiuta</button>
    </div>` : `<p style="margin-top:1rem;font-size:13px;color:#7A6355">Stato: <strong>${b.status}</strong></p>`;

  document.getElementById('modal-content').innerHTML = `
    <h3>${esc(b.nome)}</h3>
    <div class="modal-row"><span>📅 Data</span><span>${formatDate(b.data)}</span></div>
    <div class="modal-row"><span>🕐 Orario</span><span>${b.ora}</span></div>
    <div class="modal-row"><span>👥 Adulti</span><span>${b.persone}</span></div>
    <div class="modal-row"><span>👶 Bambini</span><span>${bambini}</span></div>
    <div class="modal-row"><span>📧 Email</span><span>${esc(b.email)}</span></div>
    <div class="modal-row"><span>📞 Telefono</span><span>${esc(b.telefono)}</span></div>
    <div class="modal-row"><span>⚠️ Intolleranze</span><span>${esc(intol)}</span></div>
    ${b.note ? `<div class="modal-row"><span>📝 Note</span><span>${esc(b.note)}</span></div>` : ''}
    <div class="modal-row"><span>⏱ Ricevuta</span><span>${new Date(b.created_at).toLocaleString('it-IT')}</span></div>
    ${actions}
  `;
  document.getElementById('modal-overlay').style.display = 'flex';
}

function closeModal() {
  document.getElementById('modal-overlay').style.display = 'none';
  currentModal = null;
}

// ══════════════════════════════
// STATUS UPDATE
// ══════════════════════════════
async function changeStatus(id, status) {
  const { error } = await sb
    .from('prenotazioni')
    .update({ status })
    .eq('id', id);

  if (error) { alert('Errore nel salvataggio.'); return; }

  // Notifica via Edge Function
  const booking = allBookings.find(b => b.id === id);
  if (booking) {
    await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/notifica-status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ booking: { ...booking, status }, ristorante: CONFIG.NOME_RISTORANTE }),
    });
  }

  // Aggiorna locale
  const bk = allBookings.find(b => b.id === id);
  if (bk) bk.status = status;
  updateBadges();
  updateStats();
  renderBookings();
}

// ══════════════════════════════
// BADGES & STATS
// ══════════════════════════════
function updateBadges() {
  const attesa = allBookings.filter(b => b.status === 'in_attesa').length;
  const oggi   = allBookings.filter(b => b.data === todayStr() && b.status === 'in_attesa').length;
  document.getElementById('badge-attesa').textContent = attesa;
  document.getElementById('badge-oggi').textContent   = oggi;
}

function updateStats() {
  const oggiConf = allBookings.filter(b => b.data === todayStr() && b.status === 'confermata');
  const coperti  = oggiConf.reduce((sum, b) => sum + (b.persone || 0) + (b.bambini || 0), 0);
  document.getElementById('st-coperti').textContent = coperti;

  const now = new Date();
  const weekEnd = new Date(); weekEnd.setDate(now.getDate() + 7);
  const settConf = allBookings.filter(b => {
    const d = new Date(b.data);
    return d >= now && d <= weekEnd && b.status === 'confermata';
  });
  const settCop = settConf.reduce((sum, b) => sum + (b.persone || 0) + (b.bambini || 0), 0);
  document.getElementById('st-settimana').textContent = settCop;
}

// ── Escape HTML ──
function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// Enter key on login
document.getElementById('login-pass').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
