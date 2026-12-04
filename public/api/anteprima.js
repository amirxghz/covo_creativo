// Cerca su Apple Music (iTunes Search API, senza chiave) un'anteprima di 30 secondi di un album.
// Uso:  /api/anteprima?artista=Frank%20Ocean&album=Blonde
// Risposta: { preview, track, artist, album }  oppure 404 se non trova nulla.

const NEGOZI = ["IT", "US"]; // prima il catalogo italiano, poi quello americano

function normalizza(testo) {
  return String(testo || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// punteggio di somiglianza tra il nome cercato e quello trovato
function punteggio(cercato, trovato) {
  const a = normalizza(cercato);
  const b = normalizza(trovato);
  let punti = 0;
  if (a && b) {
    if (a === b) punti = 3;
    else if (b.includes(a) || a.includes(b)) punti = 2;
  }
  return punti;
}

async function cerca(url) {
  const risposta = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!risposta.ok) return [];
  const json = await risposta.json();
  return Array.isArray(json.results) ? json.results : [];
}

export default async function handler(req, res) {
  const artista = String(req.query.artista || "").trim().slice(0, 100);
  const album = String(req.query.album || "").trim().slice(0, 150);
  if (!album) {
    res.status(400).json({ errore: "Manca il titolo dell'album" });
    return;
  }

  try {
    let trovato = null;
    for (const negozio of NEGOZI) {
      const termine = encodeURIComponent((artista + " " + album).trim());
      const album_ = await cerca(
        `https://itunes.apple.com/search?term=${termine}&media=music&entity=album&country=${negozio}&limit=10`,
      );
      // sceglie l'album più somigliante (se è indicato l'artista deve somigliare anche quello)
      let migliore = null;
      let migliorePunti = 0;
      for (const r of album_) {
        const punti = punteggio(album, r.collectionName) * 2 + (artista ? punteggio(artista, r.artistName) : 1);
        if (punteggio(album, r.collectionName) > 0 && (!artista || punteggio(artista, r.artistName) > 0) && punti > migliorePunti) {
          migliore = r;
          migliorePunti = punti;
        }
      }
      if (!migliore) continue;
      const tracce = (
        await cerca(`https://itunes.apple.com/lookup?id=${migliore.collectionId}&entity=song&country=${negozio}`)
      ).filter((r) => r.wrapperType === "track" && r.previewUrl);
      if (tracce.length) {
        trovato = {
          preview: tracce[0].previewUrl,
          track: tracce[0].trackName,
          artist: migliore.artistName,
          album: migliore.collectionName,
        };
        break;
      }
    }

    if (!trovato) {
      res.setHeader("Cache-Control", "s-maxage=3600");
      res.status(404).json({ errore: "Nessuna anteprima trovata" });
      return;
    }
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=604800");
    res.status(200).json(trovato);
  } catch (err) {
    console.error(err);
    res.status(502).json({ errore: "Apple Music non raggiungibile" });
  }
}
