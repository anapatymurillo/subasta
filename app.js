(() => {
  'use strict';

  const API_URL = ((window.SUBASTA_CONFIG || {}).API_URL || '').trim();
  const MODO_DEMO = !API_URL;
  const REFRESCO_MS = 30000;

  const $ = (sel) => document.querySelector(sel);
  const dinero = (n) => '$' + Math.round(n).toLocaleString('es-MX');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------------- Perfil guardado en este celular ---------------- */
  const PERFIL_KEY = 'subasta:perfil';
  const perfil = (() => {
    let p = {};
    try { p = JSON.parse(localStorage.getItem(PERFIL_KEY)) || {}; } catch (_) { /* nada */ }
    if (!p.token) p.token = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
    localStorage.setItem(PERFIL_KEY, JSON.stringify(p));
    return p;
  })();
  const guardarPerfil = () => localStorage.setItem(PERFIL_KEY, JSON.stringify(perfil));

  /* ---------------- Estado de la app ---------------- */
  const st = {
    config: null,
    articulos: [],
    desfase: 0,         // diferencia entre el reloj del servidor y el del celular
    categoria: 'Todas',
    vista: 'todo',
    abierto: null,       // id del artículo abierto
    editandoPerfil: false,
    confirmarCompra: false,
    enviando: false,
    error: '',
  };

  /* ---------------- Comunicación con el servidor ---------------- */
  async function pedirCatalogo() {
    if (MODO_DEMO) return Demo.catalogo(perfil.token);
    const r = await fetch(`${API_URL}?action=catalogo&token=${encodeURIComponent(perfil.token)}`);
    return r.json();
  }
  async function enviar(payload) {
    if (MODO_DEMO) return Demo.registrar(payload);
    // Sin encabezados extra para que Google lo acepte sin bloqueos (CORS)
    const r = await fetch(API_URL, { method: 'POST', body: JSON.stringify(payload) });
    return r.json();
  }

  async function cargar({ silencioso = false } = {}) {
    try {
      const data = await pedirCatalogo();
      if (!data.ok) throw new Error(data.error || 'No se pudo cargar el catálogo');
      st.config = data.config;
      st.desfase = data.config.ahora - Date.now();
      st.articulos = data.articulos;
      $('#estado-carga').hidden = true;
      render();
    } catch (err) {
      console.error(err);
      if (!silencioso) {
        $('#estado-carga').hidden = false;
        $('#estado-carga').textContent = 'No pudimos cargar el catálogo. Revisa tu conexión y recarga la página.';
      }
    }
  }

  /* ---------------- Utilidades de estado ---------------- */
  const ahora = () => Date.now() + st.desfase;
  const subastaCerrada = () => !!(st.config && st.config.cierre && ahora() >= st.config.cierre);
  const porId = (id) => st.articulos.find((a) => a.id === id);
  const cerrado = (a) => a.vendido || a.cerrado || subastaCerrada();

  function estadoDe(a) {
    if (a.vendido && a.mio) return { cls: 'win', corto: '¡Es tuyo!', largo: '¡Lo compraste! Te escribiremos por WhatsApp para la entrega.' };
    if (a.vendido) return { cls: 'done', corto: 'Vendido', largo: 'Este artículo ya se vendió.' };
    if (cerrado(a) && a.mio) return { cls: 'win', corto: '¡Ganaste!', largo: '¡Ganaste! Te escribiremos por WhatsApp para el pago y la entrega.' };
    if (cerrado(a)) return { cls: 'done', corto: 'Cerrado', largo: 'La subasta de este artículo ya cerró.' };
    if (a.mio) return { cls: 'win', corto: 'Vas ganando', largo: 'Vas ganando. Si alguien ofrece más, lo verás aquí.' };
    if (a.participe) return { cls: 'warn', corto: 'Te superaron', largo: 'Alguien ofreció más que tú. ¿Subes tu puja?' };
    return null;
  }

  /* ---------------- Render principal ---------------- */
  function render() {
    const c = st.config;
    document.title = c.titulo;
    $('#titulo').textContent = c.titulo;
    $('#descripcion').textContent = c.descripcion || '';
    $('#demo-banner').hidden = !MODO_DEMO;
    renderReloj();
    renderFiltros();
    renderGrid();
    // La hoja abierta solo se redibuja si cambió algo del artículo (para no interrumpir a quien escribe)
    const a = st.abierto && porId(st.abierto);
    if (st.abierto && (!a || claveSheet(a) !== st.claveSheet)) renderSheet();
  }

  const claveSheet = (a) => JSON.stringify([a.actual, a.minimo, a.vendido, a.cerrado, a.mio, a.participe, a.compraloYa, cerrado(a)]);

  function renderReloj() {
    const c = st.config;
    const box = $('#countdown');
    if (!c || !c.cierre) { box.hidden = true; return; }
    box.hidden = false;
    const falta = c.cierre - ahora();
    box.classList.toggle('is-closed', falta <= 0);
    if (falta <= 0) {
      $('#countdown-text').innerHTML = `<strong>La subasta ya cerró</strong><span>Cerró el ${esc(fechaLarga(c.cierre))}</span>`;
      return;
    }
    const s = Math.floor(falta / 1000);
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60;
    const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    let t;
    if (d > 0) t = `${d === 1 ? 'Falta' : 'Faltan'} ${pl(d, 'día', 'días')}${h ? ` y ${pl(h, 'hora', 'horas')}` : ''}`;
    else if (h > 0) t = `${h === 1 ? 'Falta' : 'Faltan'} ${pl(h, 'hora', 'horas')} y ${pl(m, 'minuto', 'minutos')}`;
    else t = `¡Faltan ${pl(m, 'minuto', 'minutos')} y ${pl(seg, 'segundo', 'segundos')}!`;
    $('#countdown-text').innerHTML = `<strong>Cierra el ${esc(fechaLarga(c.cierre))}</strong><span>${t}</span>`;
  }

  // Ej. "martes 8 de diciembre a las 8:00 p.m."
  function fechaLarga(ms) {
    const f = new Date(ms);
    const dia = f.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    const hora = f.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
    return `${dia} a las ${hora}`.replace(/ (?=\S+$)|(?<=a las) |(?<=\d) (?=[ap]\.)/g, '\u00a0');
  }

  function renderFiltros() {
    const cats = ['Todas', ...new Set(st.articulos.map((a) => a.categoria).filter(Boolean))];
    if (!cats.includes(st.categoria)) st.categoria = 'Todas';
    $('#chips').hidden = cats.length <= 2;
    $('#chips').innerHTML = cats.map((c) =>
      `<button type="button" class="chip ${c === st.categoria ? 'is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`
    ).join('');

    const mias = st.articulos.filter((a) => a.participe).length;
    $('#tab-mias').innerHTML = `Mis pujas${mias ? `<span class="count">${mias}</span>` : ''}`;
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('is-active', t.dataset.vista === st.vista));
  }

  function renderGrid() {
    let lista = st.articulos;
    if (st.vista === 'mias') lista = lista.filter((a) => a.participe);
    if (st.categoria !== 'Todas') lista = lista.filter((a) => a.categoria === st.categoria);

    // Primero lo disponible, después lo cerrado/vendido
    lista = [...lista].sort((a, b) => Number(cerrado(a)) - Number(cerrado(b)));

    const grid = $('#grid');
    grid.classList.toggle('is-list', st.vista === 'mias');
    if (!lista.length) {
      grid.innerHTML = `<p class="empty" style="grid-column:1/-1">${st.vista === 'mias'
        ? 'Aún no has pujado por nada. ¡Échale un ojo al catálogo!'
        : 'No hay artículos en esta categoría.'}</p>`;
      return;
    }
    grid.innerHTML = lista.map(tarjeta).join('');
  }

  function imagen(src, alt, lazy = true) {
    if (!src) return `<div class="placeholder" aria-hidden="true">📦</div>`;
    return `<img src="${esc(src)}" alt="${esc(alt)}" ${lazy ? 'loading="lazy"' : ''} referrerpolicy="no-referrer" onerror="this.outerHTML='<div class=&quot;placeholder&quot;>📦</div>'">`;
  }

  function precioTexto(a) {
    if (a.actual) return { label: a.vendido ? 'Vendido en' : (cerrado(a) ? 'Precio final' : 'Puja actual'), valor: dinero(a.actual) };
    if (cerrado(a)) return { label: 'Sin ofertas', valor: '—' };
    return { label: 'Sin ofertas · desde', valor: dinero(a.minimo) };
  }

  // Cada artículo toma uno de los tres colores de la paleta, siempre el mismo
  const COLORES = ['naranja', 'crema', 'verde'];
  function colorDe(a) {
    const n = parseInt(a.id, 10);
    const base = isFinite(n) ? n - 1 : [...String(a.id)].reduce((s, c) => s + c.charCodeAt(0), 0);
    return COLORES[((base % 3) + 3) % 3];
  }

  function tarjeta(a) {
    const p = precioTexto(a);
    const pujas = a.numPujas ? `${a.numPujas} ${a.numPujas === 1 ? 'puja' : 'pujas'}` : 'Sin ofertas';
    return `
      <button type="button" class="card c-${colorDe(a)} ${cerrado(a) ? 'is-done' : ''}" data-id="${esc(a.id)}">
        <div class="card-media">
          ${imagen(a.fotos[0], a.nombre)}
        </div>
        <div class="card-body">
          <span class="card-name">${esc(a.nombre)}</span>
          <span class="card-meta">${pujas}</span>
          <div class="card-foot">
            <span class="card-price">${p.valor}</span>
            <span class="card-arrow" aria-hidden="true">↗</span>
          </div>
        </div>
      </button>`;
  }

  /* ---------------- Hoja de detalle ---------------- */
  function abrir(id) {
    st.abierto = id;
    st.error = '';
    st.confirmarCompra = false;
    st.editandoPerfil = !perfil.nombre || !perfil.whatsapp;
    renderSheet(true);
    $('#sheet').hidden = false;
    $('#sheet-backdrop').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#sheet').scrollTop = 0;
  }

  function cerrar() {
    st.abierto = null;
    $('#sheet').hidden = true;
    $('#sheet-backdrop').hidden = true;
    document.body.style.overflow = '';
  }

  function renderSheet(completo = false) {
    const a = porId(st.abierto);
    if (!a) return cerrar();

    // Para no borrar lo que la persona está escribiendo, conservamos los valores
    const montoPrevio = $('#monto')?.value;
    const nombrePrevio = $('#nombre')?.value;
    const waPrevio = $('#whatsapp')?.value;

    st.claveSheet = claveSheet(a);
    const e = estadoDe(a);
    const p = precioTexto(a);
    const fotos = a.fotos.length ? a.fotos : [''];
    const tags = [a.categoria, a.estado].filter(Boolean);
    const abierto = !cerrado(a);
    let monto = completo || !montoPrevio ? a.minimo : Math.max(Number(montoPrevio) || 0, a.minimo || 0);

    $('#sheet').className = `sheet c-${colorDe(a)}`;
    $('#sheet-body').innerHTML = `
      <div class="sheet-hero">
        <h2 id="sheet-title">${esc(a.nombre)}</h2>
        ${tags.length ? `<div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="gallery" id="gallery">${fotos.map((f) => `<div>${imagen(f, a.nombre, false)}</div>`).join('')}</div>
        ${fotos.length > 1 ? `<div class="gallery-dots" id="dots">${fotos.map((_, i) => `<span class="${i === 0 ? 'is-active' : ''}"></span>`).join('')}</div>` : ''}
      </div>
      <div class="sheet-content">
        <div class="tiles">
          <div class="tile"><div class="label">${p.label}</div><div class="big">${p.valor}</div></div>
          <div class="tile">${a.numPujas
            ? `<div class="label">${a.numPujas === 1 ? 'Puja' : 'Pujas'}</div><div class="big">${a.numPujas}</div>`
            : `<div class="label">Pujas</div><div class="side">Sé la primera persona en pujar</div>`}</div>
        </div>
        ${e ? `<div class="status ${e.cls}">${e.largo}</div>` : ''}
        ${a.descripcion ? `<p class="desc">${esc(a.descripcion)}</p>` : ''}

        ${abierto ? formulario(a, monto) : ''}
      </div>`;

    if (abierto) {
      if (nombrePrevio !== undefined && $('#nombre')) $('#nombre').value = nombrePrevio;
      if (waPrevio !== undefined && $('#whatsapp')) $('#whatsapp').value = waPrevio;
    }

    const gal = $('#gallery');
    if (gal && $('#dots')) {
      gal.addEventListener('scroll', () => {
        const i = Math.round(gal.scrollLeft / gal.clientWidth);
        document.querySelectorAll('#dots span').forEach((d, j) => d.classList.toggle('is-active', i === j));
      }, { passive: true });
    }
  }

  function formulario(a, monto) {
    // Si ya va ganando no tiene sentido pujar contra sí mismo; solo dejamos "Cómpralo ya" si existe
    if (a.mio) {
      return a.compraloYa ? `
        <form class="bid" id="form-puja" novalidate>
          ${st.error ? `<div class="error" role="alert">${esc(st.error)}</div>` : ''}
          <div class="or">¿No quieres arriesgarte a que te superen?</div>
          ${botonCompra(a)}
        </form>` : '';
    }
    const wa = perfil.whatsapp || '';
    const waOculto = wa ? `•••• ${wa.slice(-4)}` : '';
    return `
      <form class="bid" id="form-puja" novalidate>
        <div class="field">
          <label for="monto">Tu oferta</label>
          <div class="amount">
            <button type="button" class="step" data-step="-1" aria-label="Bajar">−</button>
            <div class="money"><input id="monto" name="monto" type="number" inputmode="numeric" min="${a.minimo}" step="1" value="${monto}" required></div>
            <button type="button" class="step" data-step="1" aria-label="Subir">+</button>
          </div>
          <div class="hint">Mínimo ${dinero(a.minimo)}${a.actual ? ` (cada puja sube al menos 5 %)` : ''}</div>
        </div>

        ${st.editandoPerfil ? `
          <div class="row2">
            <div class="field">
              <label for="nombre">Tu nombre</label>
              <input id="nombre" name="nombre" autocomplete="name" placeholder="Ej. Sofía López" value="${esc(perfil.nombre || '')}" required>
            </div>
            <div class="field">
              <label for="whatsapp">Tu WhatsApp</label>
              <input id="whatsapp" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel" placeholder="10 dígitos" value="${esc(wa)}" required>
            </div>
          </div>
          <p class="fine" style="text-align:left;margin:-4px 0 0">Solo se usan para contactarte si ganas. Nadie más los ve.</p>
        ` : `
          <p class="who">Pujas como <strong>${esc(perfil.nombre)}</strong> (${waOculto}) · <button type="button" class="link" id="cambiar-perfil">Cambiar</button></p>
        `}

        ${st.error ? `<div class="error" role="alert">${esc(st.error)}</div>` : ''}

        <button type="submit" class="btn" id="btn-pujar" ${st.enviando ? 'disabled' : ''}>
          ${st.enviando ? 'Enviando…' : `Pujar ${dinero(monto)}`}
        </button>

        ${a.compraloYa ? `<div class="or">o llévatelo sin esperar</div>${botonCompra(a)}` : ''}
        <p class="fine">Al pujar te comprometes a pagar ese monto si ganas.</p>
      </form>`;
  }

  function botonCompra(a) {
    return `<button type="button" class="btn secondary ${st.confirmarCompra ? 'is-confirm' : ''}" id="btn-comprar" ${st.enviando ? 'disabled' : ''}>
      ${st.confirmarCompra ? `Toca otra vez para confirmar ${dinero(a.compraloYa)}` : `Cómpralo ya por ${dinero(a.compraloYa)}`}
    </button>`;
  }

  function leerPerfilDelFormulario() {
    if (!st.editandoPerfil) return true;
    const nombre = $('#nombre').value.trim();
    const whatsapp = $('#whatsapp').value.replace(/\D/g, '');
    if (nombre.length < 2) { st.error = 'Escribe tu nombre para saber quién eres.'; return false; }
    if (whatsapp.length < 10 || whatsapp.length > 13) { st.error = 'Escribe tu WhatsApp a 10 dígitos.'; return false; }
    perfil.nombre = nombre;
    perfil.whatsapp = whatsapp;
    guardarPerfil();
    return true;
  }

  async function mandar(tipo) {
    const a = porId(st.abierto);
    if (!a || st.enviando) return;
    st.error = '';

    const monto = Math.round(Number($('#monto')?.value || 0));
    if (!leerPerfilDelFormulario()) return renderSheet();
    if (tipo === 'pujar' && (!monto || monto < a.minimo)) {
      st.error = `La puja mínima es ${dinero(a.minimo)}.`;
      return renderSheet();
    }

    st.enviando = true;
    renderSheet();
    try {
      const r = await enviar({
        action: tipo, id: a.id, monto, nombre: perfil.nombre, whatsapp: perfil.whatsapp, token: perfil.token,
      });
      if (r.articulo) Object.assign(a, r.articulo);
      if (!r.ok) {
        st.error = r.error || 'No se pudo registrar. Intenta de nuevo.';
      } else {
        st.editandoPerfil = false;
        st.confirmarCompra = false;
        toast(tipo === 'comprar' ? `¡Es tuyo! Compraste “${a.nombre}” 🎉` : `¡Listo! Vas ganando con ${dinero(monto)}`);
        st.enviando = false;
        render();
        renderSheet(true);
        return;
      }
    } catch (err) {
      console.error(err);
      st.error = 'No hubo conexión. Revisa tu internet e intenta de nuevo.';
    }
    st.enviando = false;
    render();
    renderSheet();
  }

  /* ---------------- Toast ---------------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
  }

  /* ---------------- Eventos ---------------- */
  document.addEventListener('click', (ev) => {
    const card = ev.target.closest('.card');
    if (card) return abrir(card.dataset.id);

    const chip = ev.target.closest('.chip');
    if (chip) { st.categoria = chip.dataset.cat; renderFiltros(); return renderGrid(); }

    const tab = ev.target.closest('.tab');
    if (tab) { st.vista = tab.dataset.vista; renderFiltros(); return renderGrid(); }

    const step = ev.target.closest('.step');
    if (step) {
      const a = porId(st.abierto);
      const input = $('#monto');
      const paso = Math.max(10, Math.round((a.minimo || 10) * 0.05 / 5) * 5);
      input.value = Math.max(a.minimo, (Number(input.value) || a.minimo) + paso * Number(step.dataset.step));
      return actualizarBoton();
    }

    if (ev.target.id === 'cambiar-perfil') { st.editandoPerfil = true; return renderSheet(); }
    if (ev.target.closest('#btn-comprar')) {
      if (!st.confirmarCompra) { st.confirmarCompra = true; return renderSheet(); }
      return mandar('comprar');
    }
    if (ev.target.closest('#sheet-close') || ev.target.id === 'sheet-backdrop') return cerrar();
    if (ev.target.id === 'demo-reset') { Demo.reiniciar(); return cargar(); }
  });

  document.addEventListener('submit', (ev) => {
    if (ev.target.id === 'form-puja') { ev.preventDefault(); mandar('pujar'); }
  });

  function actualizarBoton() {
    const v = Math.round(Number($('#monto')?.value) || 0);
    const b = $('#btn-pujar');
    if (b && !st.enviando) b.textContent = `Pujar ${dinero(v)}`;
  }
  document.addEventListener('input', (ev) => { if (ev.target.id === 'monto') actualizarBoton(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && st.abierto) cerrar(); });

  setInterval(() => { if (st.config) renderReloj(); }, 1000);
  setInterval(() => {
    if (document.hidden) return;
    // Mientras alguien escribe en la hoja abierta, solo refrescamos la lista
    const abierto = st.abierto;
    cargar({ silencioso: true }).then(() => { if (abierto && !st.abierto) cerrar(); });
  }, REFRESCO_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) cargar({ silencioso: true }); });

  /* ================================================================ */
  /* MODO DEMO: simula el servidor guardando todo en este navegador    */
  /* ================================================================ */
  const Demo = (() => {
    const KEY = 'subasta:demo';
    const foto = (emoji, a, b) => 'data:image/svg+xml,' + encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="#FBF3E2"/><text x="200" y="245" font-size="150" text-anchor="middle">${emoji}</text></svg>`);

    function inicial() {
      const cierre = new Date();
      cierre.setDate(cierre.getDate() + 5);
      cierre.setHours(20, 0, 0, 0);
      const art = (id, nombre, descripcion, categoria, estado, precioSalida, compraloYa, fotos) =>
        ({ id: String(id), nombre, descripcion, categoria, estado, precioSalida, compraloYa, fotos });
      return {
        config: { titulo: 'Cosas en subasta', descripcion: '¿Algo te gustó? Haz tu oferta.', cierre: cierre.getTime() },
        articulos: [
          art(1, 'Lámpara de escritorio', 'Luz cálida, brazo ajustable. Funciona perfecto.', 'Decoración', 'Como nuevo', 150, null, [foto('💡', '#fde68a', '#fca5a5'), foto('🔌', '#fef3c7', '#fde68a')]),
          art(2, 'Silla de escritorio', 'Altura ajustable, color negro. Muy cómoda para home office.', 'Muebles', 'Buen estado', null, 800, [foto('🪑', '#c7d2fe', '#fbcfe8')]),
          art(3, 'Set de 4 cojines', 'Fundas lavables en tonos tierra.', 'Decoración', 'Usado', null, null, [foto('🛋️', '#fed7aa', '#fecaca')]),
          art(4, 'Espejo de cuerpo completo', '160 × 50 cm, marco de madera clara.', 'Muebles', 'Buen estado', 300, null, [foto('🪞', '#e0e7ff', '#cffafe')]),
          art(5, 'Bocina bluetooth', 'Batería de 10 horas, incluye cable.', 'Electrónica', 'Como nuevo', null, 450, [foto('🔊', '#bbf7d0', '#a5f3fc')]),
          art(6, 'Colección de libros', '12 novelas en español. Se venden juntas.', 'Libros', 'Usado', null, null, [foto('📚', '#fde68a', '#bbf7d0')]),
          art(7, 'Planta artificial', 'Monstera de 90 cm con maceta.', 'Decoración', 'Como nuevo', 120, null, [foto('🪴', '#bbf7d0', '#d9f99d')]),
          art(8, 'Tapete redondo', '1.5 m de diámetro, beige.', 'Decoración', 'Buen estado', null, null, [foto('🟤', '#fef3c7', '#e7e5e4')]),
        ],
        pujas: [
          { id: '1', nombre: 'Demo', whatsapp: '5500000000', monto: 180, tipo: 'Puja', token: 'otra-persona' },
          { id: '4', nombre: 'Demo', whatsapp: '5500000000', monto: 300, tipo: 'Puja', token: 'otra-persona' },
          { id: '4', nombre: 'Demo', whatsapp: '5500000001', monto: 320, tipo: 'Puja', token: 'otra-persona-2' },
          { id: '6', nombre: 'Demo', whatsapp: '5500000000', monto: 60, tipo: 'Puja', token: 'otra-persona' },
        ],
      };
    }

    const leer = () => {
      try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.articulos) return d; } catch (_) { /* nada */ }
      const d = inicial(); localStorage.setItem(KEY, JSON.stringify(d)); return d;
    };
    const escribir = (d) => localStorage.setItem(KEY, JSON.stringify(d));

    // Mismas reglas que el servidor (apps-script/Code.gs)
    const incremento = (actual) => Math.max(10, Math.ceil((actual * 0.05) / 5) * 5);
    function estado(a, pujas, cierre, token) {
      const de = pujas.filter((p) => p.id === a.id);
      const compra = de.find((p) => p.tipo === 'Compra') || null;
      let top = null;
      de.forEach((p) => { if (!top || p.monto > top.monto) top = p; });
      const ganador = compra || top;
      const actual = top ? top.monto : null;
      const vendido = !!compra;
      const cerradoYa = vendido || (!!cierre && Date.now() >= cierre);
      const minimo = actual === null ? Math.max(a.precioSalida || 0, 10) : actual + incremento(actual);
      return {
        ...a,
        compraloYa: a.compraloYa && !cerradoYa && (actual === null || actual < a.compraloYa) ? a.compraloYa : null,
        actual: compra ? compra.monto : actual,
        numPujas: de.filter((p) => p.tipo === 'Puja').length,
        minimo: cerradoYa ? null : minimo,
        vendido,
        cerrado: cerradoYa,
        mio: !!ganador && ganador.token === token,
        participe: de.some((p) => p.token === token),
      };
    }

    return {
      catalogo(token) {
        const d = leer();
        return Promise.resolve({
          ok: true,
          config: { ...d.config, ahora: Date.now() },
          articulos: d.articulos.map((a) => estado(a, d.pujas, d.config.cierre, token)),
        });
      },
      registrar(b) {
        return new Promise((resolve) => setTimeout(() => {
          const d = leer();
          const a = d.articulos.find((x) => x.id === b.id);
          if (!a) return resolve({ ok: false, error: 'Este artículo ya no está disponible.' });
          const e = estado(a, d.pujas, d.config.cierre, b.token);
          if (e.vendido) return resolve({ ok: false, error: 'Alguien ya compró este artículo.', articulo: e });
          if (e.cerrado) return resolve({ ok: false, error: 'La subasta ya cerró.', articulo: e });
          let monto = Math.round(Number(b.monto));
          if (b.action === 'comprar') {
            if (!e.compraloYa) return resolve({ ok: false, error: 'Este artículo ya no se puede comprar directo.', articulo: e });
            monto = e.compraloYa;
          } else if (monto < e.minimo) {
            return resolve({ ok: false, error: `${e.actual === null ? 'La puja mínima es' : 'Alguien pujó antes que tú. La puja mínima ahora es'} ${dinero(e.minimo)}.`, articulo: e });
          }
          d.pujas.push({ id: a.id, nombre: b.nombre, whatsapp: b.whatsapp, monto, tipo: b.action === 'comprar' ? 'Compra' : 'Puja', token: b.token });
          escribir(d);
          resolve({ ok: true, articulo: estado(a, d.pujas, d.config.cierre, b.token) });
        }, 450));
      },
      reiniciar() { localStorage.removeItem(KEY); },
    };
  })();

  cargar();
})();
