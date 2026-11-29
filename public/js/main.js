/* ==========================================================================
   Portfolio di Amir — logica del sito
   Richiede js/images.js (percorsi di foto e icone, elenco delle foto per sezione).

   Struttura:
     1. Costanti e riferimenti al DOM
     2. Camera: la foto della stanza con zoom, trascinamento e parallasse
     3. Pin, navigazione tra le sezioni, apertura/chiusura della scena
     4. Cursore personalizzato e stelle "magnetiche"
     5. Scene a lista: libreria, giradischi, disegni
     6. Scene a schermo verde: pc e iPad
     7. Scena quaderno: feedback e disegno libero
     8. Tabella delle scene
   ========================================================================== */

/* ---------- 1. Costanti e riferimenti al DOM ---------- */

// Dimensioni della foto e matrici CSS che adattano gli schermi (pc/iPad) alla prospettiva.
const LAYOUT = {
  photoSize: [1920, 1080],
  monitorMatrix:
    "matrix3d(0.836153,0.007995,0.000000,0.000025,-0.024436,0.808137,0.000000,-0.000041,0.000000,0.000000,1.000000,0.000000,198.874000,25.445000,0.000000,1.000000)",
  ipadMatrix:
    "matrix3d(0.667509,0.007321,0.000000,0.000014,-0.015861,0.648430,0.000000,-0.000019,0.000000,0.000000,1.000000,0.000000,149.046000,167.979000,0.000000,1.000000)",
  // Punto "attivo" del cursore personalizzato
  cursorHotspotX: 8,
  cursorHotspotY: 0,
};

const qs = (selector) => document.querySelector(selector);

// Layout "mobile" = schermo stretto o quasi verticale
const mobileQuery = matchMedia("(max-aspect-ratio: 21/20), (max-width: 599px)");
const isMobile = () => mobileQuery.matches;
const hasFinePointer = matchMedia("(hover:hover) and (pointer:fine)").matches;

const edgeLeft = qs("#eL");
const edgeRight = qs("#eR");
const world = qs("#world"); // contenitore della foto + pin (è lui che si sposta/zooma)
const stage = qs("#stage");
const scene = qs("#scene"); // overlay a schermo intero con la sezione aperta
const sceneContent = qs("#sc");
const nav = qs("#nav");

const PHOTO_RATIO = LAYOUT.photoSize[0] / LAYOUT.photoSize[1];
const DEFAULT_ZOOM = 1.08;

/* ---------- Precaricamento delle immagini ----------
   - subito: parte la foto della camera (vedi index.html)
   - a camera pronta: icone e foto di tutte le sezioni, una alla volta, a tempo perso
   - passando col mouse (o toccando) un pin o un pulsante: si scarica subito quella sezione
   - cliccando: la sezione si apre solo quando le sue foto sono pronte (max 0,9 secondi: poi si apre con la versione sfocata) */
// Quanto aspettare, al massimo, che arrivino le foto prima di aprire la sezione
const SCENE_WAIT_MS = 900;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withTimeout = (promise, ms) => Promise.race([promise, sleep(ms)]);
const imageCache = new Map();
function loadImage(src) {
  if (!imageCache.has(src)) {
    imageCache.set(
      src,
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = "async";
        img.onload = () =>
          (img.decode ? img.decode() : Promise.resolve())
            .catch(() => {})
            .then(() => resolve(src));
        img.onerror = () => resolve(src); // un file mancante non blocca il sito
        img.src = src;
      }),
    );
  }
  return imageCache.get(src);
}
const preloadKeys = (keys) => Promise.all(keys.map((k) => loadImage(IMG[k])));
const preloadScene = (id) => preloadKeys(SCENE_IMAGES[id] || []);
const ICON_KEYS = Object.keys(IMG).filter((k) => !PHOTO_KEYS.includes(k));
const whenIdle = (fn) =>
  window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 300);

async function warmUp() {
  const conn = navigator.connection;
  if (conn && (conn.saveData || /2g/.test(conn.effectiveType || ""))) return; // risparmio dati
  await preloadKeys(ICON_KEYS);
  for (const id of NAV_ORDER) {
    await new Promise((resolve) => whenIdle(resolve));
    await preloadScene(id);
  }
}

// La foto della camera è già nell'HTML (parte subito): qui la facciamo comparire appena è pronta
const photo = qs("#photo");
if (!photo.getAttribute("src")) photo.src = IMG.covo;
const photoReady = new Promise((resolve) => {
  const show = () => {
    photo.classList.add("ok");
    resolve();
  };
  if (photo.complete && photo.naturalWidth) show();
  else {
    photo.addEventListener("load", show);
    photo.addEventListener("error", show); // se manca, resta il segnaposto sfocato
  }
});
// A camera pronta parte il precaricamento delle altre immagini (vedi "Precaricamento")
photoReady.then(() => setTimeout(warmUp, 300));
qs("#mes").src = IMG.star;

// Stella usata come copertina di riserva (usata anche da un onerror inline: deve restare globale)
const starImg = () => `<img src="${IMG.star}" alt="">`;

/* Pin cliccabili sulla foto.
   x, y  = posizione sulla foto (0–1)
   zoom  = ingrandimento quando la camera si avvicina
   title = titolo della scena (HTML: <i> = corsivo rosa) */
const PINS = [
  {
    id: "libreria",
    label: "libreria",
    icon: "book-alt",
    x: 0.2596,
    y: 0.221,
    zoom: 2.4,
    title: "la mia <i>libreria</i>",
  },
  {
    id: "segno",
    label: "lascia un segno",
    icon: "comment-dots",
    x: 0.437,
    y: 0.452,
    zoom: 2.6,
    title: "lascia un <i>segno</i>",
  },
  {
    id: "giradischi",
    label: "giradischi",
    icon: "turntable",
    x: 0.5185,
    y: 0.485,
    zoom: 2.8,
    title: "il <i>giradischi</i>",
  },
  {
    id: "ipad",
    label: "ipad",
    icon: "tablet-android_1_",
    x: 0.5886,
    y: 0.5555,
    zoom: 2.8,
    title: "il mio <i>ipad</i>",
  },
  {
    id: "pc",
    label: "pc",
    icon: "laptop",
    x: 0.741,
    y: 0.415,
    zoom: 2.4,
    title: "il mio <i>pc</i>",
  },
  {
    id: "disegni",
    label: "disegni",
    icon: "pencil-paintbrush",
    x: 0.8592,
    y: 0.863,
    zoom: 2.4,
    title: "i miei <i>disegni</i>",
  },
];

