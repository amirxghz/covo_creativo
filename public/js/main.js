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
    "matrix3d(0.847700,0.006862,0.000000,0.000024,-0.011822,0.816535,0.000000,-0.000020,0.000000,0.000000,1.000000,0.000000,191.450761,27.447694,0.000000,1.000000)",
  ipadMatrix:
    "matrix3d(0.668415,0.008071,0.000000,0.000016,-0.015727,0.649970,0.000000,-0.000019,0.000000,0.000000,1.000000,0.000000,149.607980,167.581487,0.000000,1.000000)",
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

/* ---------- Dispositivi lenti ----------
   Se il dispositivo fatica (pochi fotogrammi al secondo) le animazioni decorative si spengono:
   le stelle delle sezioni non ruotano più e la camera non si sfoca durante lo zoom.
   Succede anche con "riduci animazioni" o "risparmio dati" attivi (vedi body.lite nel CSS). */
const LOW_FPS = 40;
const setLiteMode = () => document.body.classList.add("lite");
function watchPerformance() {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = navigator.connection && navigator.connection.saveData;
  if (reducedMotion || saveData) return setLiteMode();
  // Misura i fotogrammi al secondo per 1,5 secondi, in tre momenti diversi
  const measureFps = () =>
    new Promise((resolve) => {
      if (document.hidden) return resolve(60);
      let frames = 0;
      const start = performance.now();
      const tick = (now) => {
        frames++;
        if (now - start < 1500) requestAnimationFrame(tick);
        else resolve((frames * 1000) / (now - start));
      };
      requestAnimationFrame(tick);
    });
  [3000, 10000, 25000].forEach((delay) =>
    setTimeout(async () => {
      if (!document.body.classList.contains("lite") && (await measureFps()) < LOW_FPS)
        setLiteMode();
    }, delay),
  );
}
photoReady.then(watchPerformance);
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
    stopPreview();
    stopCoverTilt();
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
  stopPreview();
  stopCoverTilt();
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
   items      = elementi, riempiti dai dati del server (vedi fetch sotto)
   status     = "loading" → "ok" oppure "error" (serve per i messaggi a lista vuota)
   Ogni elemento (stessi nomi dei campi dell'API, non rinominare):
     t = titolo, d = descrizione, g = categorie, c = nome file copertina,
     r = voto 0–5, m = [autore, data] */
const LISTS = {
  libreria: {
    cssClass: "lib",
    bgImage: "libreria",
    filters: ["Libri", "Fumetti", "Posseduti fisici", "Da finire"],
    items: [],
    status: "loading",
  },
  giradischi: {
    cssClass: "gir",
    bgImage: "giradischi1",
    bgImage2: "giradischi2",
    hasPlayer: true,
    filters: ["Posseduti fisici", "Digitale"],
    items: [],
    status: "loading",
  },
  disegni: {
    cssClass: "dis",
    bgImage: "cassetto1",
    bgImage2: "cassetto2",
    filters: ["Cartaceo", "Digitale"],
    items: [],
    status: "loading",
  },
};

// Carica i dati veri dal server
const dataLoaded = Promise.all(
  [
    ["libreria", "/api/libri"],
    ["giradischi", "/api/album"],
    ["disegni", "/api/disegni"],
  ].map(([id, url]) =>
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then((json) => {
        if (!Array.isArray(json)) throw new Error("risposta non valida");
        LISTS[id].items = json;
        LISTS[id].status = "ok";
      })
      .catch(() => {
        LISTS[id].status = "error";
      }),
  ),
);
const EMPTY_TEXT = {
  loading: "Caricamento…",
  error: "Non riesco a caricare i dati: riprova tra poco.",
  ok: "Qui non c'è ancora niente.",
};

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
  const raw = String(file).trim();
  if (/^https?:\/\//i.test(raw)) return raw; // indirizzo completo
  // Nel database può esserci anche un percorso (es. "/img/dune.jpg" o "C:\foto\dune.jpg"):
  // conta solo il nome del file, che viene cercato nella cartella della sezione.
  const name = encodeURIComponent(raw.split(/[\\/]/).pop());
  return `${COVER_DIRS[pinId]}/${thumb && USE_THUMBS ? "thumbs/" : ""}${name}`;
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

/* Anteprima audio dell'album selezionato: 30 secondi cercati da api/anteprima.js (Apple Music) */
let activeAudio = null; // l'audio in riproduzione, così si può fermare quando si cambia sezione
const previewCache = new Map();
const stopPreview = () => {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.removeAttribute("src");
    activeAudio.load();
    activeAudio = null;
  }
};
const fetchPreview = (item) => {
  const artist = item.m && item.m[0] ? item.m[0] : "";
  const key = artist + "|" + item.t;
  if (!previewCache.has(key))
    previewCache.set(
      key,
      fetch(`/api/anteprima?artista=${encodeURIComponent(artist)}&album=${encodeURIComponent(item.t)}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    );
  return previewCache.get(key);
};

/* ---------- Copertina 3D che segue il mouse ----------
   La card si inclina verso il mouse quando è vicino (entro il "raggio d'influenza"), un riflesso
   di luce ne segue la posizione e l'immagine si solleva davanti alla cornice. */
const TILT_MAX_DEG = 20;
const TILT_LIFT_PX = 30;
let tiltHandler = null;
function stopCoverTilt() {
  if (tiltHandler) document.removeEventListener("pointermove", tiltHandler);
  tiltHandler = null;
}
function startCoverTilt() {
  stopCoverTilt();
  if (!hasFinePointer || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cover = sceneContent.querySelector(".cover");
  const face = sceneContent.querySelector(".cface");
  if (!cover || !face) return;
  let frame = 0;
  let last = null;
  const update = () => {
    frame = 0;
    const rect = cover.getBoundingClientRect();
    if (!rect.width) return;
    const radius = rect.height * 0.7; // raggio d'influenza (250px per una card alta 360px)
    const dx = last.clientX - (rect.left + rect.width / 2);
    const dy = last.clientY - (rect.top + rect.height / 2);
    const intensity = Math.max(0, 1 - Math.hypot(dx, dy) / radius);
    face.style.transform = `rotateX(${-(dy / radius) * TILT_MAX_DEG * intensity}deg) rotateY(${(dx / radius) * TILT_MAX_DEG * intensity}deg)`;
    face.style.setProperty("--mouse-x", last.clientX - rect.left + "px");
    face.style.setProperty("--mouse-y", last.clientY - rect.top + "px");
    face.style.setProperty("--glow", intensity.toFixed(2));
    face.style.setProperty("--lift", TILT_LIFT_PX * intensity + "px");
  };
  tiltHandler = (e) => {
    last = e;
    if (!frame) frame = requestAnimationFrame(update);
  };
  document.addEventListener("pointermove", tiltHandler);
}

function renderListScene(pin) {
  stopPreview();
  stopCoverTilt();
  const config = LISTS[pin.id];
  sceneContent.innerHTML = `<div class="bd" id="bd"><img src="${IMG[config.bgImage]}" alt=""><img class="b" src="${IMG[config.bgImage2 || config.bgImage]}" alt=""></div><div class="veil" id="vl"></div>
  <div class="fit fade ${config.cssClass}"><div class="ttl">${pin.title}</div><aside class="list"><div class="lh"><label class="search"><span>☰</span><input id="q" placeholder="Cerca..." aria-label="Cerca"><button id="sx" type="button" aria-label="Cerca"><img src="${IMG.search}" alt=""></button></label><div class="chips">${config.filters.map((f) => `<button class="chip" type="button">${f}</button>`).join("")}</div></div><div id="items"></div></aside><div class="cw"><button class="arw" id="pv2" type="button" aria-label="Precedente">‹</button><div class="cover"><div class="cface"><div class="cin">${starImg()}</div></div></div><button class="arw" id="nx2" type="button" aria-label="Successivo">›</button></div>${config.hasPlayer ? `<div class="player"><button id="pl" type="button" aria-label="Riproduci anteprima" disabled><img src="${IMG.play}" alt=""></button><input id="pg" type="range" min="0" max="100" step="0.1" value="0" aria-label="Avanzamento" disabled><button id="vb" class="vb" type="button" aria-label="Disattiva audio"><img src="${IMG.vol}" alt=""></button></div><div class="pcap" id="pcap"></div>` : ""}<article class="dt"><div class="cnt" id="cnt"></div><h2><span id="dt"></span><span class="rt" id="rt" role="img"></span></h2><p id="dd"></p></article></div>`;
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
    sceneContent.querySelector(".cin").innerHTML = item.c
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
    if (playButton) loadPreview(item); // giradischi: cerca l'anteprima dell'album
  };

  // Su mobile, mentre si cerca la lista dei risultati prende il posto del dettaglio
  const updateMobileListMode = () =>
    fitEl.classList.toggle(
      "lm",
      isMobile() && searchInput.value.trim() !== "" && !pickedOnMobile,
    );

  // Messaggio quando non c'è nulla da mostrare
  const emptyMessage = () =>
    config.items.length ? "Nessun risultato" : EMPTY_TEXT[config.status];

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
        .join("") || `<p class="empty">${emptyMessage()}</p>`;
    if (visible.length) {
      if (!visible.some(([, index]) => index === selected))
        selected = visible[0][1];
      select(selected);
    } else {
      qs("#dt").textContent = emptyMessage();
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

  // Lettore (solo giradischi): anteprima di 30 secondi dell'album selezionato
  const playButton = qs("#pl");
  const progress = qs("#pg");
  const volumeButton = qs("#vb");
  const caption = qs("#pcap");
  let audio = null;
  let shownKey = ""; // album di cui è già stata caricata l'anteprima
  let previewSeq = 0; // per ignorare le risposte arrivate in ritardo
  const setPlayIcon = (playing) => {
    playButton.innerHTML = `<img src="${playing ? IMG.pause : IMG.play}" alt="">`;
    playButton.setAttribute("aria-label", playing ? "Pausa" : "Riproduci anteprima");
  };
  const loadPreview = async (item) => {
    const key = (item.m && item.m[0] ? item.m[0] : "") + "|" + item.t;
    if (key === shownKey) return; // stesso album: non interrompere ciò che sta suonando
    shownKey = key;
    const seq = ++previewSeq;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    setPlayIcon(false);
    progress.value = 0;
    progress.disabled = playButton.disabled = true;
    caption.textContent = "Cerco l'anteprima…";
    const info = await fetchPreview(item);
    if (seq !== previewSeq || !playButton.isConnected) return; // nel frattempo è cambiato album o sezione
    if (!info || !info.preview) {
      caption.textContent = "Anteprima non disponibile";
      return;
    }
    audio.src = info.preview;
    progress.disabled = playButton.disabled = false;
    caption.textContent = `♪ ${info.track} · ${info.artist} (anteprima da Apple Music)`;
  };
  if (playButton) {
    audio = new Audio();
    audio.preload = "none";
    activeAudio = audio;
    audio.onplay = () => setPlayIcon(true);
    audio.onpause = audio.onended = () => setPlayIcon(false);
    audio.ontimeupdate = () => {
      progress.value = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    };
    audio.onerror = () => {
      if (audio.getAttribute("src")) caption.textContent = "Non riesco a riprodurre l'anteprima";
    };
    playButton.onclick = () =>
      audio.paused
        ? audio.play().catch(() => {
            caption.textContent = "Non riesco a riprodurre l'anteprima";
          })
        : audio.pause();
    progress.oninput = () => {
      if (audio.duration) audio.currentTime = (progress.value / 100) * audio.duration;
    };
    volumeButton.onclick = () => {
      audio.muted = !audio.muted;
      volumeButton.innerHTML = `<img src="${audio.muted ? IMG.mute : IMG.vol}" alt="">`;
      volumeButton.setAttribute("aria-label", audio.muted ? "Attiva audio" : "Disattiva audio");
    };
  }

  drawList();
  startCoverTilt();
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
// Indirizzi per "Apri in un'altra scheda"
const LINKS = {
  Portfolio: "https://canva.link/amir-ghouzlani",
  Internships: "https://canva.link/mdr8v5q85bu5247",
};
// Indirizzi usati dentro lo schermo ("Apri qui"). I link brevi di Canva (canva.link) non possono
// stare in un iframe: serve il link di incorporamento ufficiale ("Condividi > Altro > Incorpora"),
// che finisce con /view?embed
const EMBED_LINKS = {
  Portfolio: "https://canva.link/amir-ghouzlani",
  Internships:
    "https://www.canva.com/design/DAHX6EjHoI8/APK0SVL2XBgIMM720MicCQ/view?embed",
};
const clockText = () =>
  new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const closeButton = (cssClass = "") =>
  `<button class="cls ${cssClass}" type="button" aria-label="Chiudi"><img src="${IMG.close}" alt=""></button>`;

// Piccola finestra che chiede dove aprire la cartella
const folderDialog = (name) =>
  `<div class="dlg-wrap"><div class="dlg" role="dialog" aria-label="Apri ${name}"><img src="${IMG.folder_open}" alt=""><h3>${name}</h3><p>Dove vuoi aprirlo?</p><button class="btn here" type="button" data-n="${name}">Apri qui</button><a class="btn tab" href="${LINKS[name]}" target="_blank" rel="noopener">Apri in un'altra scheda ↗</a></div></div>`;

// Finestra con barra del titolo: titolo, link per la nuova scheda, pulsante chiudi
const windowHtml = (title, body, link) =>
  `<div class="win"><div class="wbar"><span class="t">${title}</span>${link ? `<a class="ext" href="${link}" target="_blank" rel="noopener">↗ nuova scheda</a>` : ""}${closeButton()}</div><div class="wc">${body}</div></div>`;
const embedFrame = (name) =>
  `<iframe class="fr" src="${EMBED_LINKS[name]}" title="${name}" onload="this.classList.add('ok')"></iframe>`;

// Contenuto della finestra di ogni cartella
const FOLDER_WINDOWS = {
  Portfolio: () => windowHtml("Portfolio", embedFrame("Portfolio"), LINKS.Portfolio),
  Internships: () => windowHtml("Internships", embedFrame("Internships"), LINKS.Internships),
  Education: () =>
    windowHtml(
      "Education",
      `<div class="edu"><h2>Education</h2><p><b>2021–2027 · Informatica</b><br>IIS Marconi Pieralisi, Jesi (AN)</p></div>`,
    ),
};

function showDesktop() {
  const screen = qs("#u");
  const screenWrap = qs("#gs");
  screen.innerHTML = `<div class="desk wall"><div class="menubar"><span>amir ✦</span><span>${clockText()}</span></div>${FOLDERS.map((name) => `<button class="fo" type="button" data-n="${name}"><span class="fi"><img class="c" src="${IMG.folder}" alt=""><img class="o" src="${IMG.folder_open}" alt=""></span>${name}</button>`).join("")}</div>`;
  const closeWindows = () =>
    screen.querySelectorAll(".win, .dlg-wrap").forEach((el) => el.remove());
  screenWrap.onclick = (e) => {
    if (e.target.closest(".cls")) return closeWindows(); // "chiudi": chiude la finestra
    const here = e.target.closest(".btn.here");
    if (here) {
      closeWindows();
      screen.insertAdjacentHTML("beforeend", FOLDER_WINDOWS[here.dataset.n]());
      return;
    }
    if (e.target.closest(".btn.tab") || e.target.classList.contains("dlg-wrap"))
      return screen.querySelectorAll(".dlg-wrap").forEach((el) => el.remove()); // (il link si apre da solo)
    const folder = e.target.closest(".fo");
    if (folder) {
      closeWindows();
      const name = folder.dataset.n;
      screen.insertAdjacentHTML(
        "beforeend",
        LINKS[name] ? folderDialog(name) : FOLDER_WINDOWS[name](),
      );
    }
  };
}

// --- Home dell'iPad: app che aprono il lettore di fumetti ---
// embed = indirizzo di un fumetto sfogliabile online (si apre dentro lo schermo dell'iPad).
// In alternativa le pagine sono immagini numerate in una cartella: <dir>/01.<ext>, 02.<ext>…
// con pages = quante sono (0 = non ancora caricate)
const COMICS = [
  {
    name: "Not Found",
    embed: "https://heyzine.com/flip-book/3495d8e6a7.html", // sfoglia il fumetto da Heyzine
    dir: "img_fumetti/not-found",
    pages: 0,
    ext: "webp",
  },
  { name: "Falene Eterne", dir: "img_fumetti/falene-eterne", pages: 0, ext: "webp" },
];
const pageUrl = (comic, n) => `${comic.dir}/${String(n).padStart(2, "0")}.${comic.ext}`;

function showIpadHome() {
  const screen = qs("#u");
  const screenWrap = qs("#gs");
  qs("#sd").innerHTML = "";
  screen.innerHTML = `<div class="pad wall"><div class="sbar"><span>amir</span><span>${clockText()}</span></div><div style="width:100%;height:1em"></div>${COMICS.map((comic, i) => `<button class="app" type="button" data-i="${i}"><i></i>${comic.name}</button>`).join("")}</div>`;
  screenWrap.onclick = (e) => {
    const app = e.target.closest(".app");
    if (app) showComicReader(COMICS[+app.dataset.i]);
  };
}

// Lettore a due pagine affiancate (una sola su mobile) con barra di scorrimento
function showComicReader(comic) {
  const screen = qs("#u");
  qs("#gs").onclick = null;
  const total = comic.pages;
  qs("#sd").innerHTML = `<h2>${comic.name}</h2>`;
  const homeButton = '<button class="hm" id="hm" type="button" aria-label="Home"></button>';
  if (comic.embed) {
    // fumetto online: la sua barra dei comandi sta in basso, quindi qui c'è solo il pulsante "riduci"
    screen.innerHTML = `<div class="emb"><iframe class="fr" src="${comic.embed}" title="${comic.name}" allow="fullscreen" allowfullscreen onload="this.classList.add('ok')"></iframe></div>${closeButton("rdmin")}`;
    qs(".rdmin").onclick = showIpadHome;
    return;
  }
  if (!total) {
    screen.innerHTML = `<div class="rd empty"><p>Le pagine di “${comic.name}” non sono ancora state caricate.</p></div>${closeButton("rdmin")}${homeButton}`;
    qs(".rdmin").onclick = qs("#hm").onclick = showIpadHome;
    return;
  }
  let page = 1;
  screen.innerHTML = `<div class="rd"><div id="pl1"></div><div id="pl2"></div></div><button class="nv" id="pv" type="button" aria-label="Pagina precedente">‹</button><button class="nv r" id="nx" type="button" aria-label="Pagina successiva">›</button><div class="bar"><input type="range" id="rg" min="1" max="${total}" value="1" aria-label="Pagina"><span id="rn"></span></div>${closeButton("rdmin")}${homeButton}`;
  const pagesPerStep = () => (isMobile() ? 1 : 2);
  const showPage = (box, n) => {
    box.innerHTML =
      n >= 1 && n <= total ? `<img src="${pageUrl(comic, n)}" alt="Pagina ${n}">` : "";
  };
  const goToPage = (n) => {
    page = Math.max(1, Math.min(total, n));
    showPage(qs("#pl1"), page);
    showPage(qs("#pl2"), page + 1);
    qs("#rg").value = page;
    qs("#rn").textContent = page + " / " + total;
    // scarica in anticipo le pagine successive
    [page + 2, page + 3].forEach((p) => {
      if (p <= total) new Image().src = pageUrl(comic, p);
    });
  };
  goToPage(1);
  qs("#pv").onclick = () => goToPage(page - pagesPerStep());
  qs("#nx").onclick = () => goToPage(page + pagesPerStep());
  qs("#rg").oninput = (e) => goToPage(+e.target.value);
  qs(".rdmin").onclick = qs("#hm").onclick = showIpadHome;
}

/* ---------- 7. Scena quaderno: feedback e disegno libero ---------- */

function renderNotebookScene(pin) {
  const PEN_COLORS = ["#14101c", "#ff4a3d", "#ffb3d9", "#0a35ff"];
  sceneContent.innerHTML = `<div class="bd bl gbd"><img src="${IMG.q2}" alt=""></div><div class="veil on gbd"></div><div class="fit" id="ft"><img src="${IMG.q1}" alt=""><img class="b" src="${IMG.q2}" alt=""><div class="ttl">${pin.title}</div>
  <h2 class="ov fbt">Feedback</h2><input class="ov fbe" id="fbm" type="email" inputmode="email" autocomplete="email" maxlength="200" placeholder="La tua email" aria-label="La tua email" required><div class="fb ov"><textarea id="fbt" placeholder="Che cosa posso cambiare?" aria-label="Feedback" maxlength="2000"></textarea><button id="send" type="button" aria-label="Invia">↑</button></div><input class="hp" id="fbh" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><p class="ov" id="ok" role="status"></p>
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

  // Invio del feedback: email (obbligatoria) + messaggio + eventuale disegno → /api/feedback → email ad Amir
  const feedbackText = qs("#fbt");
  const feedbackEmail = qs("#fbm");
  const statusEl = qs("#ok");
  const sendButton = qs("#send");
  let sending = false;
  const showStatus = (text, isError = false) => {
    statusEl.textContent = text;
    statusEl.classList.toggle("err", isError);
  };
  // Il disegno viene allegato solo se sul quaderno c'è davvero qualcosa
  const canvasHasDrawing = () => {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) return true;
    return false;
  };
  const sendFeedback = async () => {
    if (sending) return;
    const message = feedbackText.value.trim();
    const email = feedbackEmail.value.trim();
    if (!email) {
      showStatus("Inserisci la tua email.", true);
      feedbackEmail.focus();
      return;
    }
    if (!feedbackEmail.checkValidity()) {
      showStatus("L'email non sembra valida.", true);
      feedbackEmail.focus();
      return;
    }
    if (!message) {
      showStatus("Scrivi un messaggio prima di inviare.", true);
      feedbackText.focus();
      return;
    }
    sending = true;
    sendButton.disabled = true;
    showStatus("Invio in corso…");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          email,
          website: qs("#fbh").value, // campo trappola per i bot: resta vuoto per le persone
          drawing: canvasHasDrawing() ? canvas.toDataURL("image/png") : "",
        }),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      feedbackText.value = "";
      feedbackEmail.value = "";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      showStatus("Grazie! Il messaggio è arrivato ✦");
    } catch (err) {
      showStatus("Non è partito. Riprova tra poco.", true);
    }
    sending = false;
    sendButton.disabled = false;
  };
  sendButton.onclick = sendFeedback;
  // Invio = manda (con il mouse; Maiusc+Invio va a capo). Sul telefono Invio va a capo.
  feedbackText.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && hasFinePointer) {
      e.preventDefault();
      sendFeedback();
    }
  });
  feedbackEmail.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      feedbackText.focus();
    }
  });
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
