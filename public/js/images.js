/* ==========================================================================
   Percorsi di foto e icone.
   Le chiavi (a sinistra) sono quelle usate da main.js: non rinominarle.
   Per cambiare un'immagine basta sostituire il file con lo STESSO nome.

   Regole per le foto (assets/photos):
   - formato webp, proporzioni 16:9 (es. 1600x900)
   - iPad e quaderno devono essere ORIZZONTALI (ruotale prima di esportarle)
   ========================================================================== */

const IMG = {
  // Foto
  covo: "assets/photos/covo.webp", // la camera (sfondo principale)
  libreria: "assets/photos/libreria.webp",
  cassetto1: "assets/photos/cassetto-chiuso.webp",
  cassetto2: "assets/photos/cassetto-aperto.webp",
  giradischi1: "assets/photos/giradischi-chiuso.webp",
  giradischi2: "assets/photos/giradischi-aperto.webp",
  monitor: "assets/photos/monitor.webp", // schermo verde del pc
  ipad: "assets/photos/ipad.webp", // schermo verde dell'iPad
  q1: "assets/photos/quaderno-chiuso.webp",
  q2: "assets/photos/quaderno-aperto.webp",

  // Icone dei pin e della barra di navigazione ("ic_" + nome usato in PINS)
  "ic_book-alt": "assets/icons/book.png",
  "ic_comment-dots": "assets/icons/comment.png",
  ic_turntable: "assets/icons/turntable.png",
  "ic_tablet-android_1_": "assets/icons/tablet.png",
  ic_laptop: "assets/icons/laptop.png",
  "ic_pencil-paintbrush": "assets/icons/pencil.png",

  // Altre icone
  star: "assets/icons/star.png", // la stella a 12 raggi del brand
  star0: "assets/icons/star-empty.png", // valutazione: vuota / piena / mezza
  star1: "assets/icons/star-full.png",
  starh: "assets/icons/star-half.png",
  cur: "assets/icons/cursor.png", // cursore a manina
  pen: "assets/icons/pen.png",
  eraser: "assets/icons/eraser.png",
  play: "assets/icons/play.png",
  pause: "assets/icons/pause.png",
  vol: "assets/icons/volume.png",
  mute: "assets/icons/mute.png",
  search: "assets/icons/search.png",
  folder: "assets/icons/folder.png",
  folder_open: "assets/icons/folder-open.png",
  close: "assets/icons/close.png", // chiudi finestra, fumetto e card
};

// Chiavi che sono foto (tutte le altre sono icone)
const PHOTO_KEYS = [
  "covo", "libreria", "cassetto1", "cassetto2", "giradischi1",
  "giradischi2", "monitor", "ipad", "q1", "q2",
];

// Foto che servono a ogni sezione: vengono scaricate in anticipo (vedi main.js)
const SCENE_IMAGES = {
  libreria: ["libreria"],
  giradischi: ["giradischi1", "giradischi2"],
  disegni: ["cassetto1", "cassetto2"],
  pc: ["monitor"],
  ipad: ["ipad"],
  segno: ["q1", "q2"],
};

// Sui telefoni (schermo verticale o stretto) si usano le versioni piccole "-s": pesano circa 1/3.
// La foto della camera in index.html cambia versione da sola con <picture>.
const SMALL_SCREEN = matchMedia("(max-aspect-ratio: 21/20), (max-width: 599px)").matches;
if (SMALL_SCREEN) PHOTO_KEYS.forEach((k) => (IMG[k] = IMG[k].replace(".webp", "-s.webp")));