// Ordine delle sezioni nella barra di navigazione (e con la rotella del mouse)
const NAV_ORDER = ["libreria", "giradischi", "disegni", "pc", "ipad", "segno"];

/* ---------- 2. Camera ---------- */

// Stato della camera. camX/camY = centro della vista sulla foto (0–1).
let viewW, viewH; // dimensioni della finestra
let worldW, worldH; // dimensioni della foto a zoom 1
let camX = 0.5,
  camY = 0.5;
let parallaxX = 0,
  parallaxY = 0; // piccolo spostamento extra (mouse / giroscopio)
let zoom = DEFAULT_ZOOM;
let dragMoved = false; // true se il puntatore si è mosso abbastanza da essere un trascinamento
let refitScene = null; // funzione che ridimensiona la scena aperta quando cambia la finestra

// La foto riempie sempre lo schermo (come background-size: cover)
function layout() {
  document.body.classList.toggle("mob", isMobile());
  viewW = innerWidth;
  viewH = innerHeight;
  worldW = Math.max(viewW, viewH * PHOTO_RATIO);
  worldH = worldW / PHOTO_RATIO;
  world.style.width = worldW + "px";
  world.style.height = worldH + "px";
  applyCamera();
  refitScene && refitScene();
}

// Posiziona la foto in base a camX/camY/zoom, senza mai mostrare i bordi
function applyCamera() {
  const halfViewX = viewW / (2 * worldW * zoom);
  const halfViewY = viewH / (2 * worldH * zoom);
  const x = Math.min(1 - halfViewX, Math.max(halfViewX, camX + parallaxX));
  const y = Math.min(1 - halfViewY, Math.max(halfViewY, camY + parallaxY));
  world.style.transform = `translate(${viewW / 2 - x * worldW * zoom}px,${viewH / 2 - y * worldH * zoom}px) scale(${zoom})`;
  // Le frecce ai bordi (mobile) compaiono solo se c'è altra foto da scoprire
  edgeLeft.classList.toggle("on", x > halfViewX + 0.004);
  edgeRight.classList.toggle("on", x < 1 - halfViewX - 0.004);
}

// Sposta la camera a sinistra (-1) o a destra (+1) con le frecce ai bordi
function panCamera(direction) {
  const halfViewX = viewW / (2 * worldW * zoom);
  camX = Math.min(
    1 - halfViewX,
    Math.max(
      halfViewX,
      camX + parallaxX + (direction * (viewW * 0.55)) / (worldW * zoom),
    ),
  );
  parallaxX = 0;
  applyCamera();
}

// Trascinamento col dito/mouse + parallasse col mouse
let isDragging = false,
  lastPointerX = 0,
  lastPointerY = 0;
stage.addEventListener("pointerdown", (e) => {
  isDragging = true;
  dragMoved = false;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
});
addEventListener("pointermove", (e) => {
  if (isDragging) {
    const dx = e.clientX - lastPointerX,
      dy = e.clientY - lastPointerY;
    if (!dragMoved && Math.hypot(dx, dy) < 6) return; // ignora i micro-movimenti: è un click
    dragMoved = true;
    world.classList.add("drag");
    camX -= dx / (worldW * zoom);
    camY -= dy / (worldH * zoom);
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    applyCamera();
  } else if (!document.body.classList.contains("z")) {
    parallaxX = (e.clientX / viewW - 0.5) * 0.08;
    parallaxY = (e.clientY / viewH - 0.5) * 0.08;
    applyCamera();
  }
});
addEventListener("pointerup", () => {
  isDragging = false;
  world.classList.remove("drag");
  setTimeout(() => (dragMoved = false), 0);
});

edgeLeft.querySelector(".eb").onclick = () => panCamera(-1);
edgeRight.querySelector(".eb").onclick = () => panCamera(1);

addEventListener("resize", layout);
// Parallasse col giroscopio sui telefoni
addEventListener("deviceorientation", (e) => {
  if (e.gamma == null || isDragging || document.body.classList.contains("z"))
    return;
  parallaxX = Math.max(-1, Math.min(1, e.gamma / 30)) * 0.04;
  parallaxY = Math.max(-1, Math.min(1, ((e.beta || 50) - 50) / 30)) * 0.03;
  applyCamera();
});
layout();

/* ---------- 3. Pin, navigazione, apertura/chiusura delle scene ---------- */

let currentPin = null; // pin della scena aperta (null = si vede la camera)
let wheelLocked = false; // evita di cambiare scena più volte con una sola rotellata

// Crea un pin (stella che ruota + etichetta al passaggio del mouse) per ogni sezione
PINS.forEach((pin, i) => {
  const button = document.createElement("button");
  button.className = "pin";
  button.type = "button";
  button.setAttribute("aria-label", pin.label);
  button.innerHTML = `<img class="sb" src="${IMG.star}" alt="" style="animation-delay:${-i * 2}s"><span class="pl"><img src="${IMG["ic_" + pin.icon]}" alt=""><span>${pin.label}</span></span>`;
  button.style.left = pin.x * 100 + "%";
  button.style.top = pin.y * 100 + "%";
  button.onclick = () => {
    if (!dragMoved) openScene(pin);
  };
  ["pointerenter", "focus", "touchstart"].forEach((ev) =>
    button.addEventListener(ev, () => preloadScene(pin.id), { passive: true }),
  );
  world.appendChild(button);
});

// Barra di navigazione in alto: pulsante "indietro" + un pulsante per sezione
const navButtonHtml = (id) => {
  const pin = PINS.find((p) => p.id === id);
  return `<button class="np" type="button" data-id="${id}" aria-label="${pin.label}"><img src="${IMG["ic_" + pin.icon]}" alt=""><span>${pin.label}</span></button>`;
};
nav.innerHTML = `<button id="back" type="button" aria-label="Torna alla camera"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#14101c" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5 8 12l7 7"/></svg></button>${NAV_ORDER.map(navButtonHtml).join("")}`;

