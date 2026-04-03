/**
 * sounds.js
 * Sistema de audio de la experiencia de cumpleaños.
 *
 * Sonidos sintéticos via Web Audio API (sin archivos externos):
 *   - Explosión del pastel: "POP" + retumbo grave + destellos
 *   - Teclas de typewriter: click mecánico sutil por carácter
 *
 * Música via YouTube IFrame API:
 *   - Las Mañanitas de Cepillín (al terminar la carta)
 *   - Botón flotante para pausar/reanudar
 */

window.Sounds = (function () {

  /* ----------------------------------------------------------
     ESTADO INTERNO
  ---------------------------------------------------------- */
  let _ctx         = null;   // AudioContext
  let _ytPlayer    = null;   // Instancia YT.Player
  let _ytReady     = false;  // API lista
  let _ytPrimed    = false;  // permiso de autoplay concedido por el browser
  let _musicOn     = false;  // música reproduciéndose
  let _musicBtn    = null;   // botón flotante de control

  /* ----------------------------------------------------------
     WEB AUDIO — utilidades
  ---------------------------------------------------------- */

  /** Obtiene (o crea) el AudioContext, reanudándolo si estaba suspendido. */
  function _ctx_get() {
    if (!_ctx) {
      _ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (_ctx.state === 'suspended') _ctx.resume();
    return _ctx;
  }

  /** Crea un buffer de ruido blanco con envolvente de decaimiento exponencial. */
  function _noiseBuffer(ac, durationSec, decayExp) {
    const len  = Math.floor(ac.sampleRate * durationSec);
    const buf  = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decayExp);
    }
    return buf;
  }

  /* ----------------------------------------------------------
     SONIDO 1: EXPLOSIÓN DEL PASTEL
     Capas:
       a) Burst de ruido filtrado (cañón de confetti / POP)
       b) Retumbo grave (oscilador que baja de frecuencia)
       c) Destellos agudos (4 tonos escalonados)
  ---------------------------------------------------------- */
  function playCakePop() {
    const ac  = _ctx_get();
    const now = ac.currentTime;

    /* --- a) Burst de ruido --- */
    const noiseNode = ac.createBufferSource();
    noiseNode.buffer = _noiseBuffer(ac, 0.4, 1.6);

    const bp = ac.createBiquadFilter();
    bp.type            = 'bandpass';
    bp.frequency.value = 850;
    bp.Q.value         = 0.7;

    const noiseGain = ac.createGain();
    noiseGain.gain.setValueAtTime(1.1, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noiseNode.connect(bp);
    bp.connect(noiseGain);
    noiseGain.connect(ac.destination);
    noiseNode.start(now);

    /* --- b) Retumbo grave --- */
    const boom     = ac.createOscillator();
    const boomGain = ac.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(160, now);
    boom.frequency.exponentialRampToValueAtTime(30, now + 0.22);
    boomGain.gain.setValueAtTime(0.75, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    boom.connect(boomGain);
    boomGain.connect(ac.destination);
    boom.start(now);
    boom.stop(now + 0.28);

    /* --- c) Destellos agudos (4 tonos) --- */
    [1100, 1700, 2300, 1500].forEach(function (freq, i) {
      const t  = now + i * 0.045;
      const s  = ac.createOscillator();
      const sg = ac.createGain();
      s.type          = 'sine';
      s.frequency.value = freq;
      sg.gain.setValueAtTime(0, t);
      sg.gain.linearRampToValueAtTime(0.11, t + 0.018);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      s.connect(sg);
      sg.connect(ac.destination);
      s.start(t);
      s.stop(t + 0.16);
    });
  }

  /* ----------------------------------------------------------
     SONIDO 2: CLICK DE TECLA MECÁNICA (typewriter)
     Ruido blanco muy corto, filtrado como highpass → suena
     a tecla de máquina de escribir mecánica.
  ---------------------------------------------------------- */
  function playTypeKey() {
    const ac  = _ctx_get();
    const now = ac.currentTime;

    const src = ac.createBufferSource();
    src.buffer = _noiseBuffer(ac, 0.026, 2.2);

    const hp = ac.createBiquadFilter();
    hp.type            = 'highpass';
    hp.frequency.value = 1600;

    const gain = ac.createGain();
    gain.gain.value = 0.13;

    src.connect(hp);
    hp.connect(gain);
    gain.connect(ac.destination);
    src.start(now);
  }

  /* ----------------------------------------------------------
     YOUTUBE IFRAME API — Las Mañanitas de Cepillín
  ---------------------------------------------------------- */

  /** Crea el div invisible donde vive el iframe de YouTube. */
  function _createYtContainer() {
    const wrap = document.createElement('div');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = [
      'position:fixed',
      'width:1px',
      'height:1px',
      'bottom:0',
      'left:0',
      'opacity:0.01',        // > 0 para que algunos navegadores no lo bloqueen
      'pointer-events:none',
      'overflow:hidden',
      'z-index:-1',
    ].join(';');

    const playerDiv = document.createElement('div');
    playerDiv.id = 'yt-player';
    wrap.appendChild(playerDiv);
    document.body.appendChild(wrap);
  }

  /** Inicializa el reproductor YT una vez que la API esté lista. */
  function _initYtPlayer() {
    // 'origin' no puede ser "null" (lo que devuelve location.origin en file://)
    // — omitirlo cuando se sirve localmente es suficiente.
    const origin = (location.protocol === 'file:') ? undefined : location.origin;

    const playerVars = {
      autoplay:    0,
      controls:    0,
      disablekb:   1,
      fs:          0,
      rel:         0,
      playsinline: 1,
      enablejsapi: 1,
    };
    if (origin) playerVars.origin = origin;

    _ytPlayer = new YT.Player('yt-player', {
      height:    '1',
      width:     '1',
      videoId:   '0y_hi4Wk1pM',   // Las Mañanitas — Cepillín
      playerVars: playerVars,
      events: {
        onReady: function () { _ytReady = true; },
        // Si el browser cancela el autoplay silencioso del prime,
        // onStateChange permite detectarlo y seguir adelante.
        onStateChange: function (e) {
          // YT.PlayerState.PLAYING = 1
          if (e.data === 1 && _musicOn) {
            if (_musicBtn) {
              _musicBtn.style.display = 'flex';
              _musicBtn.classList.add('playing');
            }
          }
        },
      },
    });
  }

  /** Crea el botón flotante de control de música. */
  function _createMusicButton() {
    const btn = document.createElement('button');
    btn.id = 'music-btn';
    btn.setAttribute('aria-label', 'Pausar música');
    btn.setAttribute('title', 'Las Mañanitas — Cepillín');
    btn.innerHTML = '<span class="music-icon">♪</span>';
    btn.style.display = 'none';
    document.body.appendChild(btn);

    btn.addEventListener('click', function () {
      if (_musicOn) {
        _ytPlayer.pauseVideo();
        _musicOn = false;
        btn.classList.remove('playing');
        btn.setAttribute('aria-label', 'Reanudar música');
      } else {
        _ytPlayer.playVideo();
        _musicOn = true;
        btn.classList.add('playing');
        btn.setAttribute('aria-label', 'Pausar música');
      }
    });

    return btn;
  }

  /* ----------------------------------------------------------
     API PÚBLICA
  ---------------------------------------------------------- */

  /**
   * Debe llamarse DENTRO del handler de clic del usuario (gesto directo).
   * Hace un play+pause silencioso para que el browser conceda el permiso
   * de autoplay al iframe de YouTube — sin esto, playVideo() falla cuando
   * se llama desde un setTimeout lejano al gesto original.
   */
  function primeYouTube() {
    if (_ytPrimed || !_ytReady || !_ytPlayer) return;
    _ytPrimed = true;
    _ytPlayer.mute();
    _ytPlayer.playVideo();
    setTimeout(function () {
      _ytPlayer.pauseVideo();
      _ytPlayer.unMute();
      _ytPlayer.seekTo(0);
    }, 300);
  }

  /**
   * Llama init() ANTES del primer gesto del usuario para que
   * la API de YouTube tenga tiempo de cargar.
   */
  function init() {
    // Cargar YouTube IFrame API
    const tag  = document.createElement('script');
    tag.src    = 'https://www.youtube.com/iframe_api';
    tag.async  = true;
    document.head.appendChild(tag);

    // El callback global que YouTube invoca cuando está listo
    window.onYouTubeIframeAPIReady = _initYtPlayer;

    _createYtContainer();
    _musicBtn = _createMusicButton();
  }

  /**
   * Reproduce Las Mañanitas y muestra el botón de control.
   * Si el autoplay falla (restricción del browser), el botón flotante
   * actúa como fallback visible para que el usuario lo toque.
   */
  function playManyanitas() {
    if (!_ytReady || !_ytPlayer) {
      // API aún cargando — reintenta hasta que esté lista
      setTimeout(playManyanitas, 600);
      return;
    }

    _musicOn = true;
    _ytPlayer.seekTo(0);

    // Intentar reproducción automática
    try {
      _ytPlayer.playVideo();
    } catch (e) {
      // Si falla, el botón flotante le pedirá al usuario que toque
    }

    // Mostrar botón flotante con animación de entrada
    _musicBtn.style.display = 'flex';
    _musicBtn.classList.add('playing');

    if (window.gsap) {
      gsap.fromTo(_musicBtn,
        { opacity: 0, scale: 0.4, y: 20 },
        { opacity: 1, scale: 1, y: 0, duration: 0.55, ease: 'back.out(1.7)' }
      );
    } else {
      _musicBtn.style.opacity = '1';
    }

    // Verificar 1.5 seg después si la música realmente empezó a sonar.
    // Si no, agrandar el botón para que el usuario lo note y lo toque.
    setTimeout(function () {
      if (!_ytPlayer) return;
      const state = _ytPlayer.getPlayerState();
      // YT.PlayerState.PLAYING = 1
      if (state !== 1) {
        _showFallbackPrompt();
      }
    }, 1500);
  }

  /**
   * Si el autoplay fue bloqueado, convierte el botón flotante en un
   * banner más visible que invita al usuario a tocar para escuchar.
   */
  function _showFallbackPrompt() {
    if (!_musicBtn) return;
    _musicBtn.setAttribute('title', '¡Toca para escuchar Las Mañanitas! ♪');
    _musicBtn.setAttribute('aria-label', 'Toca para escuchar Las Mañanitas');

    // Agrandar temporalmente para llamar la atención
    if (window.gsap) {
      gsap.to(_musicBtn, {
        scale: 1.35,
        duration: 0.4,
        ease: 'back.out(2)',
        yoyo: true,
        repeat: 3,
      });
    }
  }

  /** Detiene todo el audio. */
  function stopAll() {
    if (_ytPlayer && _ytReady) _ytPlayer.stopVideo();
    if (_ctx) { _ctx.close(); _ctx = null; }
    _musicOn = false;
  }

  return {
    init,
    primeYouTube,
    playCakePop,
    playTypeKey,
    playManyanitas,
    stopAll,
  };

})();
