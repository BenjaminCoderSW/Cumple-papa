/**
 * animations.js
 * Motor de animaciones GSAP para la experiencia de cumpleaños.
 * Expone window.Animations con métodos por escena.
 */

gsap.registerPlugin(MotionPathPlugin);

window.Animations = (function () {

  /* ----------------------------------------------------------
     CONFIGURACIÓN INTERNA
  ---------------------------------------------------------- */
  const COLORS_CONFETTI = [
    '#C9A84C', '#E8C96D', '#F5ECD7', '#FFFFFF',
    '#4A6FA5', '#D4AF37', '#F0DFA0'
  ];

  const COLORS_BALLOON = [
    '#C9A84C', '#4A6FA5', '#E8C96D', '#1A2744',
    '#D4AF37', '#243358', '#F5ECD7', '#2E4070'
  ];

  // Conteos (escalados por capacidad del dispositivo en main.js)
  let COUNTS = { confetti: 40, balloons: 8, bgBalloons: 12, ambientConfetti: 20 };

  // Referencias a elementos
  let particles   = [];
  let balloons    = [];
  let bgBalloons  = [];
  let ambientConf = [];

  // Tweens en loop para poder matarlos si hace falta
  let _ambientTweens = [];
  let _idleTimeline  = null;

  /* ----------------------------------------------------------
     UTILIDADES
  ---------------------------------------------------------- */
  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
  }

  function pickColor(palette) {
    return palette[randInt(0, palette.length - 1)];
  }

  /**
   * Calcula coordenadas de pantalla para la forma de corazón paramétrico.
   * x(t) = 16·sin³(t)
   * y(t) = −(13·cos(t) − 5·cos(2t) − 2·cos(3t) − cos(4t))
   */
  function getHeartCoordinates(count, scale, cx, cy) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const t  = (i / count) * Math.PI * 2;
      const rx = 16 * Math.pow(Math.sin(t), 3);
      const ry = -(13 * Math.cos(t)
                 -  5 * Math.cos(2 * t)
                 -  2 * Math.cos(3 * t)
                 -      Math.cos(4 * t));
      pts.push({
        x: cx + rx * scale + rand(-3, 3),
        y: cy + ry * scale + rand(-3, 3),
      });
    }
    return pts;
  }

  /**
   * Posición radial desde un centro dado.
   */
  function radialPos(angle, distance, cx, cy) {
    return {
      x: cx + Math.cos(angle) * distance,
      y: cy + Math.sin(angle) * distance,
    };
  }

  /* ----------------------------------------------------------
     CREACIÓN DE ELEMENTOS DOM
  ---------------------------------------------------------- */
  function createParticle(index) {
    const el    = document.createElement('div');
    const roll  = Math.random();
    let shapeClass, w, h;

    if (roll < 0.60) {
      shapeClass = 'shape-rect';
      w = rand(6, 10); h = rand(3, 5);
    } else if (roll < 0.85) {
      shapeClass = 'shape-circle';
      w = rand(5, 9); h = w;
    } else {
      shapeClass = 'shape-strip';
      w = rand(8, 13); h = rand(2, 3);
    }

    el.className = `particle ${shapeClass}`;
    el.style.width  = w + 'px';
    el.style.height = h + 'px';
    el.style.background = pickColor(COLORS_CONFETTI);
    el.style.position = 'fixed';
    el.style.top  = '0';
    el.style.left = '0';

    document.getElementById('particle-field').appendChild(el);
    return el;
  }

  function createBalloon(index) {
    const color = COLORS_BALLOON[index % COLORS_BALLOON.length];
    const el    = document.createElement('div');
    el.className = 'balloon';
    el.style.position = 'fixed';
    el.style.top  = '0';
    el.style.left = '0';

    el.innerHTML = `
      <div class="balloon-body" style="background:${color};">
        <div class="balloon-shine"></div>
      </div>
      <div class="balloon-string"></div>
    `;

    document.getElementById('balloon-field').appendChild(el);
    return el;
  }

  function createBgBalloon(index) {
    const color = COLORS_BALLOON[index % COLORS_BALLOON.length];
    const el    = document.createElement('div');
    el.className = 'bg-balloon';

    el.innerHTML = `
      <div class="bg-balloon-body" style="background:${color};"></div>
      <div class="bg-balloon-string"></div>
    `;

    document.getElementById('bg-balloon-field').appendChild(el);
    return el;
  }

  function createAmbientConfetti(index) {
    const el   = document.createElement('div');
    const roll = Math.random();
    let w, h;

    if (roll < 0.6)       { w = rand(5, 9);  h = rand(3, 5); }
    else if (roll < 0.85) { w = rand(5, 8);  h = w; }
    else                  { w = rand(8, 12); h = rand(2, 3); }

    el.className = 'ambient-confetti';
    el.style.width  = w + 'px';
    el.style.height = h + 'px';
    el.style.background = pickColor(COLORS_CONFETTI);
    el.style.borderRadius = roll < 0.85 ? '50%' : '1px';
    el.style.position = 'fixed';
    el.style.top  = '0';
    el.style.left = '0';

    document.getElementById('ambient-confetti-field').appendChild(el);
    return el;
  }

  /* ----------------------------------------------------------
     API PÚBLICA — inicialización de pools
  ---------------------------------------------------------- */
  function initPools(counts) {
    if (counts) COUNTS = Object.assign(COUNTS, counts);

    for (let i = 0; i < COUNTS.confetti; i++)        particles.push(createParticle(i));
    for (let i = 0; i < COUNTS.balloons; i++)         balloons.push(createBalloon(i));
    for (let i = 0; i < COUNTS.bgBalloons; i++)       bgBalloons.push(createBgBalloon(i));
    for (let i = 0; i < COUNTS.ambientConfetti; i++)  ambientConf.push(createAmbientConfetti(i));
  }

  /* ----------------------------------------------------------
     ESCENA 1: IDLE
  ---------------------------------------------------------- */
  function initIdle() {
    const cake   = document.getElementById('cake-svg');
    const prompt = document.getElementById('click-prompt');

    gsap.set(cake,   { opacity: 0, scale: 1 });
    gsap.set(prompt, { opacity: 0, y: 0 });

    _idleTimeline = gsap.timeline();

    // Pastel: fade in
    _idleTimeline.to(cake, {
      opacity: 1,
      duration: 1.2,
      ease: 'power2.out',
    });

    // Pastel: respiración continua
    _idleTimeline.to(cake, {
      scale: 1.04,
      duration: 1.2,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    }, '+=0');

    // Prompt: fade in + float
    _idleTimeline.to(prompt, {
      opacity: 1,
      duration: 0.8,
      ease: 'power2.out',
    }, 1.4);

    _idleTimeline.to(prompt, {
      y: -7,
      duration: 1.8,
      ease: 'sine.inOut',
      yoyo: true,
      repeat: -1,
    }, 1.4);
  }

  /* ----------------------------------------------------------
     ESCENA 2: EXPLODING
  ---------------------------------------------------------- */
  function triggerExplosion(cx, cy) {
    if (_idleTimeline) _idleTimeline.kill();

    const cake    = document.getElementById('cake-svg');
    const flash   = document.getElementById('flash-overlay');
    const vw      = window.innerWidth;
    const vh      = window.innerHeight;
    const maxDist = Math.min(vw, vh) * 0.40;

    const tl = gsap.timeline();

    // Wind-up del pastel
    tl.to(cake, { scale: 1.15, duration: 0.15, ease: 'power3.in' });

    // Vanish del pastel
    tl.to(cake, { scale: 0, opacity: 0, duration: 0.25, ease: 'power4.out' });

    // Flash overlay
    tl.fromTo(flash,
      { opacity: 0 },
      { opacity: 0.3, duration: 0.15, ease: 'power2.out', yoyo: true, repeat: 1 },
      '<'
    );

    // Partículas: spawn desde el centro del pastel
    particles.forEach((p, i) => {
      const angle    = rand(0, Math.PI * 2);
      const distance = rand(80, maxDist);
      const target   = radialPos(angle, distance, cx, cy);

      gsap.set(p, { x: cx, y: cy, scale: 0, opacity: 0, rotation: 0 });

      tl.to(p, {
        x:        target.x,
        y:        target.y,
        scale:    rand(0.8, 1.4),
        opacity:  1,
        rotation: rand(-360, 360),
        duration: rand(0.6, 0.9),
        ease:     'power3.out',
      }, 0.15 + i * 0.018);
    });

    // Globos: spawn desde el centro, dispersión radial
    balloons.forEach((b, i) => {
      const angle    = (i / COUNTS.balloons) * Math.PI * 2;
      const distance = rand(maxDist * 0.5, maxDist * 0.85);
      const target   = radialPos(angle, distance, cx, cy);

      gsap.set(b, { x: cx, y: cy, scale: 0, opacity: 0 });

      tl.to(b, {
        x:       target.x,
        y:       target.y,
        scale:   1,
        opacity: 1,
        duration: 0.9,
        ease:    'back.out(1.4)',
      }, 0.35 + i * 0.055);
    });
  }

  /* ----------------------------------------------------------
     ESCENA 3: FORMING
  ---------------------------------------------------------- */
  function triggerFormation() {
    const vw    = window.innerWidth;
    const vh    = window.innerHeight;
    const scale = (vw * 0.60) / 34;
    const cx    = vw / 2;
    const cy    = vh * 0.42;

    const heartPts    = getHeartCoordinates(COUNTS.confetti, scale, cx, cy);
    const balloonAngles = [0, Math.PI/4, Math.PI/2, 3*Math.PI/4,
                           Math.PI, 5*Math.PI/4, 3*Math.PI/2, 7*Math.PI/4];

    const tl = gsap.timeline();

    // Partículas → posiciones del corazón
    particles.forEach((p, i) => {
      tl.to(p, {
        x:        heartPts[i].x,
        y:        heartPts[i].y,
        rotation: 0,
        duration: rand(0.9, 1.1),
        ease:     'power2.inOut',
        onComplete: () => { p.style.willChange = 'auto'; },
      }, i * 0.032);
    });

    // Globos → posiciones del corazón
    balloons.forEach((b, i) => {
      const t   = balloonAngles[i % balloonAngles.length];
      const rx  = 16 * Math.pow(Math.sin(t), 3);
      const ry  = -(13 * Math.cos(t) - 5 * Math.cos(2*t) - 2 * Math.cos(3*t) - Math.cos(4*t));
      const tx  = cx + rx * scale;
      const ty  = cy + ry * scale;

      tl.to(b, {
        x:       tx,
        y:       ty,
        duration: 1.2,
        ease:    'power2.inOut',
        onComplete: () => { b.style.willChange = 'auto'; },
      }, i * 0.04);
    });

    // Trazado SVG del corazón aparece
    const heartPath = document.getElementById('heart-path');
    const heartSvg  = document.getElementById('heart-svg');
    const totalLen  = 1000; // aprox. longitud del path

    gsap.set(heartSvg,  { opacity: 1 });
    gsap.set(heartPath, { strokeDashoffset: totalLen });

    tl.to(heartPath, {
      strokeDashoffset: 0,
      duration: 1.0,
      ease: 'power2.inOut',
    }, 0.2);

    // Pulso del corazón al terminar la formación
    tl.to([...particles, ...balloons, heartSvg], {
      scale:    1.05,
      duration: 0.4,
      ease:     'sine.inOut',
      yoyo:     true,
      repeat:   3,
    }, '+=0.3');
  }

  /* ----------------------------------------------------------
     ESCENA 4: AMBIENT
  ---------------------------------------------------------- */
  function triggerAmbient() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Globos de fondo flotando hacia arriba
    bgBalloons.forEach((b, i) => {
      const startX = rand(vw * 0.05, vw * 0.95);
      const dur    = rand(4, 7.5);

      gsap.set(b, { x: startX, y: vh + 60, opacity: rand(0.35, 0.7) });

      // Movimiento vertical
      const tweenY = gsap.to(b, {
        y:        -130,
        duration: dur,
        delay:    i * 0.35,
        ease:     'none',
        repeat:   -1,
        onRepeat: function () {
          gsap.set(b, { x: rand(vw * 0.05, vw * 0.95), y: vh + 60, opacity: rand(0.35, 0.7) });
        },
      });

      // Movimiento horizontal senoidal (yoyo)
      const drift = rand(-55, 55);
      const tweenX = gsap.to(b, {
        x:        startX + drift,
        duration: dur * 0.45,
        ease:     'sine.inOut',
        yoyo:     true,
        repeat:   -1,
      });

      _ambientTweens.push(tweenY, tweenX);
    });

    // Confetti ambiental cayendo
    ambientConf.forEach((c, i) => {
      const startX = rand(0, vw);
      const dur    = rand(3, 5.5);

      gsap.set(c, { x: startX, y: -20, rotation: rand(-45, 45), opacity: rand(0.5, 0.8) });

      const tween = gsap.to(c, {
        y:         vh + 20,
        x:         startX + rand(-60, 60),
        rotation:  `+=${rand(180, 540)}`,
        duration:  dur,
        delay:     i * 0.28,
        ease:      'none',
        repeat:    -1,
        onRepeat: function () {
          gsap.set(c, {
            x:       rand(0, vw),
            y:       -20,
            opacity: rand(0.5, 0.8),
          });
        },
      });

      _ambientTweens.push(tween);
    });
  }

  /* ----------------------------------------------------------
     ESCENA 5: LETTER
  ---------------------------------------------------------- */
  function triggerLetter(onTypewriterStart) {
    const envelope = document.getElementById('envelope-container');
    const lid      = document.getElementById('envelope-lid');
    const card     = document.getElementById('card');

    gsap.set(envelope, { y: 130, opacity: 0 });
    gsap.set(card,     { opacity: 0, y: 40 });

    const tl = gsap.timeline();

    // Sobre sube desde abajo
    tl.to(envelope, {
      y:       0,
      opacity: 1,
      duration: 0.7,
      ease:    'back.out(1.7)',
    });

    // Tapa del sobre se abre
    tl.to(lid, {
      rotateX:  -180,
      duration:  0.5,
      ease:     'power2.inOut',
    }, '+=0.1');

    // Carta emerge
    tl.to(card, {
      opacity:  1,
      y:        -10,
      duration:  0.6,
      ease:     'power2.out',
    }, '-=0.1');

    // Iniciar typewriter después de que la carta aparece
    tl.call(() => {
      if (typeof onTypewriterStart === 'function') {
        onTypewriterStart();
      }
    }, [], '+=0.3');
  }

  /* ----------------------------------------------------------
     ESCENA 5b: DECORACIONES LATERALES DE LA CARTA
     Globos flotantes, confetti y cohetes/fuegos artificiales
     en las zonas izquierda y derecha de la tarjeta.
  ---------------------------------------------------------- */
  function triggerLetterDecorations() {
    const field = document.getElementById('letter-side-deco');
    const vw    = window.innerWidth;
    const vh    = window.innerHeight;

    // Zona lateral: ancho relativo al viewport (aprox 16vw, máx 120px)
    const zoneW = Math.min(vw * 0.16, 120);

    const BURST_COLORS = ['#C9A84C', '#E8C96D', '#FFFFFF', '#F5ECD7', '#4A6FA5', '#FFD166', '#D4AF37'];

    /* ---- Utilidad: posición X aleatoria dentro de una zona lateral ---- */
    function sideX(side) {
      return side === 'left'
        ? rand(zoneW * 0.08, zoneW * 0.88)
        : rand(vw - zoneW * 0.88, vw - zoneW * 0.08);
    }

    /* ================================================
       GLOBOS LATERALES
    ================================================ */
    function spawnSideBalloon(side, delayMs) {
      const color  = pickColor(COLORS_BALLOON);
      const size   = rand(26, 40);
      const el     = document.createElement('div');
      el.style.cssText = 'position:fixed;pointer-events:none;will-change:transform,opacity;';
      el.innerHTML =
        `<div style="width:${size}px;height:${size * 1.25}px;` +
        `background:${color};border-radius:50% 50% 50% 50%/60% 60% 40% 40%;` +
        `opacity:0.82;position:relative;">` +
        `<div style="position:absolute;top:16%;left:20%;width:28%;height:20%;` +
        `background:rgba(255,255,255,0.38);border-radius:50%;transform:rotate(-20deg);"></div>` +
        `</div>` +
        `<div style="width:1px;height:18px;background:rgba(245,236,215,0.45);margin:0 auto;"></div>`;
      field.appendChild(el);

      const startX = sideX(side);
      const dur    = rand(4.5, 7.5);

      gsap.set(el, { x: startX, y: vh + 55, opacity: 0 });

      setTimeout(function () {
        gsap.to(el, { opacity: rand(0.65, 0.9), duration: 0.6 });
        // Subida vertical en loop
        gsap.to(el, {
          y:      -110,
          duration: dur,
          ease:   'none',
          repeat: -1,
          onRepeat: function () {
            gsap.set(el, { x: sideX(side), y: vh + 55, opacity: rand(0.65, 0.9) });
          },
        });
        // Balanceo horizontal suave
        gsap.to(el, {
          x:        startX + rand(-18, 18),
          duration: dur * 0.42,
          ease:     'sine.inOut',
          yoyo:     true,
          repeat:   -1,
        });
      }, delayMs);
    }

    // 3 globos por lado, escalonados
    [0, 1400, 2800].forEach(function (delay, i) {
      spawnSideBalloon('left',  delay);
      spawnSideBalloon('right', delay + 700);
    });

    /* ================================================
       CONFETTI LATERAL
    ================================================ */
    function spawnSideConfetti(side, delayMs) {
      const w  = rand(5, 10);
      const h  = rand(3, 6);
      const el = document.createElement('div');
      el.style.cssText =
        `position:fixed;width:${w}px;height:${h}px;` +
        `background:${pickColor(COLORS_CONFETTI)};` +
        `border-radius:1px;pointer-events:none;will-change:transform,opacity;`;
      field.appendChild(el);

      function fall() {
        const x = sideX(side);
        gsap.set(el, { x: x, y: -15, rotation: rand(-45, 45), opacity: rand(0.65, 0.95) });
        gsap.to(el, {
          y:        vh + 20,
          x:        x + rand(-28, 28),
          rotation: `+=${rand(160, 400)}`,
          duration: rand(2.8, 5),
          ease:     'none',
          onComplete: fall,
        });
      }

      setTimeout(fall, delayMs);
    }

    // 7 confettis por lado
    for (var ci = 0; ci < 7; ci++) {
      spawnSideConfetti('left',  rand(0, 1800));
      spawnSideConfetti('right', rand(0, 1800));
    }

    /* ================================================
       COHETES / FUEGOS ARTIFICIALES
    ================================================ */
    function launchFirework(side) {
      var x      = sideX(side);
      var startY = vh * rand(0.72, 0.90);
      var endY   = vh * rand(0.08, 0.30);

      // Estela del cohete
      var rocket = document.createElement('div');
      rocket.style.cssText =
        'position:fixed;width:3px;height:16px;border-radius:2px 2px 0 0;' +
        'pointer-events:none;will-change:transform,opacity;' +
        'background:linear-gradient(to top,#C9A84C,#FFFFFF);';
      field.appendChild(rocket);
      gsap.set(rocket, { x: x, y: startY, opacity: 0.9 });

      gsap.to(rocket, {
        y:        endY,
        duration: rand(0.50, 0.68),
        ease:     'power2.in',
        onComplete: function () {
          rocket.remove();

          // Estallido: 14 partículas radiales
          var count = 14;
          for (var pi = 0; pi < count; pi++) {
            var p     = document.createElement('div');
            var pSize = rand(4, 7);
            var pCol  = pickColor(BURST_COLORS);
            p.style.cssText =
              `position:fixed;width:${pSize}px;height:${pSize}px;` +
              `border-radius:50%;background:${pCol};` +
              `pointer-events:none;will-change:transform,opacity;`;
            field.appendChild(p);
            gsap.set(p, { x: x, y: endY, opacity: 1 });

            var angle = (pi / count) * Math.PI * 2;
            var dist  = rand(32, 72);
            gsap.to(p, {
              x:        x  + Math.cos(angle) * dist,
              y:        endY + Math.sin(angle) * dist + dist * 0.35,
              opacity:  0,
              duration: rand(0.48, 0.82),
              ease:     'power2.out',
              onComplete: function () { this.targets()[0].remove(); },
            });
          }

          // Destellos extras (partículas largas tipo chispa)
          for (var si = 0; si < 6; si++) {
            var spark = document.createElement('div');
            spark.style.cssText =
              `position:fixed;width:2px;height:${rand(8, 14)}px;` +
              `border-radius:1px;background:${pickColor(BURST_COLORS)};` +
              `pointer-events:none;will-change:transform,opacity;`;
            field.appendChild(spark);
            gsap.set(spark, { x: x, y: endY, opacity: 1, rotation: rand(0, 360) });
            var sAngle = rand(0, Math.PI * 2);
            var sDist  = rand(20, 50);
            gsap.to(spark, {
              x:        x + Math.cos(sAngle) * sDist,
              y:        endY + Math.sin(sAngle) * sDist,
              opacity:  0,
              rotation: `+=${rand(90, 270)}`,
              duration: rand(0.35, 0.6),
              ease:     'power3.out',
              onComplete: function () { this.targets()[0].remove(); },
            });
          }
        },
      });
    }

    // Lanzar cohetes periódicamente en ambos lados
    function scheduleSide(side, initialDelay) {
      setTimeout(function fire() {
        launchFirework(side);
        setTimeout(fire, rand(3200, 5800));
      }, initialDelay);
    }

    scheduleSide('left',  400);
    scheduleSide('right', 1800);
    // Cohetes extras que aparecen a veces en el mismo lado
    scheduleSide('left',  5000);
    scheduleSide('right', 3500);
  }

  /* ----------------------------------------------------------
     FIRMA + CORAZÓN al terminar el typewriter
  ---------------------------------------------------------- */
  function revealSignature() {
    const sig   = document.getElementById('card-signature');
    const heart = document.querySelector('.card-heart');

    gsap.to(sig, {
      opacity:  1,
      duration: 0.8,
      ease:     'power2.out',
    });

    gsap.to(heart, {
      opacity:  1,
      duration: 0.6,
      ease:     'power2.out',
    }, '<+=0.2');
  }

  /* ----------------------------------------------------------
     LIMPIEZA
  ---------------------------------------------------------- */
  function killAll() {
    gsap.killTweensOf('*');
    _ambientTweens.forEach(t => t.kill());
    _ambientTweens = [];
    if (_idleTimeline) { _idleTimeline.kill(); _idleTimeline = null; }
    Typewriter.cancel();
  }

  /* ----------------------------------------------------------
     EXPOSICIÓN PÚBLICA
  ---------------------------------------------------------- */
  return {
    initPools,
    initIdle,
    triggerExplosion,
    triggerFormation,
    triggerAmbient,
    triggerLetter,
    triggerLetterDecorations,
    revealSignature,
    killAll,
  };

})();