const highlightNav = () =>
  nav
    .querySelectorAll(".np")
    .forEach((b) =>
      b.classList.toggle("on", !!currentPin && b.dataset.id === currentPin.id),
    );
nav
  .querySelectorAll(".np")
  .forEach(
    (b) =>
      (b.onclick = () => switchScene(PINS.find((p) => p.id === b.dataset.id))),
  );
nav.querySelectorAll(".np").forEach((b) =>
  ["pointerenter", "touchstart"].forEach((ev) =>
    b.addEventListener(ev, () => preloadScene(b.dataset.id), { passive: true }),
  ),
);
qs("#back").onclick = closeScene;

// Passa direttamente a un'altra sezione (dalla barra di navigazione o con la rotella)
function switchScene(pin) {
  if (pin === currentPin) return;
  document.body.classList.remove("dr");
  currentPin = pin;
  highlightNav();
  scene.classList.add("sw"); // dissolvenza
  document.body.classList.add("wait");
  // aspetta la dissolvenza E le foto della nuova sezione (max 0,9 secondi: poi si apre con la versione sfocata)
  Promise.all([sleep(260), withTimeout(preloadScene(pin.id), SCENE_WAIT_MS)]).then(() => {
    document.body.classList.remove("wait");
    if (currentPin !== pin) return; // nel frattempo è cambiato qualcosa
    sceneContent.innerHTML = "";
    refitScene = null;
    SCENES[pin.id](pin);
    scene.classList.remove("sw");
  });
}

// Rotella del mouse = sezione successiva/precedente (solo a scena aperta)
addEventListener(
  "wheel",
  (e) => {
    const sceneOpen = document.body.classList.contains("so");
    if (!sceneOpen || wheelLocked || Math.abs(e.deltaY) < 8) return;
    if (e.target.closest("#items,.win,#me,textarea")) return; // lascia scorrere liste e finestre
    wheelLocked = true;
    setTimeout(() => (wheelLocked = false), 1000);
    const i = NAV_ORDER.indexOf(currentPin.id);
    const next =
      (i + (e.deltaY > 0 ? 1 : -1) + NAV_ORDER.length) % NAV_ORDER.length;
    switchScene(PINS.find((p) => p.id === NAV_ORDER[next]));
  },
  { passive: true },
);

// Finestra "Chi sono"
const showAbout = (visible) => qs("#me").classList.toggle("on", visible);
qs("#brand").onclick = () => showAbout(true);
qs("#me").onclick = (e) => {
  if (e.target.id === "me" || e.target.closest(".x")) showAbout(false);
};

// Zoom della camera sul pin, poi apertura della scena
function openScene(pin) {
  showAbout(false);
  currentPin = pin;
  highlightNav();
  camX = pin.x;
  camY = pin.y;
  parallaxX = parallaxY = 0;
  zoom = pin.zoom;
  applyCamera();
  document.body.classList.add("z"); // "z" = camera in zoom (sfocata, pin nascosti)
  document.body.classList.add("wait"); // "wait" = mostra il loader se l'attesa si prolunga
  // aspetta la fine dello zoom E le foto della sezione (max 0,9 secondi: poi si apre con la versione sfocata)
  Promise.all([sleep(750), withTimeout(preloadScene(pin.id), SCENE_WAIT_MS)]).then(() => {
    document.body.classList.remove("wait");
    if (currentPin !== pin) return; // nel frattempo l'utente è tornato indietro
    SCENES[pin.id](pin);
    scene.classList.add("on");
    document.body.classList.add("so"); // "so" = scena aperta
  });
}

// Chiude la scena e riporta la camera alla vista iniziale
function closeScene() {
  document.body.classList.remove("dr", "wait");
  scene.classList.remove("on");
  document.body.classList.remove("so");
  currentPin = null;
  highlightNav();
  camX = camY = 0.5;
  zoom = DEFAULT_ZOOM;
  document.body.classList.remove("z");
  applyCamera();
  setTimeout(() => {
    if (!scene.classList.contains("on")) {
      sceneContent.innerHTML = "";
      refitScene = null;
    }
  }, 1000);
}

addEventListener("keydown", (e) => {
  if (e.key === "Escape")
    scene.classList.contains("on") ? closeScene() : showAbout(false);
});

/* ---------- 4. Cursore personalizzato (solo con mouse) ---------- */

if (hasFinePointer) {
  const body = document.body;
  body.classList.add("fc");
  const cursorStyle = document.createElement("style");
  cursorStyle.textContent = `.fc,.fc *{cursor:url("${IMG.cur}") ${LAYOUT.cursorHotspotX} ${LAYOUT.cursorHotspotY},pointer!important}`;
  document.head.appendChild(cursorStyle);

  // Cerchio che segue il mouse con un po' di ritardo (easing)
  const ring = qs("#c2");
  let mouseX = -99,
    mouseY = -99,
    ringX = 0,
    ringY = 0;
  addEventListener("pointermove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
    body.classList.add("mv");
    body.classList.toggle(
      "ch",
      !!e.target.closest("button,a,input,textarea,canvas,.fo,.app"),
    ); // "ch" = sopra qualcosa di cliccabile
  });
  (function animateRing() {
    ringX += (mouseX - ringX) * 0.18;
    ringY += (mouseY - ringY) * 0.18;
    ring.style.transform = `translate(${ringX}px,${ringY}px)`;
    requestAnimationFrame(animateRing);
  })();

  // Le stelle dei pin vengono leggermente attratte dal mouse quando ci si avvicina
  const MAGNET_RADIUS = 140;
  const MAGNET_MAX_PULL = 30;
  const magnets = [...document.querySelectorAll(".pin")].map((el) => ({
    el,
    x: 0,
    y: 0,
  }));
  (function animateMagnets() {
    if (!body.classList.contains("z")) {
      magnets.forEach((m) => {
        const rect = m.el.getBoundingClientRect();
        // centro "a riposo" della stella (tolto lo spostamento già applicato)
        const dx = mouseX - (rect.left + rect.width / 2 - m.x);
        const dy = mouseY - (rect.top + rect.height / 2 - m.y);
        const distance = Math.hypot(dx, dy);
        let targetX = 0,
          targetY = 0;
        if (distance < MAGNET_RADIUS) {
          const strength = 1 - distance / MAGNET_RADIUS;
          targetX = dx * strength * 0.75;
          targetY = dy * strength * 0.75;
          const length = Math.hypot(targetX, targetY);
          if (length > MAGNET_MAX_PULL) {
            targetX *= MAGNET_MAX_PULL / length;
            targetY *= MAGNET_MAX_PULL / length;
          }
        }
        m.x += (targetX - m.x) * 0.15;
        m.y += (targetY - m.y) * 0.15;
        m.el.style.setProperty("--mx", m.x.toFixed(1) + "px");
        m.el.style.setProperty("--my", m.y.toFixed(1) + "px");
      });
    }
    requestAnimationFrame(animateMagnets);
  })();
}

