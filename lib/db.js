import mysql from "mysql2/promise";

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 4000),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  dateStrings: true,
  connectionLimit: 3
});

// 2022-04-21 -> 21/04/2022
function dataIt(d) {
  const p = String(d || "").slice(0, 10).split("-");
  let esito = "";
  if (p.length === 3) {
    esito = p[2] + "/" + p[1] + "/" + p[0];
  }
  return esito;
}

// voto 0-10 nel DB -> stelle 0-5 (mezze stelle comprese) nel sito
function stelle(voto) {
  return Math.min(5, Math.max(0, Number(voto) / 2));
}

// "Libri, Posseduti fisici" -> ["Libri", "Posseduti fisici"] (la colonna "generi" e' facoltativa)
function generi(riga) {
  let esito = [];
  if (riga.generi) {
    esito = String(riga.generi).split(",").map(x => x.trim()).filter(Boolean);
  }
  return esito;
}

// Legge una tabella e risponde con il JSON che il sito si aspetta.
// "tabella" e' sempre scritta da noi nel codice, mai presa dalla richiesta.
export async function rispondi(res, tabella, conAutore) {
  try {
    const [righe] = await pool.query("SELECT * FROM `" + tabella + "` ORDER BY `data` DESC, `ID` DESC");
    const lista = righe.map(x => ({
      t: x.titolo,
      m: [conAutore ? x.autore : dataIt(x.data), conAutore ? dataIt(x.data) : ""],
      g: generi(x),
      d: x.descrizione,
      r: stelle(x.voto),
      c: x.cover
    }));
    res.setHeader("Cache-Control", "s-maxage=10, stale-while-revalidate=60");
    res.status(200).json(lista);
  } catch (err) {
    console.error(err);
    res.status(500).json({ errore: "Database non raggiungibile" });
  }
}
