const API_URL = "https://6ad7dc9f95e98f36aef2d123.mockapi.io/api/v1/lugares";
const LIMITE = 6;
const TIEMPO_MAXIMO_MS = 10000;
const IMAGEN_RESPALDO = "../assets/imagenes/Temuco-paisaje-1.webp";
const ICONO_ERROR = '<svg viewBox="0 0 24 24" width="42" height="42" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';
const CLAVE_ESTADO = "ecoruta:catalogo:estado";
const CLAVE_FAVORITOS = "ecoruta:catalogo:favoritos";
const VERSION_ESTADO = 1;
const FILTROS_POR_DEFECTO = {
  categoria: "todas",
  sector: "todos",
  calificacion: "todas",
  accesibilidad: "todas",
  soloFavoritos: false
};
const CLAVES_FILTRO = ["categoria", "sector", "calificacion", "accesibilidad"];

const grid = document.getElementById("catalogo-grid");
const estado = document.getElementById("catalogo-estado");
const btnAnterior = document.getElementById("pagina-anterior");
const btnSiguiente = document.getElementById("pagina-siguiente");
const indicador = document.getElementById("pagina-indicador");
const chkSoloFavoritos = document.getElementById("filtro-favoritos");
const selectorCategoria = document.getElementById("filtro-categoria");
const selectorSector = document.getElementById("filtro-sector");
const selectorCalificacion = document.getElementById("filtro-calificacion");
const selectorAccesibilidad = document.getElementById("filtro-accesibilidad");
const contenedorFiltros = document.getElementById("filtros-activos");

const selectores = {
  categoria: selectorCategoria,
  sector: selectorSector,
  calificacion: selectorCalificacion,
  accesibilidad: selectorAccesibilidad
};

let todosLosLugares = [];
let lugaresFiltrados = [];
let paginaActual = 1;
let totalPaginas = 1;

const filtrosActivos = { ...FILTROS_POR_DEFECTO };

let datosCargados = false;
let estadoRestaurado = false;
let scrollPendiente = null;
let saliendoAFicha = false;

let avisoExito = null;
let avisoTemporizador = null;

function leerFavoritos() {
  try {
    const crudo = localStorage.getItem(CLAVE_FAVORITOS);
    const parsed = crudo ? JSON.parse(crudo) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function guardarFavoritos(ids) {
  try {
    localStorage.setItem(CLAVE_FAVORITOS, JSON.stringify(ids));
  } catch {
  }
}

function esFavorito(id) {
  return leerFavoritos().includes(String(id));
}

function pintarBoton(boton, activo) {
  boton.classList.toggle("btn-fav--activo", activo);
  boton.setAttribute("aria-pressed", String(activo));
  boton.setAttribute(
    "aria-label",
    activo ? "Quitar de favoritos" : "Agregar a favoritos"
  );
  boton.textContent = activo ? "♥" : "♡";
}

function toggleFavorito(id) {
  const idStr = String(id);
  const actuales = leerFavoritos();
  const existe = actuales.includes(idStr);
  const siguientes = existe
    ? actuales.filter((item) => item !== idStr)
    : [...actuales, idStr];

  guardarFavoritos(siguientes);

  const activo = !existe;
  document
    .querySelectorAll(`.btn-fav[data-id="${CSS.escape(idStr)}"]`)
    .forEach((btn) => pintarBoton(btn, activo));

  if (filtrosActivos.soloFavoritos) {
    aplicarFiltros(paginaActual);
  }
}

function guardarEstado() {
  if (!datosCargados) return;
  try {
    sessionStorage.setItem(
      CLAVE_ESTADO,
      JSON.stringify({
        version: VERSION_ESTADO,
        filtros: { ...filtrosActivos },
        pagina: paginaActual,
        scrollY: Math.round(window.scrollY),
        desdeFicha: saliendoAFicha
      })
    );
  } catch {
  }
}

function leerEstadoGuardado() {
  try {
    const crudo = sessionStorage.getItem(CLAVE_ESTADO);
    if (!crudo) return null;
    const guardado = JSON.parse(crudo);
    if (
      !guardado ||
      guardado.version !== VERSION_ESTADO ||
      typeof guardado.filtros !== "object" ||
      guardado.filtros === null
    ) {
      return null;
    }
    return guardado;
  } catch {
    return null;
  }
}

function restaurarFiltrosGuardados(guardado) {
  for (const clave of CLAVES_FILTRO) {
    const select = selectores[clave];
    const valor = guardado.filtros[clave];
    if (!select || typeof valor !== "string") continue;

    const existe = Array.from(select.options).some((op) => op.value === valor);
    if (existe) {
      select.value = valor;
      filtrosActivos[clave] = valor;
    }
  }

  if (typeof guardado.filtros.soloFavoritos === "boolean") {
    filtrosActivos.soloFavoritos = guardado.filtros.soloFavoritos;
    if (chkSoloFavoritos) {
      chkSoloFavoritos.checked = guardado.filtros.soloFavoritos;
    }
  }
}

function volvioPorHistorial() {
  const entradas = performance.getEntriesByType("navigation");
  return entradas.length > 0 && entradas[0].type === "back_forward";
}

function aplicarScrollPendiente() {
  if (scrollPendiente === null) return;
  const y = scrollPendiente;
  scrollPendiente = null;
  requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "auto" }));
}

