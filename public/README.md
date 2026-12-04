# covo_creativo

Il portfolio di Amir: la sua camera in versione interattiva. Sito statico in `public/` + tre funzioni serverless in `api/` che leggono libri, album e disegni dal database (TiDB) gestito con l'app WinForms `covo_creativo`. Pubblicato su Vercel.

## Struttura

```
public/                 il sito (quello che vede il visitatore)
  index.html
  sw.js                 cache del browser (deve restare qui, nella radice)
  css/style.css
  js/images.js          percorsi di foto e icone
  js/main.js            logica del sito
  assets/photos/        foto in avif/webp (ogni foto ha la versione "-s" per i telefoni)
  assets/icons/         icone
  assets/images/        anteprima per i social (preview.jpg, 1200x630)
  img_libri/            copertine dei libri
  img_album/            copertine degli album
  img_disegni/          i disegni
  img_fumetti/          pagine dei fumetti dell'iPad (se non usi un fumetto online)
api/                    /api/libri, /api/album, /api/disegni (dati), /api/feedback (manda la mail), /api/anteprima (30 secondi di un album)
lib/db.js               connessione al database e formato dei dati
tools/                  ottimizza-immagini.py
vercel.json             cache lunga per foto/icone/copertine
```

## Provarlo in locale

```
npm install
cp .env.example .env     # poi compila con i dati del database
npx vercel dev
```

Su Vercel gli stessi nomi vanno in **Settings → Environment Variables**. Il file `.env` non viene mai caricato su GitHub.

## Database

Tabelle `libri`, `album`, `disegni` con le colonne `titolo`, `data`, `descrizione`, `voto` (da 0 a 10: il sito lo mostra in stelle, mezze comprese) e `cover`. `libri` e `album` hanno anche `autore`. La colonna `generi` è facoltativa ("Libri, Posseduti fisici") e alimenta i filtri.

## Copertine

1. Metti il file in `public/img_libri`, `public/img_album` o `public/img_disegni`.
2. Nella colonna `cover` scrivi **solo il nome del file** (per esempio `dune.jpg`).
3. Formati jpg, png o webp, lato lungo consigliato 1200 px. Se il file manca, il sito mostra la stella.

Per tante copertine, prima di caricarle: `pip install pillow` e `python tools/ottimizza-immagini.py` (aggiungi `--max 1200` per rimpicciolire anche gli originali: tieni una copia). Crea le miniature in `thumbs/`: poi metti `USE_THUMBS = true` in `public/js/main.js`.

## Cambiare una foto o un'icona

Sostituisci il file con lo stesso nome. Foto: proporzioni 16:9; iPad e quaderno devono essere orizzontali; crea anche la versione `-s` (800 px, la camera 1280 px). Se cambi la foto del pc o dell'iPad va ricalcolata la posizione dello schermo verde (`monitorMatrix` e `ipadMatrix` in `public/js/main.js`).

Dopo aver cambiato foto o icone, cambia il numero di versione in `public/sw.js` (`CACHE = "amir-v3"` → `v4`): così tutti i visitatori ricevono subito i file nuovi.

## Siti Canva nello schermo del pc

I link `canva.link/…` non possono stare in un iframe: serve il link di incorporamento di Canva (**Condividi → Altro → Incorpora**, finisce con `/view?embed`) da mettere in `EMBED_LINKS` in `public/js/main.js`. Controlla che la condivisione sia su "può visualizzare".

## Feedback via email

Il quaderno ("lascia un segno") ha un campo email (obbligatorio) e il messaggio. Premendo Invio (con il mouse; Maiusc+Invio va a capo) o la freccia, `api/feedback.js` manda una mail a `amirxghz@gmail.com` con l'eventuale disegno allegato. "Rispondi" scrive direttamente a chi ha lasciato l'email.

Per farlo funzionare serve una **password per le app** di Google (la password normale non funziona):

1. Account Google → **Sicurezza** → attiva la **verifica in due passaggi**.
2. Sempre in Sicurezza → **Password per le app** → creane una (nome a piacere, es. "sito") e copia le 16 lettere.
3. Su Vercel → **Settings → Environment Variables** aggiungi `GMAIL_USER` (l'indirizzo Gmail) e `GMAIL_APP_PASSWORD` (le 16 lettere). Facoltativa `FEEDBACK_TO` per cambiare destinatario.
4. Rifai il deploy (Deployments → Redeploy).

Protezioni già attive: campo trappola per i bot, al massimo 3 messaggi ogni 10 minuti per ogni connessione, limiti di lunghezza.

## Anteprima degli album

Nella sezione giradischi, per ogni album `api/anteprima.js` cerca su Apple Music (senza chiavi) 30 secondi della prima canzone, usando titolo e artista del database. Se compare l'album sbagliato o nessuno, scrivi titolo e artista come su Apple Music.

## Fumetti dell'iPad

L'elenco è in `COMICS` (`public/js/main.js`). "Not Found" apre il fumetto online di Heyzine dentro lo schermo (`embed`). Per un fumetto con le pagine come immagini metti i file numerati in `public/img_fumetti/<nome>/01.webp, 02.webp…` e scrivi quante sono in `pages`.

## Dispositivi lenti

Se il browser misura meno di 40 fotogrammi al secondo (o è attivo "riduci animazioni" / "risparmio dati") il sito passa in modalità leggera: le stelle smettono di ruotare e la camera non si sfoca durante lo zoom.
