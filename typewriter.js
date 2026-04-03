/**
 * typewriter.js
 * Motor de efecto typewriter independiente de GSAP.
 * Usa setTimeout recursivo para control preciso de delays por puntuación.
 */

window.Typewriter = (function () {

  let _timeoutId = null;
  let _isRunning  = false;

  /**
   * Escribe un mensaje carácter a carácter en un elemento del DOM.
   *
   * @param {HTMLElement} targetEl  - Elemento donde se escribe el texto
   * @param {string}      message   - Mensaje completo a escribir
   * @param {object}      options
   *   @param {number}   options.charDelay    - ms entre caracteres (default 45)
   *   @param {number}   options.commaPause   - ms extra tras coma (default 200)
   *   @param {number}   options.periodPause  - ms extra tras punto/exclamación/interrogación (default 350)
   *   @param {Function} options.onChar       - callback por cada carácter visible (para sonidos)
   *   @param {Function} options.onComplete   - callback al terminar
   */
  function write(targetEl, message, options) {
    const cfg = Object.assign({
      charDelay:   45,
      commaPause:  200,
      periodPause: 350,
      onChar:      null,
      onComplete:  null,
    }, options);

    if (_isRunning) cancel();
    _isRunning = true;

    // Limpiar contenido previo
    targetEl.textContent = '';

    // Crear e insertar cursor
    const cursor = document.createElement('span');
    cursor.className = 'typewriter-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    targetEl.appendChild(cursor);

    const chars = Array.from(message); // soporta emojis y caracteres Unicode
    let index = 0;

    function typeNext() {
      if (index >= chars.length) {
        // Escritura completa
        _isRunning = false;
        // Fade-out del cursor
        cursor.style.transition = 'opacity 600ms';
        cursor.style.opacity = '0';
        setTimeout(() => cursor.remove(), 700);

        if (typeof cfg.onComplete === 'function') {
          cfg.onComplete();
        }
        return;
      }

      const char = chars[index];
      index++;

      // Insertar carácter antes del cursor
      const textNode = document.createTextNode(char);
      targetEl.insertBefore(textNode, cursor);

      // Disparar sonido de tecla para caracteres visibles (no saltos de línea)
      if (typeof cfg.onChar === 'function' && char !== '\n') {
        cfg.onChar(char);
      }

      // Calcular delay para el siguiente carácter
      let delay = cfg.charDelay;
      if (char === ',' || char === ';') {
        delay += cfg.commaPause;
      } else if (char === '.' || char === '!' || char === '?' || char === '…') {
        delay += cfg.periodPause;
      } else if (char === '\n') {
        delay += cfg.periodPause * 0.6;
      }

      _timeoutId = setTimeout(typeNext, delay);
    }

    // Pequeño delay inicial antes de empezar a escribir
    _timeoutId = setTimeout(typeNext, 200);
  }

  /**
   * Cancela cualquier escritura en curso.
   */
  function cancel() {
    if (_timeoutId !== null) {
      clearTimeout(_timeoutId);
      _timeoutId = null;
    }
    _isRunning = false;
  }

  return { write, cancel };

})();
