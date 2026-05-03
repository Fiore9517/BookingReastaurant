import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const { booking } = await req.json();

  const dataIT = new Date(booking.data).toLocaleDateString("it-IT", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  const BREVO_API_KEY = Deno.env.get("BREVO_API_KEY");
  const RISTORANTE_EMAIL = Deno.env.get("RISTORANTE_EMAIL");

  await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept": "application/json",
      "api-key": BREVO_API_KEY!,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "Sistema Prenotazioni", email: "noreply@tuoristorante.it" },
      to: [{ email: RISTORANTE_EMAIL! }],
      subject: `🔔 Nuova prenotazione — ${booking.nome} | ${dataIT} alle ${booking.ora}`,
      htmlContent: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px;background:#fff3cd;border-radius:12px;border:2px solid #ffc107">
          <h2>🍽️ Nuova prenotazione ricevuta!</h2>
          <table style="width:100%;border-collapse:collapse;margin:24px 0">
            <tr><td style="color:#666;width:40%;padding:8px 0">👤 Nome</td><td><strong>${booking.nome}</strong></td></tr>
            <tr><td style="color:#666;padding:8px 0">📅 Data</td><td><strong>${dataIT}</strong></td></tr>
            <tr><td style="color:#666;padding:8px 0">🕐 Ora</td><td><strong>${booking.ora}</strong></td></tr>
            <tr><td style="color:#666;padding:8px 0">👥 Coperti</td><td><strong>${booking.persone} persone</strong></td></tr>
            <tr><td style="color:#666;padding:8px 0">📞 Telefono</td><td><strong>${booking.telefono}</strong></td></tr>
            <tr><td style="color:#666;padding:8px 0">📧 Email</td><td><strong>${booking.email}</strong></td></tr>
            ${booking.note ? `<tr><td style="color:#666;padding:8px 0">📝 Note</td><td>${booking.note}</td></tr>` : ""}
          </table>
          <a href="https://bookingreastaurant.netlify.app/admin.html"
             style="display:inline-block;background:#28a745;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:bold">
            → Vai al pannello admin
          </a>
        </div>`,
    }),
  });

  return new Response(JSON.stringify({ success: true }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});