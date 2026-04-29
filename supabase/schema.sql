-- ═══════════════════════════════════════════════════════════════
--  SCHEMA SUPABASE — incolla nell'editor SQL di Supabase
--  https://app.supabase.com → SQL Editor → New query
-- ═══════════════════════════════════════════════════════════════

-- 1. Tabella prenotazioni
CREATE TABLE IF NOT EXISTS prenotazioni (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  nome          TEXT NOT NULL,
  email         TEXT NOT NULL,
  telefono      TEXT NOT NULL,
  data          DATE NOT NULL,
  ora           TEXT NOT NULL,
  persone       INT  NOT NULL DEFAULT 1,
  bambini       INT  NOT NULL DEFAULT 0,
  intolleranze  TEXT[] DEFAULT '{}',
  note          TEXT DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'in_attesa'
                CHECK (status IN ('in_attesa', 'confermata', 'rifiutata'))
);

-- 2. Indici utili
CREATE INDEX IF NOT EXISTS idx_prenotazioni_data   ON prenotazioni(data);
CREATE INDEX IF NOT EXISTS idx_prenotazioni_status ON prenotazioni(status);

-- 3. Row Level Security (RLS)
ALTER TABLE prenotazioni ENABLE ROW LEVEL SECURITY;

-- Chiunque può INSERIRE (form pubblico del cliente)
CREATE POLICY "insert_pubblico"
  ON prenotazioni FOR INSERT
  WITH CHECK (true);

-- Solo utenti autenticati (ristorante) possono LEGGERE e AGGIORNARE
CREATE POLICY "select_auth"
  ON prenotazioni FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "update_auth"
  ON prenotazioni FOR UPDATE
  USING (auth.role() = 'authenticated');

-- 4. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE prenotazioni;

-- ── FATTO! ──────────────────────────────────────────────────────
-- Ora crea un utente admin:
--   Supabase → Authentication → Users → Invite user
--   Usa l'email e password che userai per accedere al pannello admin.
