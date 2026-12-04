import nodemailer from "nodemailer";

// Riceve il feedback dal quaderno del sito e lo manda per email ad Amir.
// Variabili d'ambiente (Vercel > Settings > Environment Variables):
//   GMAIL_USER          l'indirizzo Gmail che spedisce (es. amirxghz@gmail.com)
//   GMAIL_APP_PASSWORD  la "password per le app" di Google (non la password normale)
//   FEEDBACK_TO         (facoltativo) dove arriva la mail, di base amirxghz@gmail.com
//   FEEDBACK_DRY_RUN    (solo per prove) = 1 per non spedire nulla

const MAX_MESSAGE = 2000;
const MAX_EMAIL = 200;
const MAX_DRAWING = 1500000; // circa 1,5 MB di PNG in base64
const RATE_LIMIT = 3; // al massimo 3 messaggi ...
const RATE_WINDOW_MS = 10 * 60 * 1000; // ... ogni 10 minuti per ogni indirizzo IP
const recenti = new Map();

function troppoFrequente(ip) {
  const ora = Date.now();
  const lista = (recenti.get(ip) || []).filter((t) => ora - t < RATE_WINDOW_MS);
  lista.push(ora);
  recenti.set(ip, lista);
  return lista.length > RATE_LIMIT;
}

// toglie gli "a capo" da ciò che finisce nell'oggetto della mail (evita l'iniezione di intestazioni)
function inRiga(testo) {
  return String(testo).replace(/[\r\n]+/g, " ").trim();
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ errore: "Metodo non consentito" });
    return;
  }

  let corpo = req.body;
  if (typeof corpo === "string") {
    try {
      corpo = JSON.parse(corpo);
    } catch (err) {
      corpo = null;
    }
  }
  if (!corpo || typeof corpo !== "object") {
    res.status(400).json({ errore: "Richiesta non valida" });
    return;
  }

  // campo trappola: le persone non lo vedono, i bot lo riempiono. Si finge che sia andato tutto bene.
  if (corpo.website) {
    res.status(200).json({ ok: true });
    return;
  }

  const messaggio = String(corpo.message || "").trim().slice(0, MAX_MESSAGE);
  const email = String(corpo.email || "").trim().slice(0, MAX_EMAIL);
  const disegno = String(corpo.drawing || "");

  if (!messaggio) {
    res.status(400).json({ errore: "Scrivi un messaggio" });
    return;
  }
  if (!email) {
    res.status(400).json({ errore: "Inserisci la tua email" });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ errore: "Email non valida" });
    return;
  }

  const ip = String(req.headers["x-forwarded-for"] || "sconosciuto").split(",")[0].trim();
  if (troppoFrequente(ip)) {
    res.status(429).json({ errore: "Troppi messaggi, riprova più tardi" });
    return;
  }

  const allegati = [];
  if (disegno) {
    const trovato = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(disegno);
    if (!trovato || disegno.length > MAX_DRAWING) {
      res.status(400).json({ errore: "Disegno non valido o troppo grande" });
      return;
    }
    allegati.push({ filename: "disegno.png", content: trovato[1], encoding: "base64", contentType: "image/png" });
  }

  const utente = process.env.GMAIL_USER;
  const password = process.env.GMAIL_APP_PASSWORD;
  const destinatario = process.env.FEEDBACK_TO || "amirxghz@gmail.com";
  const prova = process.env.FEEDBACK_DRY_RUN === "1";
  if (!prova && (!utente || !password)) {
    console.error("GMAIL_USER o GMAIL_APP_PASSWORD mancanti");
    res.status(500).json({ errore: "Invio email non configurato" });
    return;
  }

  const trasporto = prova
    ? nodemailer.createTransport({ jsonTransport: true })
    : nodemailer.createTransport({ service: "gmail", auth: { user: utente, pass: password } });

  try {
    const esito = await trasporto.sendMail({
      from: `"Sito di Amir" <${utente || "sito@esempio.it"}>`,
      to: destinatario,
      replyTo: email, // "Rispondi" scrive direttamente a chi ha lasciato il feedback
      subject: inRiga("Feedback dal sito da " + email),
      text: `${messaggio}\n\n—\nEmail: ${email}\nDisegno: ${allegati.length ? "allegato" : "nessuno"}`,
      attachments: allegati,
    });
    res.status(200).json(prova ? { ok: true, prova: JSON.parse(esito.message) } : { ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: "Invio non riuscito" });
  }
}
