# 🍕 Sistema Prenotazioni Ristorante
## Guida completa all'installazione

---

## Struttura del progetto

```
ristorante-booking/
├── public/
│   ├── index.html          ← Pagina prenotazione (cliente)
│   ├── css/style.css
│   └── js/
│       ├── config.js       ← ⚠️ Da configurare con i tuoi dati
│       └── booking.js
├── admin/
│   ├── index.html          ← Pannello ristorante (protetto da login)
│   ├── admin.css
│   └── admin.js
└── supabase/
    ├── schema.sql              ← Database
    ├── notifica-prenotazione.ts  ← Edge Function (nuova prenotazione)
    └── notifica-status.ts        ← Edge Function (conferma/rifiuto)
```

---

## STEP 1 — Supabase (database)

1. Vai su https://app.supabase.com e crea un account gratuito
2. Crea un nuovo progetto (scegli un nome e una password sicura)
3. Vai su **SQL Editor** → **New query**
4. Incolla il contenuto di `supabase/schema.sql` e clicca **Run**
5. Vai su **Settings → API** e copia:
   - `Project URL` → es. `https://abcdef.supabase.co`
   - `anon public key` → chiave lunga che inizia con `eyJ...`
6. Apri `public/js/config.js` e incolla i valori nei campi `SUPABASE_URL` e `SUPABASE_ANON_KEY`

### Crea l'utente admin
- Supabase → **Authentication → Users → Invite user**
- Inserisci l'email del ristorante e imposta una password
- Usa queste credenziali per accedere al pannello `/admin/`

---

## STEP 2 — Resend (email gratis fino a 3.000/mese)

1. Registrati su https://resend.com
2. Vai su **API Keys → Create API Key**
3. In **Domains**, aggiungi e verifica il tuo dominio (es. `ristorante.it`)
4. Aggiorna `notifica-prenotazione.ts` e `notifica-status.ts`:
   - Cambia `prenotazioni@tuodominio.com` con la tua email verificata

---

## STEP 3 — Twilio (SMS)

1. Registrati su https://twilio.com (trial gratuito per testare)
2. Dalla **Console Dashboard** copia:
   - `Account SID`
   - `Auth Token`
3. Vai su **Phone Numbers → Get a number** (scegli un numero italiano o internazionale)
4. Tieni pronti questi 3 valori per lo Step 4

---

## STEP 4 — Deploy Edge Functions (Supabase)

### Prerequisiti
```bash
npm install -g supabase
supabase login
```

### Deploy
```bash
# Entra nella cartella del progetto
cd ristorante-booking

# Collega al tuo progetto Supabase (trovi il project-ref nell'URL: app.supabase.com/project/[REF])
supabase link --project-ref IL_TUO_PROJECT_REF

# Imposta le variabili segrete (sostituisci con i tuoi valori reali)
supabase secrets set \
  RESEND_API_KEY="re_xxxxxxxxxxxx" \
  TWILIO_ACCOUNT_SID="ACxxxxxxxxxxxx" \
  TWILIO_AUTH_TOKEN="xxxxxxxxxxxx" \
  TWILIO_PHONE_FROM="+12015551234" \
  RISTORANTE_EMAIL="info@tuoristorante.it" \
  RISTORANTE_PHONE="+393331234567" \
  RISTORANTE_NOME="La Tua Pizzeria"

# Deploy delle due funzioni
supabase functions deploy notifica-prenotazione --no-verify-jwt
supabase functions deploy notifica-status --no-verify-jwt
```

---

## STEP 5 — Pubblica il sito

### Opzione A: Netlify (gratis, semplicissimo)
1. Vai su https://netlify.com e crea un account
2. Trascina la cartella `public/` su Netlify Drop (https://app.netlify.com/drop)
3. Il sito sarà online in 30 secondi con URL tipo `https://amazing-name.netlify.app`
4. Per il pannello admin, trascina la cartella `admin/` su un secondo sito Netlify
5. Aggiorna `CONFIG.ADMIN_URL` in `config.js` con l'URL del pannello admin

### Opzione B: Dominio personalizzato
- Su Netlify → **Domain settings → Add custom domain**
- Segui le istruzioni per puntare il DNS al sito

---

## Flusso completo

```
Cliente compila form
       ↓
Dati salvati su Supabase
       ↓
Edge Function inviata:
  • Email al cliente (ricevuta)
  • Email al ristorante (notifica)
  • SMS al cliente
  • SMS al ristorante
       ↓
Ristorante vede la prenotazione nel pannello /admin/
       ↓
Ristorante clicca "Conferma" o "Rifiuta"
       ↓
Edge Function inviata:
  • Email al cliente (conferma o rifiuto)
  • SMS al cliente (conferma o rifiuto)
```

---

## Personalizzazioni rapide

| Cosa cambiare | Dove |
|---|---|
| Nome ristorante | `config.js` → `NOME_RISTORANTE` |
| Colori del sito | `css/style.css` → variabili `#C0522A` (arancio) e `#2C1F14` (scuro) |
| Orari disponibili | `index.html` → tag `<option>` dentro `<select id="ora">` |
| Numero massimo persone | `index.html` → `max="20"` sull'input `persone` |
| Logo | Sostituisci l'emoji 🍕 nell'hero con un tag `<img>` |

---

## Supporto

Per problemi con Supabase: https://supabase.com/docs  
Per problemi con Resend: https://resend.com/docs  
Per problemi con Twilio: https://www.twilio.com/docs/sms  
