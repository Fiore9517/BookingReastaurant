// Supabase Edge Function: notifica-prenotazione
// Invia email (Resend) + SMS (Twilio) al cliente e al ristorante
// Deploy: supabase functions deploy notifica-prenotazione

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY   = Deno.env.get("RESEND_API_KEY")!;
const TWILIO_SID       = Deno.env.get("TWILIO_ACCOUNT_SID")!;
const TWILIO_TOKEN     = Deno.env.get("TWILIO_AUTH_TOKEN")!;
const TWILIO_FROM      = Deno.env.get("TWILIO_PHONE_FROM")!;   // es. +12015551234
const RISTORANTE_EMAIL = Deno.env.get("RISTORANTE_EMAIL")!;
const RISTORANTE_PHONE = Deno.env.get("RISTORANTE_PHONE")!;   // es. +393331234567

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  const { booking, ristorante } = await req.json();
  const {
    nome, email, telefono, data, ora,
    persone, bambini, intolleranze, note
  } = booking;

  const dataFmt = data.split("-").reverse().join("/");
  const intolStr = intolleranze?.length ? intolleranze.join(", ") : "nessuna";
  const bambiniStr = bambini > 0 ? ` + ${bambini} bambini` : "";

  // ── 1. Email al CLIENTE ──────────────────────────────────────────
  await sendEmail({
    to: email,
    subject: `Richiesta prenotazione ricevuta — ${ristorante}`,
    html: emailClienteHTML({ nome, ristorante, dataFmt, ora, persone, bambiniStr, intolStr, note }),
  });

  // ── 2. Email al RISTORANTE ───────────────────────────────────────
  await sendEmail({
    to: RISTORANTE_EMAIL,
    subject: `[Nuova prenotazione] ${nome} — ${dataFmt} alle ${ora}`,
    html: emailRistoranteHTML({ nome, email, telefono, ristorante, dataFmt, ora, persone, bambiniStr, intolStr, note }),
  });

  // ── 3. SMS al CLIENTE ────────────────────────────────────────────
  await sendSMS(
    telefono,
    `${ristorante}: abbiamo ricevuto la tua prenotazione per ${persone}${bambiniStr} il ${dataFmt} alle ${ora}. Ti confermeremo a breve!`
  );

  // ── 4. SMS al RISTORANTE ─────────────────────────────────────────
  await sendSMS(
    RISTORANTE_PHONE,
    `📋 Nuova prenotazione! ${nome} (${telefono}) per ${persone}${bambiniStr} il ${dataFmt} alle ${ora}. Intolleranze: ${intolStr}.`
  );

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});

// ── Email via Resend ─────────────────────────────────────────────────
async function sendEmail({ to, subject, html }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: `${Deno.env.get("RISTORANTE_NOME") || "Ristorante"} <prenotazioni@tuodominio.com>`,
      to: [to],
      subject,
      html,
    }),
  });
  if (!res.ok) console.error("Resend error:", await res.text());
}

// ── SMS via Twilio ───────────────────────────────────────────────────
async function sendSMS(to, body) {
  const normalizedTo = to.startsWith("+") ? to : `+39${to.replace(/\s/g,"")}`;
  const params = new URLSearchParams({ To: normalizedTo, From: TWILIO_FROM, Body: body });
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`,
    {
      method: "POST",
      headers: {
        "Authorization": "Basic " + btoa(`${TWILIO_SID}:${TWILIO_TOKEN}`),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    }
  );
  if (!res.ok) console.error("Twilio error:", await res.text());
}

// ── HTML Templates ───────────────────────────────────────────────────
function emailClienteHTML({ nome, ristorante, dataFmt, ora, persone, bambiniStr, intolStr, note }) {
  return `
  <div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#2C1F14">
    <div style="background:#2C1A0E;padding:28px 32px;border-radius:12px 12px 0 0">
      <h1 style="color:#FAF8F4;font-size:22px;margin:0">${ristorante}</h1>
    </div>
    <div style="background:#FAF8F4;padding:28px 32px;border-radius:0 0 12px 12px;border:1px solid #E4D9CE;border-top:none">
      <p style="font-size:16px">Ciao <strong>${nome}</strong>,</p>
      <p style="color:#4A3728;line-height:1.7">
        Abbiamo ricevuto la tua richiesta di prenotazione. Ti contatteremo presto per confermarla.
      </p>
      <div style="background:#fff;border:1px solid #E4D9CE;border-radius:10px;padding:16px 20px;margin:20px 0">
        <table style="width:100%;font-size:14px;border-collapse:collapse">
          <tr><td style="color:#7A6355;padding:5px 0">📅 Data</td><td style="font-weight:500">${dataFmt} alle ${ora}</td></tr>
          <tr><td style="color:#7A6355;padding:5px 0">👥 Coperti</td><td style="font-weight:500">${persone}${bambiniStr}</td></tr>
          <tr><td style="color:#7A6355;padding:5px 0">⚠️ Intolleranze</td><td style="font-weight:500">${intolStr}</td></tr>
          ${note ? `<tr><td style="color:#7A6355;padding:5px 0">📝 Note</td><td style="font-weight:500">${note}</td></tr>` : ""}
        </table>
      </div>
      <p style="font-size:13px;color:#9A7E6E">
        Hai domande? Risponi a questa email o chiamaci direttamente.
      </p>
    </div>
  </div>`;
}

function emailRistoranteHTML({ nome, email, telefono, ristorante, dataFmt, ora, persone, bambiniStr, intolStr, note }) {
  return `
  <div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#2C1F14">
    <div style="background:#C0522A;padding:20px 28px;border-radius:12px 12px 0 0">
      <h2 style="color:#fff;margin:0;font-size:18px">📋 Nuova prenotazione</h2>
    </div>
    <div style="background:#FAF8F4;padding:24px 28px;border:1px solid #E4D9CE;border-top:none;border-radius:0 0 12px 12px">
      <table style="width:100%;font-size:14px;border-collapse:collapse">
        <tr><td style="color:#7A6355;padding:6px 0;width:130px">👤 Cliente</td><td style="font-weight:500">${nome}</td></tr>
        <tr><td style="color:#7A6355;padding:6px 0">📧 Email</td><td>${email}</td></tr>
        <tr><td style="color:#7A6355;padding:6px 0">📞 Telefono</td><td>${telefono}</td></tr>
        <tr><td style="color:#7A6355;padding:6px 0">📅 Data</td><td style="font-weight:500">${dataFmt} alle ${ora}</td></tr>
        <tr><td style="color:#7A6355;padding:6px 0">👥 Coperti</td><td style="font-weight:500">${persone}${bambiniStr}</td></tr>
        <tr><td style="color:#7A6355;padding:6px 0;color:#C0522A">⚠️ Intolleranze</td><td style="font-weight:500;color:#7A2A0C">${intolStr}</td></tr>
        ${note ? `<tr><td style="color:#7A6355;padding:6px 0">📝 Note</td><td>${note}</td></tr>` : ""}
      </table>
    </div>
  </div>`;
}