/* ---------- 5. Scene a lista: libreria, giradischi, disegni ---------- */

// Le scene sono disegnate a 1456×819 e scalate per stare nello schermo.
// Su mobile ("m") cambia il layout: lo gestisce il CSS.
function setupSceneFit() {
  const fitEl = sceneContent.querySelector(".fit");
  refitScene = () => {
    const mobile = isMobile();
    document.body.classList.toggle("mob", mobile);
    fitEl.classList.toggle("m", mobile);
    fitEl.style.transform = mobile
      ? ""
      : `translate(-50%,-50%) scale(${Math.min(innerWidth / 1456, innerHeight / 819)})`;
  };
  refitScene();
}

// Valutazione 0–5 (anche mezze stelle) come immagini
const starsHtml = (rating) =>
  [1, 2, 3, 4, 5]
    .map(
      (i) =>
        `<img src="${rating >= i ? IMG.star1 : rating >= i - 0.5 ? IMG.starh : IMG.star0}" alt="">`,
    )
    .join("");

/* Configurazione delle tre scene a lista.
   cssClass   = classe aggiunta alla scena
   bgImage    = sfondo; bgImage2 (opzionale) = secondo sfondo che appare in dissolvenza
   hasPlayer  = mostra il lettore musicale (solo giradischi)
   filters    = etichette dei filtri (chip)
   items      = elementi di esempio, sostituiti dai dati del server (vedi fetch sotto).
   Ogni elemento (stessi nomi dei campi dell'API, non rinominare):
     t = titolo, d = descrizione, g = categorie, c = nome file copertina,
     r = voto 0–5, m = [autore, data] */
const LISTS = {
  libreria: {
    cssClass: "lib",
    bgImage: "libreria",
    filters: ["Libri", "Fumetti", "Posseduti fisici", "Da finire"],
    items: [
      {
        t: "Titolo libro 1",
        g: ["Libri", "Posseduti fisici"],
        d: "Descrizione del libro: trama, impressioni, voto. Verrà letta dal database del gestionale.",
      },
      {
        t: "Titolo fumetto 2",
        g: ["Fumetti", "Da finire"],
        d: "Descrizione del fumetto: a che volume sono arrivato e cosa ne penso.",
      },
      {
        t: "Titolo libro 3",
        g: ["Libri"],
        d: "Un’altra scheda di esempio con copertina, autore e valutazione.",
      },
      {
        t: "Titolo fumetto 4",
        g: ["Fumetti", "Posseduti fisici"],
        d: "Altro fumetto di esempio per provare lo scorrimento della lista.",
      },
      {
        t: "Titolo libro 5",
        g: ["Libri", "Da finire"],
        d: "Ancora una scheda di esempio, utile per vedere la barra di ricerca ferma in alto.",
      },
    ],
  },
  giradischi: {
    cssClass: "gir",
    bgImage: "giradischi1",
    bgImage2: "giradischi2",
    hasPlayer: true,
    filters: ["Posseduti fisici", "Digitale"],
    items: [
      {
        t: "Titolo album 1",
        m: ["Autore", "Data"],
        g: ["Posseduti fisici"],
        d: "Descrizione dell’album: perché mi piace e quali tracce ascolto di più.",
      },
      {
        t: "Titolo album 2",
        m: ["Autore", "Data"],
        g: ["Digitale"],
        d: "Scheda di esempio per un album ascoltato solo in digitale.",
      },
      {
        t: "Titolo album 3",
        m: ["Autore", "Data"],
        g: ["Posseduti fisici", "Digitale"],
        d: "Un altro album di esempio, disponibile in entrambi i formati.",
      },
      {
        t: "Titolo album 4",
        m: ["Autore", "Data"],
        g: ["Digitale"],
        d: "Album di esempio per provare lo scorrimento della lista.",
      },
    ],
  },
  disegni: {
    cssClass: "dis",
    bgImage: "cassetto1",
    bgImage2: "cassetto2",
    filters: ["Cartaceo", "Digitale"],
    items: [
      {
        t: "Data",
        g: ["Cartaceo"],
        d: "Descrizione del disegno: tecnica, materiali e storia dietro l’idea.",
      },
      {
        t: "Data",
        g: ["Digitale"],
        d: "Illustrazione digitale di esempio, realizzata con Procreate.",
      },
      {
        t: "Data",
        g: ["Cartaceo", "Digitale"],
        d: "Bozza su carta poi rifinita al computer.",
      },
      {
        t: "Data",
        g: ["Digitale"],
        d: "Altro disegno di esempio per provare lo scorrimento.",
      },
    ],
  },
};

// Carica i dati veri dal server; se non rispondono restano gli esempi qui sopra
const dataLoaded = Promise.all(
  [
    ["libreria", "/api/libri"],
    ["giradischi", "/api/album"],
    ["disegni", "/api/disegni"],
  ].map(([id, url]) =>
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json)) LISTS[id].items = json;
      })
      .catch(() => {}),
  ),
);

