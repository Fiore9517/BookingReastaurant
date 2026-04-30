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

// ── Validation ──
function validate() {
  let ok = true;
  const rules = [
    { id: 'nome',     msg: 'Inserisci il tuo nome.',              test: v => v.trim().length >= 2 },
    { id: 'email',    msg: 'Inserisci un\'email valida.',          test: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) },
    { id: 'telefono', msg: 'Inserisci un numero di telefono.',     test: v => v.replace(/\s/g,'').length >= 8 },
    { id: 'data',     msg: 'Seleziona una data.',                  test: v => !!v },
    { id: 'ora',      msg: 'Scegli un orario.',                    test: v => !!v },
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
    nome:         document.getElementById('nome').value.trim(),
    email:        document.getElementById('email').value.trim().toLowerCase(),
    telefono:     document.getElementById('telefono').value.trim(),
    data:         document.getElementById('data').value,
    ora:          document.getElementById('ora').value,
    persone:      parseInt(document.getElementById('persone').value),
    bambini:      parseInt(document.getElementById('bambini').value),
    intolleranze: intolleranze,
    note:         document.getElementById('note').value.trim(),
    status:       'in_attesa',
    created_at:   new Date().toISOString(),
  };

  try {
    // Salva su Supabase
    const { error } = await sb.from('prenotazioni').insert([booking]);
    if (error) throw error;

    // Chiama la Edge Function per email + SMS
    await fetch(`${CONFIG.SUPABASE_URL}/functions/v1/notifica-prenotazione`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CONFIG.SUPABASE_ANON_KEY}`,
      },
      body: JSON.stringify({ booking, ristorante: CONFIG.NOME_RISTORANTE }),
    });

    // Mostra schermata successo
    document.getElementById('booking-form').style.display = 'none';
    const recap = document.getElementById('success-recap');
    recap.innerHTML = `
      <strong>📅 Data:</strong> ${formatDate(booking.data)} alle ${booking.ora}<br>
      <strong>👥 Coperti:</strong> ${booking.persone} adult${booking.persone === 1 ? 'o' : 'i'}${booking.bambini ? ` + ${booking.bambini} bambin${booking.bambini === 1 ? 'o' : 'i'}` : ''}<br>
      ${booking.intolleranze.length ? `<strong>⚠️ Intolleranze:</strong> ${booking.intolleranze.join(', ')}<br>` : ''}
      <strong>📧 Conferma a:</strong> ${booking.email}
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
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
