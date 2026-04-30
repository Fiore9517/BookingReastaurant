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
  if (error) { errEl.textContent = 'Credenziali non valide. Riprova.'; return; }
  showDashboard(email);
}

async function doLogout() {
  await sb.auth.signOut();
  document.getElementById('dashboard').style.display = 'none';
  document.getElementById('login-screen').style.display = 'flex';
}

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
  if (currentView !== 'orari') renderBookings();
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
  oggi:       'Prenotazioni di oggi',
  domani:     'Prenotazioni di domani',
  tutte:      'Tutte le prenotazioni',
  attesa:     'In attesa di conferma',
  confermate: 'Prenotazioni confermate',
  rifiutate:  'Prenotazioni rifiutate',
  orari:      'Gestione Orari',
};

function setView(view, btn) {
  currentView = view;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('view-title').textContent = VIEW_TITLES[view] || '';

  // Nascondi/mostra barra di ricerca
  const searchBar = document.getElementById('search-bar');
  if (searchBar) searchBar.style.display = view === 'orari' ? 'none' : '';

  if (view === 'orari') {
    loadOrariAdmin();
  } else {
    renderBookings();
  }
}

function filterBookings() {
  const search = (document.getElementById('search-input').value || '').toLowerCase().trim();
  return allBookings.filter(b => {
    if (currentView === 'oggi')       { if (b.data !== todayStr()) return false; }
    if (currentView === 'domani')     { if (b.data !== tomorrowStr()) return false; }
    if (currentView === 'attesa')     { if (b.status !== 'in_attesa') return false; }
    if (currentView === 'confermate') { if (b.status !== 'confermata') return false; }
    if (currentView === 'rifiutate')  { if (b.status !== 'rifiutata') return false; }
    if (search) {
      return b.nome.toLowerCase().includes(search) || (b.telefono || '').includes(search);
    }
    return true;
  });
}

// ══════════════════════════════
// RENDER PRENOTAZIONI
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
      <button class="act-btn act-ok" onclick="event.stopPropagation(); changeStatus(${b.id},'confermata')">✓ Conferma</button>
      <button class="act-btn act-no" onclick="event.stopPropagation(); changeStatus(${b.id},'rifiutata')">✗ Rifiuta</button>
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
      <button class="act-btn act-ok" onclick="changeStatus(${b.id},'confermata'); closeModal()">✓ Conferma</button>
      <button class="act-btn act-no" onclick="changeStatus(${b.id},'rifiutata'); closeModal()">✗ Rifiuta</button>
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

  // Notifica via Edge Function — usa status NUOVO, non quello del booking locale
  const booking = allBookings.find(b => b.id === id);
  if (booking) {
    await fetch(CONFIG.SUPABASE_URL + '/functions/v1/notifica-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({
        booking,
        ristorante: CONFIG.NOME_RISTORANTE,
        status: status   // <-- passa il nuovo status esplicitamente
      }),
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
// GESTIONE ORARI
// ══════════════════════════════
async function loadOrariAdmin() {
  const grid = document.getElementById('bookings-grid');
  grid.innerHTML = '<div class="empty-state">Caricamento orari…</div>';

  const { data: orari, error } = await sb
    .from('orari')
    .select('*')
    .order('ora', { ascending: true });

  if (error) { grid.innerHTML = '<div class="empty-state">Errore nel caricamento.</div>'; return; }

  grid.innerHTML = `
    <div style="max-width:680px;display:flex;flex-direction:column;gap:16px">

      <!-- Aggiungi nuovo slot -->
      <div style="background:#fff;border:1px solid #e8e2db;border-radius:14px;padding:20px">
        <h3 style="margin:0 0 14px;font-size:15px;color:#2C1A0E">➕ Aggiungi orario</h3>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;color:#7A6355">Orario</label>
            <input type="time" id="new-ora" style="${inputStyle()}" />
          </div>
          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;color:#7A6355">Fascia</label>
            <select id="new-fascia" style="${inputStyle()}">
              <option value="Pranzo">☀️ Pranzo</option>
              <option value="Cena" selected>🌙 Cena</option>
            </select>
          </div>
          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;color:#7A6355">Capienza max</label>
            <input type="number" id="new-capienza" value="30" min="1" max="999" style="${inputStyle()};width:80px" />
          </div>
          <div style="display:flex;flex-direction:column;gap:4px">
            <label style="font-size:12px;color:#7A6355">Tolleranza</label>
            <input type="number" id="new-tolleranza" value="10" min="0" max="99" style="${inputStyle()};width:70px" />
          </div>
          <button onclick="addOrario()" style="${btnPrimaryStyle()}">Aggiungi</button>
        </div>
        <p style="margin:10px 0 0;font-size:11px;color:#aaa">La tolleranza è il numero di prenotazioni extra oltre la capienza prima di bloccare il form.</p>
      </div>

      <!-- Lista orari esistenti -->
      <div style="background:#fff;border:1px solid #e8e2db;border-radius:14px;padding:20px">
        <h3 style="margin:0 0 14px;font-size:15px;color:#2C1A0E">🕐 Orari configurati</h3>
        <div id="orari-list" style="display:flex;flex-direction:column;gap:10px">
          ${orari.length ? orari.map(o => orarioRow(o)).join('') : '<p style="color:#aaa;font-size:13px">Nessun orario configurato.</p>'}
        </div>
      </div>

    </div>
  `;
}