// Cartelle delle copertine, una per sezione. Nel database basta il NOME del file (es. "dune.jpg").
const COVER_DIRS = {
  libreria: "img_libri",
  giradischi: "img_album",
  disegni: "img_disegni",
};
// true = nelle liste si usano le miniature <cartella>/thumbs/<stesso nome> (le crea
// tools/ottimizza-immagini.py). Se una miniatura manca si usa l'immagine intera.
const USE_THUMBS = false;
const coverUrl = (pinId, file, thumb = false) => {
  if (/^(https?:)?\/\//.test(file) || file.startsWith("/")) return file; // indirizzo completo
  const path = file.split("/").map(encodeURIComponent).join("/");
  return `${COVER_DIRS[pinId]}/${thumb && USE_THUMBS ? "thumbs/" : ""}${path}`;
};
// Scarica in anticipo una copertina (così le frecce avanti/indietro sono istantanee)
const prefetchCover = (pinId, file) => {
  const img = new Image();
  img.decoding = "async";
  img.src = coverUrl(pinId, file);
};
// HTML della copertina di un elemento (onError = cosa fare se l'immagine non carica)
const coverImgHtml = (pinId, item, extraStyle, onError, thumb = false) => {
  const full = coverUrl(pinId, item.c).replace(/'/g, "%27");
  const retry =
    thumb && USE_THUMBS
      ? `if(!this.dataset.f){this.dataset.f=1;this.src='${full}';return}`
      : "";
  return `<img src="${coverUrl(pinId, item.c, thumb)}" alt="" ${thumb ? 'loading="lazy" ' : ""}decoding="async" style="${extraStyle}" onerror="${retry}${onError}">`;
};

function renderListScene(pin) {
  const config = LISTS[pin.id];
  sceneContent.innerHTML = `<div class="bd" id="bd"><img src="${IMG[config.bgImage]}" alt=""><img class="b" src="${IMG[config.bgImage2 || config.bgImage]}" alt=""></div><div class="veil" id="vl"></div>
  <div class="fit fade ${config.cssClass}"><div class="ttl">${pin.title}</div><aside class="list"><div class="lh"><label class="search"><span>☰</span><input id="q" placeholder="Cerca..." aria-label="Cerca"><button id="sx" type="button" aria-label="Cerca"><img src="${IMG.search}" alt=""></button></label><div class="chips">${config.filters.map((f) => `<button class="chip" type="button">${f}</button>`).join("")}</div></div><div id="items"></div></aside><div class="cw"><button class="arw" id="pv2" type="button" aria-label="Precedente">‹</button><div class="cover">${starImg()}</div><button class="arw" id="nx2" type="button" aria-label="Successivo">›</button></div>${config.hasPlayer ? `<div class="player"><button id="pl" type="button" aria-label="Riproduci"><img src="${IMG.play}" alt=""></button><input type="range" value="40" aria-label="Avanzamento"><button id="vb" class="vb" type="button" aria-label="Volume"><img src="${IMG.vol}" alt=""></button></div>` : ""}<article class="dt"><div class="cnt" id="cnt"></div><h2><span id="dt"></span><span class="rt" id="rt" role="img"></span></h2><p id="dd"></p></article></div>`;
  setupSceneFit();

  const background = qs("#bd");
  const veil = qs("#vl");
  const fitEl = sceneContent.querySelector(".fit");
  const secondBackground = sceneContent.querySelector(".b");
  const listBox = qs("#items");
  const searchInput = qs("#q");
  const searchButton = qs("#sx");
  const chipsEl = sceneContent.querySelector(".chips");
  const activeFilters = new Set();
  let selected = 0; // indice (in config.items) dell'elemento selezionato
  let pickedOnMobile = false; // su mobile, dopo aver scelto un risultato si torna al dettaglio

  // Elementi che passano la ricerca e i filtri, come coppie [elemento, indice originale]
  const visibleItems = () =>
    config.items
      .map((item, index) => [item, index])
      .filter(
        ([item]) =>
          item.t.toLowerCase().includes(searchInput.value.toLowerCase()) &&
          (!activeFilters.size || item.g.some((g) => activeFilters.has(g))),
      );

  // Mostra il dettaglio dell'elemento (titolo, copertina, descrizione, voto, "n / totale")
  const select = (index) => {
    selected = index;
    const visible = visibleItems();
    const position = visible.findIndex(([, i]) => i === index);
    const item = config.items[index];
    // scarica in anticipo le copertine di quello dopo e di quello prima
    if (visible.length > 1)
      [1, -1].forEach((step) => {
        const near = visible[(Math.max(position, 0) + step + visible.length) % visible.length][0];
        if (near.c) prefetchCover(pin.id, near.c);
      });
    qs("#dt").textContent = item.t;
    sceneContent.querySelector(".cover").innerHTML = item.c
      ? coverImgHtml(
          pin.id,
          item,
          "width:100%;height:100%;object-fit:cover;animation:none",
          "this.outerHTML=starImg()",
        )
      : starImg();
    qs("#dd").textContent = item.d;
    qs("#rt").innerHTML = starsHtml(item.r || 0);
    qs("#rt").setAttribute(
      "aria-label",
      "Valutazione " + (item.r || 0) + " su 5",
    );
    qs("#cnt").textContent = visible.length
      ? `${Math.max(position, 0) + 1} / ${visible.length}`
      : "";
    [...listBox.children].forEach((el) =>
      el.classList.toggle("sel", +el.dataset.k === index),
    );
  };

  // Su mobile, mentre si cerca la lista dei risultati prende il posto del dettaglio
  const updateMobileListMode = () =>
    fitEl.classList.toggle(
      "lm",
      isMobile() && searchInput.value.trim() !== "" && !pickedOnMobile,
    );

  // Ridisegna la lista in base a ricerca e filtri
  const drawList = () => {
    chipsEl.style.display = config.items.some((x) => x.g && x.g.length)
      ? ""
      : "none";
    const visible = visibleItems();
    listBox.innerHTML =
      visible
        .map(
          ([item, index]) =>
            `<button class="item" type="button" data-k="${index}"><span class="th">${item.c ? coverImgHtml(pin.id, item, "width:100%;height:100%;object-fit:cover;border-radius:11px", "this.remove()", true) : ""}</span><span class="tx"><b>${item.t}</b>${item.m ? `<small><span>${item.m[0]}</span><span>${item.m[1]}</span></small>` : ""}<em>${item.d}</em></span></button>`,
        )
        .join("") || '<p style="margin:10px">Nessun risultato</p>';
    if (visible.length) {
      if (!visible.some(([, index]) => index === selected))
        selected = visible[0][1];
      select(selected);
    } else {
      qs("#dt").textContent = "Nessun risultato";
      qs("#dd").textContent = "";
      qs("#rt").innerHTML = "";
      qs("#cnt").textContent = "";
    }
    searchButton.innerHTML = searchInput.value
      ? "✕"
      : `<img src="${IMG.search}" alt="">`;
    updateMobileListMode();
  };

  // Frecce precedente/successivo (con giro continuo)
  const step = (delta) => {
    const visible = visibleItems();
    if (!visible.length) return;
    const position = Math.max(
      0,
      visible.findIndex(([, i]) => i === selected),
    );
    select(visible[(position + delta + visible.length) % visible.length][1]);
  };

  listBox.onclick = (e) => {
    const button = e.target.closest(".item");
    if (button) {
      select(+button.dataset.k);
      pickedOnMobile = true;
      updateMobileListMode();
    }
  };
  searchInput.oninput = () => {
    pickedOnMobile = false;
    drawList();
  };
  searchButton.onclick = (e) => {
    e.preventDefault();
    if (searchInput.value) {
      searchInput.value = "";
      pickedOnMobile = false;
      drawList();
    }
  };
  qs("#pv2").onclick = () => step(-1);
  qs("#nx2").onclick = () => step(1);

  // Swipe orizzontale sulla copertina = precedente/successivo
  let swipeStartX = null;
  const coverWrap = sceneContent.querySelector(".cw");
  coverWrap.addEventListener("pointerdown", (e) => (swipeStartX = e.clientX));
  coverWrap.addEventListener("pointerup", (e) => {
    if (swipeStartX == null) return;
    const dx = e.clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(dx) > 45) step(dx < 0 ? 1 : -1);
  });

  // Filtri (chip): attivano/disattivano la categoria
  sceneContent.querySelectorAll(".chip").forEach(
    (chip) =>
      (chip.onclick = () => {
        const name = chip.textContent;
        activeFilters.has(name)
          ? activeFilters.delete(name)
          : activeFilters.add(name);
        chip.classList.toggle("on");
        drawList();
      }),
  );

  // Lettore musicale (solo grafico: cambia solo le icone play/pausa e volume/muto)
  const playButton = qs("#pl");
  if (playButton) {
    let playing = false,
      muted = false;
    playButton.onclick = () => {
      playing = !playing;
      playButton.innerHTML = `<img src="${playing ? IMG.pause : IMG.play}" alt="">`;
      playButton.setAttribute("aria-label", playing ? "Pausa" : "Riproduci");
    };
    const volumeButton = qs("#vb");
    volumeButton.onclick = () => {
      muted = !muted;
      volumeButton.innerHTML = `<img src="${muted ? IMG.mute : IMG.vol}" alt="">`;
      volumeButton.setAttribute(
        "aria-label",
        muted ? "Attiva audio" : "Disattiva audio",
      );
    };
  }

  drawList();
  dataLoaded.then(() => {
    if (listBox.isConnected) drawList(); // i dati del server sono arrivati dopo l'apertura
  });

  // Animazione d'ingresso: (secondo sfondo) → sfocatura → comparsa dell'interfaccia
  const blurDelay = config.bgImage2 ? 2100 : 1100;
  if (config.bgImage2)
    setTimeout(() => secondBackground.classList.add("on"), 600);
  setTimeout(() => {
    background.classList.add("bl");
    veil.classList.add("on");
  }, blurDelay);
  setTimeout(() => fitEl.classList.add("in"), blurDelay + 400);
}

/* ---------- 6. Scene a schermo verde: pc e iPad ---------- */

/* Mostra la foto del dispositivo con uno "schermo" HTML sovrapposto.
     imageName = chiave in IMG; matrix = trasformazione che adatta lo schermo alla foto
     width/height = dimensioni dello schermo; fontSize = corpo del testo dentro lo schermo
     extra = HTML aggiuntivo (es. il testo a lato dell'iPad) */
function renderGreenScreenScene(
  imageName,
  matrix,
  width,
  height,
  pin,
  fontSize,
  extra,
) {
  sceneContent.innerHTML = `<div class="bd bl gbd"><img src="${IMG[imageName]}" alt=""></div><div class="veil on gbd"></div><div class="fit"><img src="${IMG[imageName]}" alt=""><div class="ttl ${imageName === "monitor" ? "nd" : ""}">${pin.title}</div><div class="gs" id="gs" style="width:${width}px;height:${height}px;transform:${matrix}"><div class="u" id="u" style="--fs:${fontSize}"></div></div>${extra || ""}</div>`;
  setupSceneFit();
}

// --- Desktop del pc: cartelle che aprono finestre ---
const FOLDERS = ["Portfolio", "Internships", "Education"];
const WINDOW_DOTS =
  '<button class="dots" type="button" aria-label="Chiudi finestra"><i></i><i></i><i></i></button>';
const LINKS = {
  Portfolio: "https://shittify-home.my.canva.site/amirportfolio",
  Internships: "https://canva.link/mdr8v5q85bu5247",
};
// true = i siti Canva compaiono dentro lo schermo (serve che la pagina sia su un tuo hosting)
const EMBED_CANVA = true;
// Indirizzi usati dentro lo schermo. I link brevi di Canva (canva.link) non possono stare in un
// iframe: serve il link di incorporamento ufficiale ("Condividi > Altro > Incorpora"),
// che finisce con /view?embed
const EMBED_LINKS = {
  Portfolio: "https://shittify-home.my.canva.site/amirportfolio",
  Internships:
    "https://www.canva.com/design/DAHX6EjHoI8/APK0SVL2XBgIMM720MicCQ/view?embed",
};
const canvaFrame = (name) =>
  EMBED_CANVA
    ? `<iframe class="fr" src="${EMBED_LINKS[name]}" title="${name}" loading="lazy"></iframe>`
    : "";

// Contenuto della finestra di ogni cartella
const FOLDER_WINDOWS = {
  Portfolio: () =>
    `<div class="win pf">${WINDOW_DOTS}<div class="top"><b>Amir’s Portfolio</b><span>Not Found</span><span>Bridge</span><span>Octy</span><span>Final Ultimate Notes</span><span>Join Me</span><span>Jesi Racing Team</span><span>Ready to Read</span><span>FENLES</span><span>PergoJesi - Banco di Scena</span></div><div class="card"><a>Home</a><a>About</a><a>Portfolio</a><a>Contact</a><h1>Port<i>folio</i></h1><p>Junior Developer &amp; Brand Designer</p><a class="cta" href="${LINKS.Portfolio}" target="_blank" rel="noopener">visita il portfolio ↗</a></div>${canvaFrame("Portfolio")}</div>`,
  Internships: () =>
    `<div class="win it">${WINDOW_DOTS}<h3>My</h3><em>Amir Ghouzlani</em><h1>INTERNSHIPS</h1><div class="pics"><div class="ph"></div><div class="ph"></div></div><div><a class="cta" href="${LINKS.Internships}" target="_blank" rel="noopener">guarda gli internships ↗</a></div>${canvaFrame("Internships")}</div>`,
  Education: () =>
    `<div class="win ed">${WINDOW_DOTS}<h1>Education</h1><p>Qui andrà il tuo percorso di studi.</p></div>`,
};

function showDesktop() {
  const screen = qs("#u");
  const screenWrap = qs("#gs");
  screen.innerHTML = `<div class="desk wall"><div class="menubar"><span>amir ✦</span><span>09:41</span></div>${FOLDERS.map((name) => `<button class="fo" type="button" data-n="${name}"><span class="fi"><img class="c" src="${IMG.folder}" alt=""><img class="o" src="${IMG.folder_open}" alt=""></span>${name}</button>`).join("")}</div>`;
  screenWrap.onclick = (e) => {
    if (e.target.closest(".dots")) {
      showDesktop(); // pallini della finestra = chiudi
      return;
    }
    const folder = e.target.closest(".fo");
    if (folder)
      screen.insertAdjacentHTML(
        "beforeend",
        FOLDER_WINDOWS[folder.dataset.n](),
      );
  };
}

// --- Home dell'iPad: app che aprono il lettore di fumetti ---
const COMIC_APPS = ["Not Found", "Falene Eterne"];
const COMIC_PAGES = 25; // numero di pagine (segnaposto finché non ci sono quelle vere)

function showIpadHome() {
  const screen = qs("#u");
  const screenWrap = qs("#gs");
  qs("#sd").innerHTML = "";
  screen.innerHTML = `<div class="pad wall"><div class="sbar"><span>amir</span><span>100%</span></div><div style="width:100%;height:1em"></div>${COMIC_APPS.map((name) => `<button class="app" type="button" data-n="${name}"><i></i>${name}</button>`).join("")}</div>`;
  screenWrap.onclick = (e) => {
    const app = e.target.closest(".app");
    if (app) showComicReader(app.dataset.n);
  };
}

// Lettore a due pagine affiancate (una sola su mobile) con barra di scorrimento
function showComicReader(name) {
  const screen = qs("#u");
  qs("#gs").onclick = null;
  let page = 1;
  screen.innerHTML = `<div class="rd"><div id="pl1"></div><div id="pl2"></div></div><button class="nv" id="pv" type="button" aria-label="Pagina precedente">‹</button><button class="nv r" id="nx" type="button" aria-label="Pagina successiva">›</button><div class="bar"><input type="range" id="rg" min="1" max="${COMIC_PAGES}" value="1" aria-label="Pagina"><span id="rn"></span></div><button class="hm" id="hm" type="button" aria-label="Home"></button>`;
  const goToPage = (n) => {
    page = Math.max(1, Math.min(COMIC_PAGES, n));
    qs("#pl1").textContent = "pagina " + page;
    qs("#pl2").textContent = "pagina " + Math.min(COMIC_PAGES, page + 1);
    qs("#rg").value = page;
    qs("#rn").textContent = page + " / " + COMIC_PAGES;
  };
  goToPage(1);
  const pagesPerStep = () => (isMobile() ? 1 : 2);
  qs("#pv").onclick = () => goToPage(page - pagesPerStep());
  qs("#nx").onclick = () => goToPage(page + pagesPerStep());
  qs("#rg").oninput = (e) => goToPage(+e.target.value);
  qs("#hm").onclick = showIpadHome;
  qs("#sd").innerHTML =
    `<h2>${name}</h2><p>Descrizione del fumetto: trama e note. Qui andrà il lettore con le pagine vere.</p>`;
}

/* ---------- 7. Scena quaderno: feedback e disegno libero ---------- */

function renderNotebookScene(pin) {
  const PEN_COLORS = ["#14101c", "#ff4a3d", "#ffb3d9", "#0a35ff"];
  sceneContent.innerHTML = `<div class="bd bl gbd"><img src="${IMG.q2}" alt=""></div><div class="veil on gbd"></div><div class="fit" id="ft"><img src="${IMG.q1}" alt=""><img class="b" src="${IMG.q2}" alt=""><div class="ttl">${pin.title}</div>
  <h2 class="ov fbt">Feedback</h2><div class="fb ov"><textarea id="fbt" placeholder="Che cosa posso cambiare?" aria-label="Feedback"></textarea><button id="send" type="button" aria-label="Invia">↑</button></div><p class="ov" id="ok"></p>
  <canvas id="cv" width="592" height="996"></canvas>
  <svg class="ar" viewBox="0 0 1456 819"><g font-family="Helvetica Neue,Helvetica,Arial,sans-serif" font-size="30" font-weight="900"><text x="885" y="96" fill="none" stroke="#14101c" stroke-width="7" stroke-linejoin="round">Disegna!</text><text x="885" y="96" fill="#fff">Disegna!</text></g><path d="M1008 98C1055 104 1055 172 942 183M955 171L941 183L954 196" fill="none" stroke="#14101c" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><path d="M1008 98C1055 104 1055 172 942 183M955 171L941 183L954 196" fill="none" stroke="#ffb3d9" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <div class="ov" id="tl"><button class="ic on" id="pen" type="button" style="left:56px" aria-label="Penna"><img src="${IMG.pen}" alt=""></button><button class="ic" id="era" type="button" style="left:157px" aria-label="Gomma"><img src="${IMG.eraser}" alt=""></button><input id="psz" type="range" min="1" max="12" value="3" style="left:56px" aria-label="Spessore penna"><input id="esz" type="range" min="5" max="40" value="15" style="left:157px" aria-label="Spessore gomma">${PEN_COLORS.map((color, i) => `<button class="c ${i ? "" : "on"}" type="button" data-c="${color}" style="left:${32 + i * 56.3}px;background:${color}" aria-label="Colore ${i + 1}"></button>`).join("")}</div></div>`;
  setupSceneFit();

  // Animazione d'ingresso: pagina scritta → compaiono feedback e canvas
  const secondPage = qs(".b");
  const fitEl = qs("#ft");
  setTimeout(() => secondPage.classList.add("on"), 600);
  setTimeout(() => fitEl.classList.add("in2"), 1700);

  // Su mobile il canvas è più piccolo: lo si porta al doppio della dimensione reale (schermi nitidi)
  const canvas = qs("#cv");
  if (isMobile()) {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(240, Math.round(rect.width * 2));
    canvas.height = Math.max(240, Math.round(rect.height * 2));
  }
  const ctx = canvas.getContext("2d");
  let penColor = PEN_COLORS[0];
  let erasing = false;
  let drawing = false;
  ctx.lineCap = ctx.lineJoin = "round";

  // Coordinate del puntatore convertite in pixel del canvas
  const canvasPoint = (e) => {
    const rect = canvas.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) * canvas.width) / rect.width,
      ((e.clientY - rect.top) * canvas.height) / rect.height,
    ];
  };
  const sizeSlider = () => (erasing ? qs("#esz") : qs("#psz"));

  // Disegna un tratto fino al punto corrente (la gomma "cancella" i pixel)
  const drawSegment = (e) => {
    const [x, y] = canvasPoint(e);
    ctx.globalCompositeOperation = erasing ? "destination-out" : "source-over";
    ctx.strokeStyle = penColor;
    ctx.lineWidth = 2 * +sizeSlider().value;
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
  };
  canvas.onpointerdown = (e) => {
    drawing = true;
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = canvasPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawSegment(e);
  };

  // Pallino che mostra grandezza e colore del pennello al posto del cursore (solo con mouse)
  const brushDot = qs("#dot");
  let lastMove = null;
  const updateBrushDot = (e) => {
    if (!hasFinePointer) return;
    lastMove = e || lastMove;
    if (!lastMove) return;
    const rect = canvas.getBoundingClientRect();
    const size = Math.max(
      6,
      (2 * +sizeSlider().value * rect.width) / canvas.width,
    );
    brushDot.style.width = brushDot.style.height = size + "px";
    brushDot.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
    brushDot.style.transform = `translate(${lastMove.clientX}px,${lastMove.clientY}px)`;
    brushDot.style.background = erasing ? "rgba(255,255,255,.85)" : penColor;
    brushDot.style.borderColor = erasing ? "#14101c" : "#fff";
  };
  canvas.onpointermove = (e) => {
    if (drawing) drawSegment(e);
    updateBrushDot(e);
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drawing = false);
  canvas.onpointerenter = (e) => {
    if (hasFinePointer) {
      document.body.classList.add("dr"); // "dr" = nascondi il cursore normale
      updateBrushDot(e);
    }
  };
  canvas.onpointerleave = () => document.body.classList.remove("dr");

  // Strumenti: penna / gomma, spessori, colori
  const setEraser = (on) => {
    erasing = on;
    qs("#era").classList.toggle("on", on);
    qs("#pen").classList.toggle("on", !on);
    updateBrushDot();
  };
  qs("#era").onclick = () => setEraser(true);
  qs("#pen").onclick = () => setEraser(false);
  qs("#esz").oninput = () => setEraser(true);
  qs("#psz").oninput = () => setEraser(false);
  sceneContent.querySelectorAll(".c").forEach(
    (swatch) =>
      (swatch.onclick = () => {
        penColor = swatch.dataset.c;
        setEraser(false);
        sceneContent
          .querySelectorAll(".c")
          .forEach((s) => s.classList.toggle("on", s === swatch));
      }),
  );

  // Invio del feedback (per ora solo grafico: svuota il campo e ringrazia)
  qs("#send").onclick = () => {
    if (qs("#fbt").value.trim()) {
      qs("#fbt").value = "";
      qs("#ok").textContent = "Grazie per il feedback!";
    }
  };
}

