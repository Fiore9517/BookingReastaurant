// Supabase Edge Function: notifica-status
// Invia email + SMS quando il ristorante CONFERMA o RIFIUTA una prenotazione
// Deploy: supabase functions deploy notifica-status

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")!;
const TWILIO_SID     = Deno.env.get("TWILIO_ACCOUNT_SID")!;
const TWILIO_TOKEN   = Deno.env.get("TWILIO_AUTH_TOKEN")!;
const TWILIO_FROM    = Deno.env.get("TWILIO_PHONE_FROM")!;

serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  const { booking, ristorante } = await req.json();
  const { nome, email, telefono, data, ora, persone, bambini, status } = booking;

  const dataFmt = data.split("-").reverse().join("/");
  const bambiniStr = bambini > 0 ? ` + ${bambini} bambini` : "";
  const isConf = status === "confermata";

  // ── Email al cliente ──
  const subj = isConf
    ? `✅ Prenotazione confermata — ${ristorante}`
    : `❌ Prenotazione non disponibile — ${ristorante}`;

  const html = isConf
    ? emailConfermataHTML({ nome, ristorante, dataFmt, ora, persone, bambiniStr })
    : emailRifiutataHTML({ nome, ristorante, dataFmt, ora });

  await sendEmail({ to: email, subject: subj, html });

  // ── SMS al cliente ──
  const smsText = isConf
    ? `✅ ${ristorante}: la tua prenotazione per ${persone}${bambiniStr} il ${dataFmt} alle ${ora} è CONFERMATA! A presto!`
    : `❌ ${ristorante}: purtroppo non siamo riusciti a confermare la tua prenotazione del ${dataFmt} alle ${ora}. Contattaci per una nuova data.`;

  await sendSMS(telefono, smsText);

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});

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

function emailConfermataHTML({ nome, ristorante, dataFmt, ora, persone, bambiniStr }) {
  return `
  <div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#2C1F14">
    <div style="background:#2C6E49;padding:24px 32px;border-radius:12px 12px 0 0">
      <h1 style="color:#fff;margin:0;font-size:20px">✅ Prenotazione confermata!</h1>
    </div>
    <div style="background:#FAF8F4;padding:28px 32px;border:1px solid #E4D9CE;border-top:none;border-radius:0 0 12px 12px">
      <p style="font-size:16px">Ciao <strong>${nome}</strong>,</p>
      <p style="color:#4A3728;line-height:1.7">
        La tua prenotazione è stata <strong>confermata</strong>. Ti aspettiamo!
      </p>
      <div style="background:#EAF5EE;border:1px solid #2C6E49;border-radius:10px;padding:16px 20px;margin:20px 0">
        <table style="width:100%;font-size:14px;border-collapse:collapse">
          <tr><td style="color:#3B6D11;padding:5px 0">📅 Data e ora</td><td style="font-weight:500">${dataFmt} alle ${ora}</td></tr>
          <tr><td style="color:#3B6D11;padding:5px 0">👥 Coperti</td><td style="font-weight:500">${persone}${bambiniStr}</td></tr>
          <tr><td style="color:#3B6D11;padding:5px 0">📍 Ristorante</td><td style="font-weight:500">${ristorante}</td></tr>
        </table>
      </div>
      <p style="font-size:13px;color:#9A7E6E">
        In caso di imprevisti, ti preghiamo di avvisarci il prima possibile.
      </p>
    </div>
  </div>`;
}

function emailRifiutataHTML({ nome, ristorante, dataFmt, ora }) {
  return `
  <div style="font-family:Georgia,serif;max-width:520px;margin:auto;color:#2C1F14">
    <div style="background:#7A2A0C;padding:24px 32px;border-radius:12px 12px 0 0">
      <h1 style="color:#fff;margin:0;font-size:20px">❌ Prenotazione non disponibile</h1>
    </div>
    <div style="background:#FAF8F4;padding:28px 32px;border:1px solid #E4D9CE;border-top:none;border-radius:0 0 12px 12px">
      <p style="font-size:16px">Ciao <strong>${nome}</strong>,</p>
      <p style="color:#4A3728;line-height:1.7">
        Purtroppo non siamo riusciti a garantirti un tavolo per il <strong>${dataFmt} alle ${ora}</strong>.
        Ci scusiamo per il disagio.
      </p>
      <p style="color:#4A3728;line-height:1.7">
        Ti invitiamo a contattarci direttamente per trovare una data alternativa. Speriamo di vederti presto da <strong>${ristorante}</strong>!
      </p>
    </div>
  </div>`;
}