function textoFiltro(clave, valor) {
  if (clave === "categoria") return `Categoría: ${valor}`;
  if (clave === "sector") return `Sector: ${valor}`;
  if (clave === "calificacion") return `Calificación: ${valor} o más`;
  if (clave === "accesibilidad") {
    if (valor === "accesible") return "Accesibilidad: Accesible";
    if (valor === "parcialmente_accesible") return "Accesibilidad: Parcial";
    if (valor === "informacion_pendiente") return "Accesibilidad: Pendiente";
    return `Accesibilidad: ${valor}`;
  }
  return valor;
}

function restablecerFiltro(clave) {
  filtrosActivos[clave] = FILTROS_POR_DEFECTO[clave];
  if (selectores[clave]) selectores[clave].value = FILTROS_POR_DEFECTO[clave];
}

function limpiarFiltros() {
  for (const clave of CLAVES_FILTRO) {
    restablecerFiltro(clave);
  }
  filtrosActivos.soloFavoritos = false;
  if (chkSoloFavoritos) chkSoloFavoritos.checked = false;
  aplicarFiltros();
}

function actualizarFiltrosActivos() {
  const activos = CLAVES_FILTRO.filter(
    (clave) => filtrosActivos[clave] !== FILTROS_POR_DEFECTO[clave]
  );
  const totalActivos = activos.length + (filtrosActivos.soloFavoritos ? 1 : 0);

  for (const clave of CLAVES_FILTRO) {
    if (selectores[clave]) {
      selectores[clave].classList.toggle("filtro--activo", activos.includes(clave));
    }
  }

  if (!contenedorFiltros) return;

  const total = lugaresFiltrados.length;
  const textoLugares = total === 1 ? "1 lugar" : `${total} lugares`;
  const textoFiltros =
    totalActivos === 0
      ? "Sin filtros activos"
      : totalActivos === 1
        ? "1 filtro activo"
        : `${totalActivos} filtros activos`;

  const resumen = document.createElement("p");
  resumen.className = "filtros-activos__resumen";
  resumen.textContent = `${textoFiltros} · ${textoLugares}`;
  contenedorFiltros.replaceChildren(resumen);

  if (totalActivos === 0) return;

  const lista = document.createElement("ul");
  lista.className = "filtros-activos__lista";

  for (const clave of activos) {
    const etiqueta = textoFiltro(clave, filtrosActivos[clave]);

    const item = document.createElement("li");
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "filtros-activos__chip";
    chip.textContent = `${etiqueta} ✕`;
    chip.setAttribute("aria-label", `Quitar filtro ${etiqueta}`);
    chip.addEventListener("click", () => {
      restablecerFiltro(clave);
      aplicarFiltros();
      if (selectores[clave]) selectores[clave].focus();
    });

    item.appendChild(chip);
    lista.appendChild(item);
  }

  if (filtrosActivos.soloFavoritos) {
    const item = document.createElement("li");
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "filtros-activos__chip";
    chip.textContent = "Solo favoritos ✕";
    chip.setAttribute("aria-label", "Quitar filtro Solo favoritos");
    chip.addEventListener("click", () => {
      filtrosActivos.soloFavoritos = false;
      if (chkSoloFavoritos) chkSoloFavoritos.checked = false;
      aplicarFiltros();
      chkSoloFavoritos?.focus();
    });

    item.appendChild(chip);
    lista.appendChild(item);
  }

  const limpiar = document.createElement("button");
  limpiar.type = "button";
  limpiar.className = "filtros-activos__limpiar";
  limpiar.textContent = "Limpiar filtros";
  limpiar.addEventListener("click", limpiarFiltros);

  contenedorFiltros.append(lista, limpiar);
}