/* ---------- 8. Tabella delle scene: id del pin → funzione che la disegna ---------- */

const SCENES = {
  libreria: renderListScene,
  giradischi: renderListScene,
  disegni: renderListScene,
  segno: renderNotebookScene,
  pc: (pin) => {
    renderGreenScreenScene(
      "monitor",
      LAYOUT.monitorMatrix,
      1280,
      720,
      pin,
      "max(14px,1.72cqw)",
    );
    showDesktop();
  },
  ipad: (pin) => {
    renderGreenScreenScene(
      "ipad",
      LAYOUT.ipadMatrix,
      1024,
      768,
      pin,
      "max(14px,2.05cqw)",
      '<div class="side" id="sd"></div>',
    );
    showIpadHome();
  },
};

/* ---------- Segnaposto sfocati ----------
   Se una foto non è ancora arrivata quando la sezione si apre, al suo posto si vede la
   versione minuscola (LQIP in images.js); quando la foto vera è pronta la sostituisce. */
const LQIP_BY_SRC = {};
PHOTO_KEYS.forEach((k) => (LQIP_BY_SRC[IMG[k]] = LQIP[k]));
new MutationObserver(() => {
  sceneContent.querySelectorAll("img").forEach((img) => {
    const tiny = LQIP_BY_SRC[img.getAttribute("src")];
    if (tiny && !img.complete) img.style.background = `url(${tiny}) center / cover no-repeat`;
  });
}).observe(sceneContent, { childList: true, subtree: true });

/* ---------- Cache del browser (sw.js): alla seconda visita foto e icone sono istantanee ---------- */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
