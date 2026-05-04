// ── Init Supabase ──
const { createClient } = supabase;
const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);

// ── Date min = oggi ──
document.getElementById('data').min = new Date().toISOString().split('T')[0];
document.getElementById('year').textContent = new Date().getFullYear();

// ── Counter buttons ──
function changeCount(field, delta) {
  const input = document.getElementById(field);
  const min = parseInt(input.min) || 0;
  const max = parseInt(input.max) || 99;
  const newVal = Math.min(max, Math.max(min, parseInt(input.value) + delta));
  input.value = newVal;
}

// ── Orari dinamici ──
document.getElementById('data').addEventListener('change', async function() {
  await loadOrari(this.value);
});

async function loadOrari(data) {
  const select = document.getElementById('ora');
  select.innerHTML = '<option value="">Caricamento orari…</option>';
  const { data: orari, error } = await sb
    .from('orari')
    .select('*')
    .eq('attivo', true)
    .order('ora', { ascending: true });
  if (error || !orari || !orari.length) {
    select.innerHTML = '<option value="">Nessun orario disponibile</option>';
    return;
  }
  const { data: prenotazioni } = await sb
    .from('prenotazioni')
    .select('ora, persone, bambini')
    .eq('data', data)
    .neq('status', 'rifiutata')
    .neq('status', 'cancellata');
  const copertiPerOra = {};
  (prenotazioni || []).forEach(p => {
    copertiPerOra[p.ora] = (copertiPerOra[p.ora] || 0) + (p.persone || 0) + (p.bambini || 0);
  });
  let pranzoOptions = '';
  let cenaOptions = '';
  let tuttiPieni = true;
  orari.forEach(slot => {
    const occupati = copertiPerOra[slot.ora] || 0;
    const limite = slot.capienza_max + slot.tolleranza;
    const pieno = occupati >= limite;
    if (!pieno) tuttiPieni = false;
    const option = pieno
      ? `<option value="${slot.ora}" disabled>${slot.ora} — esaurito</option>`
      : `<option value="${slot.ora}">${slot.ora}</option>`;
    if (slot.fascia === 'Pranzo') pranzoOptions += option;
    else cenaOptions += option;
  });
  if (tuttiPieni) {
    select.innerHTML = '<option value="">Nessun posto disponibile per questa data</option>';
    return;
  }
  select.innerHTML = `
    <option value="">Scegli un orario</option>
    ${pranzoOptions ? `<optgroup label="🌞 Pranzo">${pranzoOptions}</optgroup>` : ''}
    ${cenaOptions ? `<optgroup label="🌙 Cena">${cenaOptions}</optgroup>` : ''}
  `;
}

// ── Validation ──
function validate() {
  let ok = true;
  const rules = [
    { id: 'nome', msg: 'Inserisci il tuo nome.', test: v => v.trim().length >= 2 },
    { id: 'email', msg: "Inserisci un'email valida.", test: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) },
    { id: 'telefono', msg: 'Inserisci un numero di telefono.', test: v => v.replace(/\s/g,'').length >= 8 },
    { id: 'data', msg: 'Seleziona una data.', test: v => !!v },
    { id: 'ora', msg: 'Scegli un orario.', test: v => !!v },
  ];
  rules.forEach(r => {
    const el = document.getElementById(r.id);
    const errEl = document.getElementById('err-' + r.id);
    const valid = r.test(el.value);
    el.classList.toggle('invalid', !valid);
    if (errEl) errEl.textContent = valid ? '' : r.msg;
    if (!valid) ok = false;
  });
  return ok;
}

// ── Format date IT ──
function formatDate(d) {
  if (!d) return '';
  const [y, m, g] = d.split('-');
  return `${g}/${m}/${y}`;
}

// ── Submit ──
document.getElementById('booking-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validate()) return;

  const btn = document.getElementById('btn-submit');
  btn.disabled = true;
  btn.querySelector('.btn-text').textContent = 'Invio in corso…';
  btn.querySelector('.btn-arrow').style.display = 'none';
  btn.querySelector('.btn-loader').style.display = 'inline';

  const intolleranze = [...document.querySelectorAll('input[name="intolleranze"]:checked')].map(c => c.value);
  const booking = {
    nome: document.getElementById('nome').value.trim(),
    email: document.getElementById('email').value.trim().toLowerCase(),
    telefono: document.getElementById('telefono').value.trim(),
    data: document.getElementById('data').value,
    ora: document.getElementById('ora').value,
    persone: parseInt(document.getElementById('persone').value),
    bambini: parseInt(document.getElementById('bambini').value),
    intolleranze: intolleranze,
    note: document.getElementById('note').value.trim(),
    status: 'in_attesa',
    created_at: new Date().toISOString(),
  };

  try {
    // Insert e recupera cancel_token
    const { data: inserted, error } = await sb
      .from('prenotazioni')
      .insert([booking])
      .select('cancel_token')
      .single();
    if (error) throw error;

    const cancelToken = inserted?.cancel_token;
    const cancelUrl = `${window.location.origin}/cancella.html?token=${cancelToken}`;

    try {
      // Email al cliente (con link cancellazione)
      const res = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/notifica-prenotazione`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ booking, ristorante: CONFIG.NOME_RISTORANTE, cancelUrl }),
      });
      const resData = await res.json();
      console.log('notifica-prenotazione risposta:', res.status, resData);

      // Email al ristorante
      const res2 = await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/avvisa-ristorante`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ booking, ristorante: CONFIG.NOME_RISTORANTE }),
      });
      const resData2 = await res2.json();
      console.log('avvisa-ristorante risposta:', res2.status, resData2);
    } catch (notifErr) {
      console.log('Notifica non disponibile:', notifErr);
    }

    document.getElementById('booking-form').style.display = 'none';
    const recap = document.getElementById('success-recap');
    recap.innerHTML = `
      <p>📅 Data: ${formatDate(booking.data)} alle ${booking.ora}</p>
      <p>👥 Coperti: ${booking.persone} adult${booking.persone === 1 ? 'o' : 'i'}${booking.bambini ? ` + ${booking.bambini} bambin${booking.bambini === 1 ? 'o' : 'i'}` : ''}</p>
      ${booking.intolleranze.length ? `<p>⚠️ Intolleranze: ${booking.intolleranze.join(', ')}</p>` : ''}
      <p>📧 Conferma a: ${booking.email}</p>
      ${cancelToken ? `<p style="margin-top:12px;font-size:0.85em;color:#888;">Puoi cancellare la prenotazione tramite il link nell'email di conferma.</p>` : ''}
    `;
    document.getElementById('success-screen').style.display = 'block';
    window.scrollTo({ top: 0, behavior: 'smooth' });

  } catch (err) {
    console.error(err);
    alert('Si è verificato un errore. Riprova tra qualche secondo o chiamaci direttamente.');
    btn.disabled = false;
    btn.querySelector('.btn-text').textContent = 'Invia la richiesta';
    btn.querySelector('.btn-arrow').style.display = 'inline';
    btn.querySelector('.btn-loader').style.display = 'none';
  }
});

function resetForm() {
  document.getElementById('booking-form').reset();
  document.getElementById('persone').value = 2;
  document.getElementById('bambini').value = 0;
  document.querySelectorAll('.invalid').forEach(el => el.classList.remove('invalid'));
  document.querySelectorAll('.err-msg').forEach(el => el.textContent = '');
  document.getElementById('booking-form').style.display = 'block';
  document.getElementById('success-screen').style.display = 'none';
  document.getElementById('ora').innerHTML = '';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