// Versioni minuscole e sfocate delle foto (generate automaticamente): si vedono subito,
// mentre la foto vera sta ancora arrivando. Non modificarle a mano.
const LQIP = {
  "covo": "data:image/webp;base64,UklGRrQAAABXRUJQVlA4IKgAAADwBACdASogABIAPwF0rlArJyQisBgIAWAgCUAZg4aOUeDIa9Kj1TtnxAYWJWZEwgAA/trQA0I5Yvgsw/3YGTrFbjh0CXUSfGmB6qXDp4AKkR2f4+Z8W0TllItt8Ju3jkU5Vz4STu7CcLNYxtK44by2tSq65H4GNeDsfOhHgUnvKcvwRkvdthRZZCrwADhkvuio3FDbKw176Jf1Wvfi+TDVMxE78neAAAA=",
  "libreria": "data:image/webp;base64,UklGRmgAAABXRUJQVlA4IFwAAABwBACdASogABIAPwFsrU8rJiQiMAgBYCAJZQDGfCHfPY/rDTyHpmCERHA4yAD+6SjrQEYOMuE5PGeaH8OzOwB1u0quCKCPHPKwWe3Bcz/GN0oOcTTWzKc9lYoAAA==",
  "cassetto1": "data:image/webp;base64,UklGRnYAAABXRUJQVlA4IGoAAAAwBACdASogABIAPvVoqE6qpiyiMAwBkB6JZQDI1CGrBxyWwL7fyHWS9gAA/u6XmwvdyeDEDni9ZMrkCoPEhKPeGDJ+U9/cEexHna2kRC5zjE+IUwLIGWO/CBCnkr3Pe0jL9uaqF+U9wAAA",
  "cassetto2": "data:image/webp;base64,UklGRpAAAABXRUJQVlA4IIQAAACwBACdASogABIAPwFys1GrJqSiqAqpYCAJZQDGQDX3H26AbCJR1KxJEwVdE+7gAP70OhK6kDVyBPDt5wO99HW7BMUptAMfkluL+PURdZogvLzeF5NCsugfemilMVdciHiydTMiO6Jv7OeFX7vHETDJG5IfqojkBX9cRfKc6sS1gNESwAA=",
  "giradischi1": "data:image/webp;base64,UklGRqAAAABXRUJQVlA4IJQAAADQBACdASogABIAPwFusFErJiSisBgIAWAgCWUAzjgyviirBBcXXqBUDbTWTcNRYAD+gU9BWWx7x2p71xTRUDdWeIhjIcrh6SCTC1wlnUBVP/rf1qMGGtpsvexK4e4gVZ4JEIsSfa6l03jPDzZOtb5207ENNmzFgVmlRv+xlWxtAg3QKIota2Urh+8VfQiZEivjAAAA",
  "giradischi2": "data:image/webp;base64,UklGRpgAAABXRUJQVlA4IIwAAACwBACdASogABIAPwFytFGrJqUiqAqpYCAJZQDLpDNCOWaukUfGWh4iHsFlM7/AAP46rjGWVFO0dMDHau7pA1AMYT2HP656IxJCyWeOAQPPOQnl9fDFYWwUAyqbYM/BefnJ2jom1e0U5u4+4jrMATeRXmP9SPnQz02vJTAlUFbanGy7ZZOFTCSvjQAAAA==",
  "monitor": "data:image/webp;base64,UklGRo4AAABXRUJQVlA4IIIAAAAwBQCdASogABIAPwFoqk8rJaOiMAgBYCAJZgC38Y280ArqK8KOXps24Pr28hoYyTwUwAD+6/AaPu6rtcZ0lqb1p2ZIpPHftvsTIVHy+AMNQJUEXjCHmHYzymgRW1d4Kp8qct9qaw68Rq+1fGbaLQVSOEE73hYMN/CrBmS/COBXEqAA",
  "ipad": "data:image/webp;base64,UklGRooAAABXRUJQVlA4IH4AAABwBACdASogABIAPvVoqU6qpiQiMAwBUB6JbACdAB5vgcaU/pJyLsB5D25wAAD+8rSG/evR9atHWGkFMCrA48nB449pWSmkkt7o/RwKK/ar8EJvTtJb18Tup95L5FkiEBtPl9aXdLMlvhXr1jv+tvw3mNbiuHdlFUhdIVrAAAA=",
  "q1": "data:image/webp;base64,UklGRoYAAABXRUJQVlA4IHoAAABwBACdASogABIAPwFsrE6rJiQiMAgBYCAJQBTig3QQTlTkrloC84I/wNGsIAD+7p9bd2zv/Leo25K3Tdukgd00dVKv3LJQZzXs98wr4elAa4ZzIOBVKvLXRr6Uveqi3f24OOmEQRdqougkolTJnN9mQ5EOpe9d8MAAAA==",
  "q2": "data:image/webp;base64,UklGRnwAAABXRUJQVlA4IHAAAACQBACdASogABIAPwFqrU6rJiQiMAgBYCAJQBYdgxOQCw7OcxRyg9z0Y2hFrAAA/vDfEagICzbLu36OMHylSBuymrEssvTZ0wnLbbOMESeo9/bDDqTLWw80gp7U1O11qzjjHcWpP3W2l4MAxJYmAAAA"
};