async function pedirJSON(url) {
  const controlador = new AbortController();
  const reloj = setTimeout(() => controlador.abort(), TIEMPO_MAXIMO_MS);
  try {
    return await fetch(url, { signal: controlador.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("El servidor tardó demasiado en responder.");
    }
    throw new Error("Revisa tu conexión a internet e inténtalo de nuevo.");
  } finally {
    clearTimeout(reloj);
  }
}

function texto(valor) {
  return typeof valor === "string" ? valor.trim() : "";
}

function normalizarEtiquetas(crudo) {
  if (Array.isArray(crudo)) {
    return crudo.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof crudo === "string" && crudo.trim()) {
    try {
      const parsed = JSON.parse(crudo);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return crudo.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

function normalizarLugar(crudo) {
  if (!crudo || typeof crudo !== "object") return null;
  const raw = crudo;
  const nombre = texto(raw.name) || "Lugar sin nombre";
  const imagen = texto(raw.image);
  return {
    id: raw.id !== undefined && raw.id !== null ? String(raw.id) : "",
    nombre,
    descripcion: texto(raw.description),
    direccion: texto(raw.address),
    telefono: texto(raw.phone),
    correo: texto(raw.email),
    sector: texto(raw.sector) || "Temuco",
    categoria: texto(raw.categoria) || "Lugar natural",
    calificacion: raw.calificacion ? Number(raw.calificacion) : null,
    googleMapsUrl: texto(raw.googleMapsUrl),
    imagen: /^(https?:\/\/|\.{0,2}\/)/i.test(imagen) ? imagen : IMAGEN_RESPALDO,
    recomendado: Boolean(raw.recomendado),
    accesibilidad: texto(raw.accesibilidad),
    etiquetas: normalizarEtiquetas(raw.etiquetas),
  };
}

function aplicarFiltros(paginaDeseada = 1) {
  let resultado = [...todosLosLugares];

  if (filtrosActivos.categoria !== "todas") {
    resultado = resultado.filter(
      (lugar) =>
        lugar.categoria.toLowerCase().trim() ===
        filtrosActivos.categoria.toLowerCase().trim()
    );
  }

  if (filtrosActivos.sector !== "todos") {
    const sectoresPrincipales = [
      "temuco",
      "padre las casas",
      "labranza",
      "cholchol",
      "vilcún",
      "vilcun"
    ];

    if (filtrosActivos.sector === "Otros sectores rurales") {
      resultado = resultado.filter((lugar) => {
        const sec = lugar.sector.toLowerCase();
        return (
          sec === "otros sectores rurales" || !sectoresPrincipales.includes(sec)
        );
      });
    } else {
      resultado = resultado.filter(
        (lugar) =>
          lugar.sector.toLowerCase() === filtrosActivos.sector.toLowerCase()
      );
    }
  }

  if (filtrosActivos.calificacion !== "todas") {
    const califMinima = parseFloat(filtrosActivos.calificacion);
    resultado = resultado.filter(
      (lugar) => (lugar.calificacion || 0) >= califMinima
    );
  }

  if (filtrosActivos.accesibilidad !== "todas") {
    resultado = resultado.filter(
      (lugar) =>
        lugar.accesibilidad.toLowerCase().trim() ===
        filtrosActivos.accesibilidad.toLowerCase().trim()
    );
  }

  if (filtrosActivos.soloFavoritos) {
    const favs = leerFavoritos();
    resultado = resultado.filter((lugar) => favs.includes(lugar.id));
  }

  lugaresFiltrados = resultado;
  totalPaginas = Math.max(1, Math.ceil(lugaresFiltrados.length / LIMITE));
  paginaActual = Math.min(Math.max(1, paginaDeseada), totalPaginas);

  mostrarPaginaActual();
  actualizarFiltrosActivos();
  guardarEstado();
}

function mostrarPaginaActual() {
  if (lugaresFiltrados.length === 0) {
    mostrarVacio();
    actualizarPaginacion();
    return;
  }
  const inicio = (paginaActual - 1) * LIMITE;
  const fin = inicio + LIMITE;
  const lugaresDeLaPagina = lugaresFiltrados.slice(inicio, fin);
  mostrarExito(lugaresDeLaPagina);
  actualizarPaginacion();
}

function crearLinea(clase, contenido) {
  const p = document.createElement("p");
  p.className = clase;
  p.textContent = contenido;
  return p;
}

function formatoEtiquetaTexto(tag) {
  const clave = String(tag).toLowerCase().trim();
  if (clave === "silla_ruedas" || clave === "silla de ruedas") {
    return { texto: "Silla de ruedas", icono: "♿" };
  }
  if (clave === "movilidad_reducida" || clave === "movilidad reducida") {
    return { texto: "Movilidad reducida", icono: "🚶" };
  }
  if (clave === "personas_mayores" || clave === "adultos_mayores" || clave === "personas mayores") {
    return { texto: "Personas mayores", icono: "👵" };
  }
  const legible = String(tag)
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return { texto: legible, icono: "🏷️" };
}

function crearContenedorTags(lugar) {
  const contenedor = document.createElement("div");
  contenedor.className = "tarjeta__tags";
  contenedor.setAttribute("aria-label", "Etiquetas informativas");

  // Tag: Recomendado (si aplica)
  if (lugar.recomendado) {
    const tag = document.createElement("span");
    tag.className = "tarjeta__tag tarjeta__tag--recomendado";
    tag.innerHTML = `<span aria-hidden="true">⭐</span> Destacado`;
    contenedor.appendChild(tag);
  }

  // Tag: Categoría
  if (lugar.categoria) {
    const tag = document.createElement("span");
    let icono = "🏷️";
    let claseCat = "tarjeta__tag--cat-otro";
    const catLower = lugar.categoria.toLowerCase();
    if (catLower.includes("natural")) {
      icono = "🌿";
      claseCat = "tarjeta__tag--cat-natural";
    } else if (catLower.includes("cultura") || catLower.includes("patrimonio")) {
      icono = "🏛️";
      claseCat = "tarjeta__tag--cat-cultura";
    } else if (catLower.includes("tienda") || catLower.includes("venta") || catLower.includes("comercio")) {
      icono = "🛍️";
      claseCat = "tarjeta__tag--cat-tienda";
    }
    tag.className = `tarjeta__tag tarjeta__tag--categoria ${claseCat}`;
    tag.innerHTML = `<span aria-hidden="true">${icono}</span> ${lugar.categoria}`;
    contenedor.appendChild(tag);
  }

  // Tag: Sector
  if (lugar.sector) {
    const tag = document.createElement("span");
    tag.className = "tarjeta__tag tarjeta__tag--sector";
    tag.innerHTML = `<span aria-hidden="true">📍</span> ${lugar.sector}`;
    contenedor.appendChild(tag);
  }

  // Tag: Accesibilidad
  if (lugar.accesibilidad) {
    const tag = document.createElement("span");
    let icono = "♿";
    let textoAccesible = lugar.accesibilidad;
    let claseAcc = "tarjeta__tag--acc-pendiente";

    const accLower = lugar.accesibilidad.toLowerCase();
    if (accLower === "accesible") {
      icono = "♿";
      textoAccesible = "Accesible";
      claseAcc = "tarjeta__tag--acc-accesible";
    } else if (accLower === "parcialmente_accesible" || accLower === "parcialmente accesible") {
      icono = "⚠️";
      textoAccesible = "Parcialmente accesible";
      claseAcc = "tarjeta__tag--acc-parcial";
    } else if (accLower === "informacion_pendiente" || accLower === "pendiente") {
      icono = "ℹ️";
      textoAccesible = "Info pendiente";
      claseAcc = "tarjeta__tag--acc-pendiente";
    }

    tag.className = `tarjeta__tag tarjeta__tag--accesibilidad ${claseAcc}`;
    tag.innerHTML = `<span aria-hidden="true">${icono}</span> ${textoAccesible}`;
    contenedor.appendChild(tag);
  }

  // Tags: Etiquetas específicas (silla_ruedas, movilidad_reducida, personas_mayores, etc.)
  if (Array.isArray(lugar.etiquetas) && lugar.etiquetas.length > 0) {
    lugar.etiquetas.forEach((etiquetaStr) => {
      if (!etiquetaStr) return;
      const { texto: labelTexto, icono } = formatoEtiquetaTexto(etiquetaStr);
      const tag = document.createElement("span");
      let claseMod = "tarjeta__tag--etiqueta-default";
      const eLower = String(etiquetaStr).toLowerCase();
      if (eLower.includes("silla")) {
        claseMod = "tarjeta__tag--etiqueta-silla";
      } else if (eLower.includes("movilidad")) {
        claseMod = "tarjeta__tag--etiqueta-movilidad";
      } else if (eLower.includes("mayor")) {
        claseMod = "tarjeta__tag--etiqueta-mayores";
      }
      tag.className = `tarjeta__tag tarjeta__tag--etiqueta ${claseMod}`;
      tag.innerHTML = `<span aria-hidden="true">${icono}</span> ${labelTexto}`;
      contenedor.appendChild(tag);
    });
  }

  return contenedor;
}

// Modal handling (JS version)
function abrirModal(lugar) {
  const modal = document.getElementById('modal-detalle');
  const foto = document.getElementById('modal-foto');
  const titulo = document.getElementById('modal-titulo');
  const descripcion = document.getElementById('modal-descripcion');
  const tagsContainer = document.getElementById('modal-tags');
  const mapaContainer = document.getElementById('modal-mapa');
  if (!modal || !foto || !titulo || !descripcion || !tagsContainer || !mapaContainer) return;

  titulo.textContent = lugar.nombre;
  descripcion.textContent = lugar.descripcion || '';
  // Set large image source
  foto.src = lugar.imagen;
  foto.alt = `Imagen de ${lugar.nombre}`;
  // Reuse crearContenedorTags (already defined)
  const tags = crearContenedorTags(lugar);
  tagsContainer.replaceChildren();
  if (tags.hasChildNodes()) tagsContainer.appendChild(tags);

  // Google Maps embed — build a search-query embed (works without API key)
  mapaContainer.innerHTML = '';

  // Label above map
  let mapaLabel = mapaContainer.previousElementSibling;
  if (mapaLabel && mapaLabel.classList.contains('modal-mapa-label')) mapaLabel.remove();
  const labelEl = document.createElement('p');
  labelEl.className = 'modal-mapa-label';
  labelEl.textContent = '📍 Ubicación';
  mapaContainer.before(labelEl);
  const mapQuery = encodeURIComponent(
    [lugar.nombre, lugar.direccion, lugar.sector].filter(Boolean).join(' ')
  );
  const embedSrc = `https://maps.google.com/maps?q=${mapQuery}&output=embed&hl=es&z=15`;
  const iframe = document.createElement('iframe');
  iframe.src = embedSrc;
  iframe.width = '100%';
  iframe.height = '300';
  iframe.style.border = '0';
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('loading', 'lazy');
  iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
  mapaContainer.appendChild(iframe);

  // Contact buttons + fallback text
  const contactoExistente = document.getElementById('modal-contacto');
  if (contactoExistente) contactoExistente.remove();

  const contactoDiv = document.createElement('div');
  contactoDiv.id = 'modal-contacto';
  contactoDiv.className = 'modal-contacto';

  if (lugar.telefono || lugar.correo) {
    // Section title
    const contactTitle = document.createElement('p');
    contactTitle.className = 'modal-contacto-title';
    contactTitle.textContent = '📞 Contacto';
    contactoDiv.appendChild(contactTitle);

    const botonesDiv = document.createElement('div');
    botonesDiv.className = 'modal-contacto__botones';

    if (lugar.telefono) {
      // Normalize phone: strip spaces, dashes, keep leading +
      const telLimpio = lugar.telefono.replace(/[\s\-().]/g, '');
      const wa = document.createElement('a');
      wa.href = `https://wa.me/${telLimpio}`;
      wa.target = '_blank';
      wa.rel = 'noopener noreferrer';
      wa.className = 'modal-btn modal-btn--whatsapp';
      wa.innerHTML = `<span aria-hidden="true">💬</span> WhatsApp`;
      botonesDiv.appendChild(wa);
    }

    if (lugar.correo) {
      const mail = document.createElement('a');
      mail.href = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(lugar.correo)}`;
      mail.target = '_blank';
      mail.rel = 'noopener noreferrer';
      mail.className = 'modal-btn modal-btn--gmail';
      mail.innerHTML = `<span aria-hidden="true">✉️</span> Gmail`;
      botonesDiv.appendChild(mail);
    }

    contactoDiv.appendChild(botonesDiv);

    // Fallback plain text
    const fallback = document.createElement('p');
    fallback.className = 'modal-contacto__fallback';
    const partes = [];
    if (lugar.telefono) partes.push(`Tel: ${lugar.telefono}`);
    if (lugar.correo) partes.push(lugar.correo);
    fallback.textContent = partes.join(' · ');
    contactoDiv.appendChild(fallback);
  }

  mapaContainer.after(contactoDiv);

  modal.classList.remove('hidden');
}

// Setup modal close listeners (run once)
(function setupModal() {
  const modal = document.getElementById('modal-detalle');
  const foto = document.getElementById('modal-foto');
  const btnCerrar = document.getElementById('cerrar-modal');
  if (modal && btnCerrar) {
    btnCerrar.addEventListener('click', () => modal.classList.add('hidden'));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.add('hidden');
    });
  }
})();

function crearTarjeta(lugar, esPrimera=false) {
  const tarjeta = document.createElement("div");
  tarjeta.className = "tarjeta";
  tarjeta.dataset.id = lugar.id;

  const contenedorImg = document.createElement("div");
  contenedorImg.className = "tarjeta__img";

  const img = document.createElement("img");
  img.src = lugar.imagen;
  img.alt = `Imagen de ${lugar.nombre}`;
  if (esPrimera) {
    img.fetchPriority = "high";
    img.loading = "eager";
  } else {
    img.loading = "lazy";
  }

  img.addEventListener(
    "error",
    () => {
      img.src = IMAGEN_RESPALDO;
    },
    { once: true }
  );
  contenedorImg.appendChild(img);

  // Badge visual sobre la imagen si es recomendado
  if (lugar.recomendado) {
    const badgeDestacado = document.createElement("span");
    badgeDestacado.className = "tarjeta__badge-overlay";
    badgeDestacado.innerHTML = `<span aria-hidden="true">⭐</span> RECOMENDADO`;
    badgeDestacado.setAttribute("aria-label", "Lugar recomendado");
    contenedorImg.appendChild(badgeDestacado);
  }

  const contenedorTxt = document.createElement("div");
  contenedorTxt.className = "tarjeta__texto";

  const titulo = document.createElement("h3");
  titulo.textContent = lugar.nombre;
  contenedorTxt.appendChild(titulo);

  if (lugar.calificacion) {
    const califTexto = document.createElement("p");
    califTexto.className = "tarjeta__calificacion";
    califTexto.innerHTML = `⭐ <strong>${lugar.calificacion}</strong> <span class="tarjeta__fuente">(Google Maps)</span>`;
    contenedorTxt.appendChild(califTexto);
  }

  if (lugar.direccion) {
    contenedorTxt.appendChild(crearLinea("tarjeta__direccion", `📍 ${lugar.direccion}`));
  }

  // Tags visibles en base a las variables de la API
  const tagsElement = crearContenedorTags(lugar);
  if (tagsElement.hasChildNodes()) {
    contenedorTxt.appendChild(tagsElement);
  }

  if (lugar.descripcion) {
    contenedorTxt.appendChild(crearLinea("tarjeta__descripcion", lugar.descripcion));
  }
  const verMas = document.createElement("a");
  verMas.href = "#"; // will open modal
    verMas.addEventListener('click', function(e) {
      e.preventDefault();
      abrirModal(lugar);
    });
  if (lugar.googleMapsUrl) verMas.target = "_blank";
  verMas.className = "boton__vermas";
  verMas.textContent = "Ver mas";
  verMas.dataset.id = lugar.id;
  verMas.setAttribute("aria-label", `Ver más detalles sobre ${lugar.nombre}`);
  contenedorTxt.appendChild(verMas);

  tarjeta.append(contenedorImg, contenedorTxt);

  if (lugar.id) {
    const btnFav = document.createElement("button");
    btnFav.type = "button";
    btnFav.className = "btn-fav";
    btnFav.dataset.id = lugar.id;
    pintarBoton(btnFav, esFavorito(lugar.id));
    tarjeta.appendChild(btnFav);
  }

  return tarjeta;
}

function renderizarTarjetas(lugares) {
  if (!grid) return;
  const fragmento = document.createDocumentFragment();
  lugares.forEach((lugar, index) => {
    fragmento.appendChild(crearTarjeta(lugar, index === 0));
  });
  for (const lugar of lugares) {
    fragmento.appendChild(crearTarjeta(lugar));
  }
  grid.replaceChildren(fragmento);
}

function crearLineaSkeleton(variante) {
  const linea = document.createElement("span");
  linea.className = variante
    ? `skeleton-linea skeleton-linea--${variante}`
    : "skeleton-linea";
  return linea;
}

function crearTarjetaSkeleton() {
  const tarjeta = document.createElement("div");
  tarjeta.className = "tarjeta tarjeta--skeleton";
  tarjeta.setAttribute("aria-hidden", "true");

  const contenedorImg = document.createElement("div");
  contenedorImg.className = "tarjeta__img";

  const bloqueImg = document.createElement("div");
  bloqueImg.className = "skeleton-img";
  contenedorImg.appendChild(bloqueImg);

  const contenedorTxt = document.createElement("div");
  contenedorTxt.className = "tarjeta__texto";

  const titulo = document.createElement("h3");
  titulo.appendChild(crearLineaSkeleton("titulo"));
  contenedorTxt.appendChild(titulo);

  contenedorTxt.appendChild(crearLineaSkeleton("corta"));
  contenedorTxt.appendChild(crearLineaSkeleton());
  contenedorTxt.appendChild(crearLineaSkeleton());
  contenedorTxt.appendChild(crearLineaSkeleton("media"));

  const boton = document.createElement("span");
  boton.className = "skeleton-boton";
  contenedorTxt.appendChild(boton);

  tarjeta.append(contenedorImg, contenedorTxt);
  return tarjeta;
}

function mostrarCargando() {
  if (!estado || !grid) return;
  estado.hidden = false;
  estado.className = "catalogo-estado catalogo-estado--cargando";
  estado.setAttribute("role", "status");
  estado.replaceChildren();

  const spinner = document.createElement("span");
  spinner.className = "catalogo-spinner";
  spinner.setAttribute("aria-hidden", "true");

  const mensaje = document.createElement("p");
  mensaje.textContent = "Cargando lugares...";

  estado.append(spinner, mensaje);

  const fragmento = document.createDocumentFragment();
  for (let i = 0; i < LIMITE; i += 1) {
    fragmento.appendChild(crearTarjetaSkeleton());
  }
  grid.hidden = false;
  grid.replaceChildren(fragmento);
}

function mostrarAvisoExito(mensaje) {
  if (!avisoExito) {
    avisoExito = document.createElement("div");
    avisoExito.className = "catalogo-toast";
    avisoExito.setAttribute("role", "status");
    avisoExito.setAttribute("aria-live", "polite");
    document.body.appendChild(avisoExito);
  }
  if (avisoTemporizador) clearTimeout(avisoTemporizador);
  avisoExito.textContent = mensaje;
  avisoExito.classList.add("catalogo-toast--visible");
  avisoTemporizador = setTimeout(() => {
    avisoExito?.classList.remove("catalogo-toast--visible");
  }, 2500);
}

function mostrarError(mensajeError, reintento) {
  if (!grid || !estado) return;
  grid.hidden = true;
  grid.replaceChildren();
  estado.hidden = false;
  estado.className = "catalogo-estado catalogo-estado--error";
  estado.setAttribute("role", "alert");
  estado.replaceChildren();

  const icono = document.createElement("span");
  icono.className = "catalogo-error-icono";
  icono.setAttribute("aria-hidden", "true");
  icono.innerHTML = ICONO_ERROR;

  const titulo = document.createElement("h3");
  titulo.className = "catalogo-error-titulo";
  titulo.textContent = "No pudimos cargar los lugares";

  const detalle = document.createElement("p");
  detalle.className = "catalogo-error-detalle";
  detalle.textContent = mensajeError;

  const boton = document.createElement("button");
  boton.type = "button";
  boton.className = "catalogo-reintentar";
  boton.textContent = "Reintentar";
  boton.addEventListener("click", reintento);

  estado.append(icono, titulo, detalle, boton);
}

function mostrarVacio() {
  if (!grid || !estado) return;
  grid.hidden = true;
  grid.replaceChildren();
  estado.hidden = false;
  estado.className = "catalogo-estado";
  estado.setAttribute("role", "status");
  estado.replaceChildren();

  const mensaje = document.createElement("p");
  mensaje.textContent = "No se encontraron lugares con los filtros seleccionados.";

  const limpiar = document.createElement("button");
  limpiar.type = "button";
  limpiar.className = "catalogo-reintentar";
  limpiar.textContent = "Limpiar filtros";
  limpiar.addEventListener("click", limpiarFiltros);

  estado.append(mensaje, limpiar);
}

function mostrarExito(lugares) {
  if (!estado || !grid) return;
  estado.hidden = true;
  estado.replaceChildren();
  grid.hidden = false;
  renderizarTarjetas(lugares);
  mostrarAvisoExito("✓ Lugares cargados correctamente");
}

function actualizarPaginacion() {
  if (btnAnterior) btnAnterior.disabled = paginaActual <= 1;
  if (btnSiguiente) btnSiguiente.disabled = paginaActual >= totalPaginas;
  if (indicador) {
    indicador.textContent = `Pagina ${paginaActual} de ${totalPaginas}`;
  }
}

function cambiarPagina(nuevaPagina) {
  if (nuevaPagina >= 1 && nuevaPagina <= totalPaginas) {
    paginaActual = nuevaPagina;
    document.querySelector(".catalogo")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    mostrarPaginaActual();
    guardarEstado();
  }
}

async function cargarCatalogo() {
  mostrarCargando();
  try {
    const respuesta = await pedirJSON(API_URL);
    if (!respuesta.ok) throw new Error(`Error en el servidor (${respuesta.status})`);

    const datos = await respuesta.json();
    if (!Array.isArray(datos)) {
      throw new Error("La API no devolvió una lista válida.");
    }

    todosLosLugares = datos.map(normalizarLugar).filter(Boolean);

    let paginaInicial = 1;
    if (!estadoRestaurado) {
      estadoRestaurado = true;
      const guardado = leerEstadoGuardado();
      if (guardado) {
        restaurarFiltrosGuardados(guardado);
        paginaInicial = Number.isInteger(guardado.pagina) ? guardado.pagina : 1;
        const volvio = guardado.desdeFicha === true || volvioPorHistorial();
        if (volvio && Number.isFinite(guardado.scrollY)) {
          scrollPendiente = guardado.scrollY;
        }
      }
    }

    datosCargados = true;
    aplicarFiltros(paginaInicial);
    aplicarScrollPendiente();
  } catch (error) {
    console.error("Error al cargar lugares:", error);
    const msg = error instanceof Error ? error.message : "Error desconocido";
    mostrarError(msg, cargarCatalogo);
  }
}

for (const clave of CLAVES_FILTRO) {
  const select = selectores[clave];
  if (!select) continue;
  select.addEventListener("change", (e) => {
    filtrosActivos[clave] = e.target.value;
    aplicarFiltros();
  });
}

chkSoloFavoritos?.addEventListener("change", () => {
  filtrosActivos.soloFavoritos = chkSoloFavoritos.checked;
  aplicarFiltros();
});

grid?.addEventListener("click", (e) => {
  const btn = e.target.closest(".btn-fav");
  if (btn?.dataset.id) {
    toggleFavorito(btn.dataset.id);
    return;
  }

  const enlace = e.target.closest(".boton__vermas");
  if (enlace) {
    const id = enlace.dataset.id;
    const lugar = todosLosLugares.find(l => l.id === id);
    if (lugar) {
      abrirModal(lugar);
      saliendoAFicha = true;
      guardarEstado();
    }
    return;
  }
});

btnAnterior?.addEventListener("click", () => cambiarPagina(paginaActual - 1));
btnSiguiente?.addEventListener("click", () => cambiarPagina(paginaActual + 1));

window.addEventListener("pagehide", guardarEstado);

function marcarRegreso() {
  saliendoAFicha = false;
  guardarEstado();
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") marcarRegreso();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) marcarRegreso();
});

if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}

cargarCatalogo();