function inputStyle() {
  return 'padding:8px 12px;border:1px solid #e8e2db;border-radius:8px;font-size:14px;color:#2C1A0E;background:#faf8f5';
}

function btnPrimaryStyle() {
  return 'padding:9px 18px;background:#7C3A1E;color:#fff;border:none;border-radius:8px;font-size:14px;cursor:pointer;font-weight:600;white-space:nowrap';
}

function orarioRow(o) {
  const fasciaEmoji = o.fascia === 'Pranzo' ? '☀️' : '🌙';
  const toggleColor = o.attivo ? '#437a22' : '#aaa';
  const toggleLabel = o.attivo ? '✓ Attivo' : '○ Disattivo';
  return `
    <div id="row-${o.id}" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:12px 14px;background:#faf8f5;border-radius:10px;border:1px solid #ede8e2">
      <strong style="font-size:17px;min-width:52px;color:#2C1A0E">${o.ora}</strong>
      <span style="font-size:13px;color:#7A6355;min-width:70px">${fasciaEmoji} ${o.fascia}</span>
      <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#555">
        Capienza:
        <input type="number" value="${o.capienza_max}" min="1" max="999"
          onchange="updateOrario(${o.id}, 'capienza_max', this.value)"
          style="width:60px;${inputStyle()};padding:5px 8px" />
      </label>
      <label style="display:flex;align-items:center;gap:6px;font-size:13px;color:#555">
        Tolleranza:
        <input type="number" value="${o.tolleranza}" min="0" max="99"
          onchange="updateOrario(${o.id}, 'tolleranza', this.value)"
          style="width:55px;${inputStyle()};padding:5px 8px" />
      </label>
      <button onclick="toggleOrario(${o.id}, ${o.attivo})"
        style="padding:6px 14px;border-radius:20px;border:1px solid ${toggleColor};color:${toggleColor};background:transparent;cursor:pointer;font-size:12px;font-weight:600">
        ${toggleLabel}
      </button>
      <button onclick="deleteOrario(${o.id})"
        style="padding:6px 12px;border-radius:8px;border:1px solid #e8c9c9;color:#a13544;background:transparent;cursor:pointer;font-size:12px">
        🗑 Elimina
      </button>
    </div>`;
}

async function addOrario() {
  const ora = document.getElementById('new-ora').value;
  const fascia = document.getElementById('new-fascia').value;
  const capienza_max = parseInt(document.getElementById('new-capienza').value);
  const tolleranza = parseInt(document.getElementById('new-tolleranza').value);

  if (!ora) { alert('Inserisci un orario.'); return; }

  const { error } = await sb.from('orari').insert([{ ora, fascia, capienza_max, tolleranza, attivo: true }]);
  if (error) { alert('Errore nel salvataggio: ' + error.message); return; }
  loadOrariAdmin();
}

async function updateOrario(id, campo, valore) {
  const val = campo === 'attivo' ? valore : parseInt(valore);
  const { error } = await sb.from('orari').update({ [campo]: val }).eq('id', id);
  if (error) alert('Errore nel salvataggio.');
}

async function toggleOrario(id, attuale) {
  const { error } = await sb.from('orari').update({ attivo: !attuale }).eq('id', id);
  if (error) { alert('Errore.'); return; }
  loadOrariAdmin();
}

async function deleteOrario(id) {
  if (!confirm('Eliminare questo orario?')) return;
  const { error } = await sb.from('orari').delete().eq('id', id);
  if (error) { alert('Errore nella cancellazione.'); return; }
  loadOrariAdmin();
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
