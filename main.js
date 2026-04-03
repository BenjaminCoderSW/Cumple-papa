/**
 * main.js
 * Orquestador principal: configuración, máquina de estados y eventos.
 * Toda la lógica de animación vive en animations.js y typewriter.js.
 */

/* ============================================================
   CONFIGURACIÓN — edita aquí el mensaje y el nombre
============================================================ */
const CONFIG = {
  birthdayName: 'Papá',

  birthdayMessage:
    'Feliz cumpleaños, papiya!!! 🎉\n' +
    'Muchas gracias por todo.\n\n' +
    'Gracias por cada consejo, cada abrazo y cada lección que me has dado.\n' +
    'Gracias por enseñarme a ser responsable, admirable y cariñoso.\n\n' +
    'Eres mi mayor inspiración y mi mejor amigo, mucho de lo que soy es gracias a ti.\n\n' +
    '¡Feliz cumpleaños papá! Que este año te traiga todo lo que mereces:\n' +
    'salud, alegría y mucho amor. Te quiero mucho, papá ❤️',

  // Timing entre escenas (ms)
  delays: {
    formAfterExplode:   1800,
    ambientAfterForm:   2500,
    letterAfterAmbient: 3200,
  },
};

/* ============================================================
   MÁQUINA DE ESTADOS
============================================================ */
const STATES = {
  IDLE:      'idle',
  EXPLODING: 'exploding',
  FORMING:   'forming',
  AMBIENT:   'ambient',
  LETTER:    'letter',
};

let currentState = null;

function setState(newState) {
  currentState = newState;
  document.body.className = `state-${newState}`;
}

/* ============================================================
   DETECCIÓN DE CAPACIDAD DEL DISPOSITIVO
============================================================ */
function getParticleCounts() {
  const cores = navigator.hardwareConcurrency || 2;
  if (cores <= 2) return { confetti: 20, balloons: 5, bgBalloons: 6,  ambientConfetti: 10 };
  if (cores <= 4) return { confetti: 30, balloons: 6, bgBalloons: 8,  ambientConfetti: 14 };
  return            { confetti: 40, balloons: 8, bgBalloons: 12, ambientConfetti: 20 };
}

/* ============================================================
   EVENTOS DE INTERACCIÓN
============================================================ */
let cakeContainer;

function handleInteraction(e) {
  if (currentState !== STATES.IDLE) return;

  e.preventDefault();

  // Sonido de explosión del pastel
  Sounds.playCakePop();

  // Pre-autorizar autoplay de YouTube dentro del gesto del usuario
  // (los browsers bloquean playVideo() si se llama desde un setTimeout lejano)
  Sounds.primeYouTube();

  // Coordenadas del centro del pastel en el viewport
  const cakeSvg = document.getElementById('cake-svg');
  const rect    = cakeSvg.getBoundingClientRect();
  const cx      = rect.left + rect.width  / 2;
  const cy      = rect.top  + rect.height / 2;

  runExplosionSequence(cx, cy);
}

function attachInteractionListeners() {
  cakeContainer = document.getElementById('cake-container');
  cakeContainer.addEventListener('click',    handleInteraction);
  cakeContainer.addEventListener('touchend', handleInteraction, { passive: false });

  // Soporte para teclado (Enter/Space activan el botón)
  cakeContainer.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') handleInteraction(e);
  });
}

function detachInteractionListeners() {
  if (!cakeContainer) return;
  cakeContainer.removeEventListener('click',    handleInteraction);
  cakeContainer.removeEventListener('touchend', handleInteraction);
}

/* ============================================================
   FLUJO PRINCIPAL DE ESCENAS
============================================================ */
function runExplosionSequence(cx, cy) {
  setState(STATES.EXPLODING);
  detachInteractionListeners();

  // ESCENA 2: Explosión
  Animations.triggerExplosion(cx, cy);

  // ESCENA 3: Formación del corazón
  setTimeout(() => {
    setState(STATES.FORMING);
    Animations.triggerFormation();
  }, CONFIG.delays.formAfterExplode);

  // ESCENA 4: Animaciones ambientales
  const ambientStart = CONFIG.delays.formAfterExplode + CONFIG.delays.ambientAfterForm;
  setTimeout(() => {
    setState(STATES.AMBIENT);
    Animations.triggerAmbient();
  }, ambientStart);

  // ESCENA 5: Carta
  const letterStart = ambientStart + CONFIG.delays.letterAfterAmbient;
  setTimeout(() => {
    setState(STATES.LETTER);

    Animations.triggerLetterDecorations();
    Animations.triggerLetter(() => {
      // Callback: el sobre ya está abierto y la carta visible → iniciar typewriter
      const textEl = document.getElementById('card-text');
      Typewriter.write(textEl, CONFIG.birthdayMessage, {
        charDelay:   42,
        commaPause:  180,
        periodPause: 320,
        onChar:      () => Sounds.playTypeKey(),
        onComplete:  () => {
          Animations.revealSignature();
          // Las Mañanitas de Cepillín suenan al terminar la carta
          Sounds.playManyanitas();
        },
      });
    });

  }, letterStart);
}

/* ============================================================
   OPTIMIZACIONES GLOBALES DE GSAP
============================================================ */
function setupGsapOptimizations() {
  gsap.ticker.fps(60);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) gsap.globalTimeline.pause();
    else                 gsap.globalTimeline.resume();
  });
}

/* ============================================================
   INICIALIZACIÓN
============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  setupGsapOptimizations();

  // Inicializar sistema de sonido (carga YouTube API en segundo plano)
  Sounds.init();

  // Crear pools de partículas y globos según capacidad del dispositivo
  const counts = getParticleCounts();
  Animations.initPools(counts);

  // Estado inicial
  setState(STATES.IDLE);
  Animations.initIdle();

  // Escuchar interacciones (click / touch)
  attachInteractionListeners();
});
