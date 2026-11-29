// Planificador de rutas de EcoRuta. Todo va dentro de (() => { ... })() para que
// ninguna variable quede global y no choque con catalogo.ts ni recomendados.ts.
(() => {
  interface Lugar {
    id: string;
    nombre: string;
    descripcion: string;
    sector: string;
    categoria: string;
    calificacion: number | null;
    googleMapsUrl: string;
    imagen: string;
    lat: number | null; // null = el lugar aún no tiene coordenadas
    lng: number | null;
  }
  type Modo = "foot" | "bike";
  interface Resultado {
    puntos: [number, number][]; // [lat, lng] de la línea a dibujar
    metros: number;
    segundos: number | null; // null = no hay tiempo confiable (ruta aproximada)
    aproximada: boolean;
  }

  const API_URL: string = "https://6ad7dc9f95e98f36aef2d123.mockapi.io/api/v1/lugares";
  const TIEMPO_MAXIMO_MS: number = 10000;
  const IMAGEN_RESPALDO: string = "../assets/imagenes/Temuco-paisaje-1.webp";
  const SERVICIO_RUTAS: string = "https://routing.openstreetmap.de";
  const CENTRO_TEMUCO: [number, number] = [-38.739, -72.59];

  // Cada modo usa su propio servidor/perfil de rutas (no hay perfil de auto).
  const MODOS: Record<Modo, { etiqueta: string; servidor: string; color: string; trazo: string }> = {
    foot: { etiqueta: "Caminata", servidor: "routed-foot", color: "#1F7A4D", trazo: "10 8" },
    bike: { etiqueta: "Bicicleta", servidor: "routed-bike", color: "#1D6FA5", trazo: "" },
  };

  const L = (window as any).L; // Leaflet (cargado por CDN en mapa.html)
  const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

  let lugares: Lugar[] = [];
  let paradas: string[] = []; // ids en el orden del recorrido
  let modo: Modo = "foot";
  let mapa: any = null;
  let capaMarcadores: any = null;
  let capaRuta: any = null;
  let numeroSolicitud: number = 0; // para ignorar respuestas viejas

  // ---------- utilidades ----------
  function texto(v: unknown): string {
    return typeof v === "string" ? v.trim() : "";
  }

  // "pendiente", "" o null devuelven null; solo números válidos pasan.
  function coordenada(v: unknown, max: number): number | null {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    return Number.isFinite(n) && Math.abs(n) <= max ? n : null;
  }

  function crear<K extends keyof HTMLElementTagNameMap>(
    etiqueta: K, clase?: string, contenido?: string
  ): HTMLElementTagNameMap[K] {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (contenido !== undefined) el.textContent = contenido;
    return el;
  }

  async function pedirJSON(url: string): Promise<any> {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
    try {
      const r = await fetch(url, { signal: control.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally {
      clearTimeout(reloj);
    }
  }

  function normalizar(c: any): Lugar | null {
    if (!c || typeof c !== "object" || c.id === undefined || c.id === null) return null;
    const imagen = texto(c.image);
    return {
      id: String(c.id),
      nombre: texto(c.name) || "Lugar sin nombre",
      descripcion: texto(c.description),
      sector: texto(c.sector) || "Temuco",
      categoria: texto(c.categoria) || "Lugar natural",
      calificacion: c.calificacion ? Number(c.calificacion) : null,
      googleMapsUrl: texto(c.googleMapsUrl),
      imagen: /^https?:\/\//i.test(imagen) ? imagen : IMAGEN_RESPALDO,
      lat: coordenada(c.lat, 90),
      lng: coordenada(c.lng, 180),
    };
  }

  const tieneUbicacion = (l: Lugar): boolean => l.lat !== null && l.lng !== null;
  const buscarLugar = (id: string): Lugar | undefined => lugares.find((l) => l.id === id);
  const lugaresDeParadas = (): Lugar[] =>
    paradas.map(buscarLugar).filter((l): l is Lugar => l !== undefined);

  function formatoDistancia(m: number): string {
    return m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(1).replace(".", ",") + " km";
  }
  function formatoTiempo(s: number): string {
    const min = Math.max(1, Math.round(s / 60));
    return min < 60 ? min + " min" : Math.floor(min / 60) + " h " + (min % 60) + " min";
  }

  // ---------- mensajes ----------
  function mensajeRuta(t: string): void {
    $("estado-ruta").textContent = t;
  }

  function estadoLugares(t: string, reintento?: () => void): void {
    const caja = $("estado-lugares");
    caja.textContent = t;
    if (reintento) {
      const b = crear("button", "btn-reintentar", "Reintentar");
      b.type = "button";
      b.addEventListener("click", reintento);
      caja.append(" ", b);
    }
  }

  // ---------- lista de lugares ----------
  function pasaFiltros(l: Lugar): boolean {
    const q = $<HTMLInputElement>("buscador").value.trim().toLowerCase();
    const sector = $<HTMLSelectElement>("filtro-sector").value;
    const cat = $<HTMLSelectElement>("filtro-categoria").value;
    return (
      (sector === "todos" || l.sector === sector) &&
      (cat === "todas" || l.categoria === cat) &&
      (q === "" || (l.nombre + " " + l.descripcion).toLowerCase().includes(q))
    );
  }

  function llenarSelect(id: string, valores: string[]): void {
    const sel = $<HTMLSelectElement>(id);
    const actual = sel.value;
    while (sel.options.length > 1) sel.remove(1); // deja la opción "Todos/Todas"
    [...new Set(valores)].sort().forEach((v) => sel.add(new Option(v, v)));
    sel.value = [...sel.options].some((o) => o.value === actual) ? actual : sel.options[0].value;
  }

  function renderLugares(): void {
    const lista = $("lista-lugares");
    lista.replaceChildren();
    const visibles = lugares.filter(pasaFiltros);
    if (lugares.length === 0) return; // el mensaje lo pone cargarLugares()
    estadoLugares(visibles.length === 0 ? "Ningún lugar coincide con tu búsqueda." : "");

    visibles.forEach((l) => {
      const item = crear("li", "lugar");
      const img = crear("img");
      img.src = l.imagen;
      img.alt = "";
      img.loading = "lazy";
      img.onerror = () => { img.onerror = null; img.src = IMAGEN_RESPALDO; };

      const info = crear("div", "lugar__info");
      info.append(crear("strong", "", l.nombre));
      const meta = l.categoria + " · " + l.sector + (l.calificacion ? " · ★ " + l.calificacion : "");
      info.append(crear("span", "", meta));

      const btn = crear("button", "btn-lugar");
      btn.type = "button";
      if (!tieneUbicacion(l)) {
        btn.textContent = "Sin ubicación en el mapa";
        btn.disabled = true;
      } else if (paradas.includes(l.id)) {
        btn.textContent = "Quitar";
        btn.classList.add("quitar");
        btn.addEventListener("click", () => quitarParada(l.id));
      } else {
        btn.textContent = "Agregar al recorrido";
        btn.addEventListener("click", () => agregarParada(l.id));
      }
      info.append(btn);
      item.append(img, info);
      lista.append(item);
    });
  }

  // ---------- paradas ----------
  function agregarParada(id: string): void {
    const l = buscarLugar(id);
    if (!l || !tieneUbicacion(l) || paradas.includes(id)) return; // sin duplicados
    paradas.push(id);
    actualizarTodo(true);
  }

  function quitarParada(id: string): void {
    paradas = paradas.filter((p) => p !== id);
    actualizarTodo(true);
  }

  function moverParada(i: number, delta: number): void {
    const j = i + delta;
    if (j < 0 || j >= paradas.length) return;
    [paradas[i], paradas[j]] = [paradas[j], paradas[i]];
    actualizarTodo(false);
  }

  function renderParadas(): void {
    const ol = $("lista-paradas");
    ol.replaceChildren();
    $("paradas-vacio").hidden = paradas.length > 0;
    lugaresDeParadas().forEach((l, i) => {
      const li = crear("li", "parada");
      li.append(crear("span", "parada__nombre", l.nombre));
      const acciones = crear("span", "parada__acciones");
      const hacerBtn = (txt: string, etiqueta: string, fn: () => void, off: boolean): HTMLButtonElement => {
        const b = crear("button", "", txt);
        b.type = "button";
        b.setAttribute("aria-label", etiqueta + " " + l.nombre);
        b.disabled = off;
        b.addEventListener("click", fn);
        return b;
      };
      acciones.append(
        hacerBtn("↑", "Subir", () => moverParada(i, -1), i === 0),
        hacerBtn("↓", "Bajar", () => moverParada(i, 1), i === paradas.length - 1),
        hacerBtn("✕", "Quitar", () => quitarParada(l.id), false)
      );
      li.append(acciones);
      ol.append(li);
    });
  }

  // ---------- mapa ----------
  function contenidoPopup(l: Lugar): HTMLElement {
    const caja = crear("div", "popup");
    caja.append(crear("strong", "", l.nombre), crear("p", "", l.categoria + " · " + l.sector));
    if (l.descripcion) {
      caja.append(crear("p", "", l.descripcion.length > 140 ? l.descripcion.slice(0, 137) + "…" : l.descripcion));
    }
    if (/^https?:\/\//i.test(l.googleMapsUrl)) {
      const a = crear("a", "", "Ver en Google Maps");
      a.href = l.googleMapsUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      caja.append(a);
    }
    const b = crear("button", "btn-lugar", paradas.includes(l.id) ? "Quitar del recorrido" : "Agregar al recorrido");
    b.type = "button";
    b.addEventListener("click", () => {
      mapa.closePopup();
      paradas.includes(l.id) ? quitarParada(l.id) : agregarParada(l.id);
    });
    caja.append(b);
    return caja;
  }

  function renderMarcadores(): void {
    capaMarcadores.clearLayers();
    lugares.filter(tieneUbicacion).forEach((l) => {
      const n = paradas.indexOf(l.id) + 1; // 0 si no está seleccionado
      const icono = L.divIcon({
        className: "",
        html: n > 0 ? '<span class="pin pin--sel">' + n + "</span>" : '<span class="pin"></span>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14],
      });
      L.marker([l.lat, l.lng], { icon: icono, title: l.nombre })
        .bindPopup(() => contenidoPopup(l))
        .addTo(capaMarcadores);
    });
  }

  function ajustarZoom(): void {
    const pts = lugaresDeParadas().map((l) => [l.lat, l.lng]);
    if (pts.length === 0) mapa.setView(CENTRO_TEMUCO, 12);
    else if (pts.length === 1) mapa.setView(pts[0], 15);
    else mapa.fitBounds(pts, { padding: [40, 40] });
  }

  // ---------- rutas ----------
  async function rutaReal(puntos: Lugar[], m: Modo): Promise<Resultado> {
    const coords = puntos.map((p) => p.lng + "," + p.lat).join(";");
    // OSRM espera longitud,latitud (al revés que Leaflet)
    const url = SERVICIO_RUTAS + "/" + MODOS[m].servidor + "/route/v1/" + m + "/" + coords +
      "?overview=full&geometries=geojson";
    const d = await pedirJSON(url);
    const r = d && d.code === "Ok" && d.routes && d.routes[0];
    if (!r) throw new Error("El servicio no devolvió ruta.");
    return {
      puntos: r.geometry.coordinates.map((c: number[]) => [c[1], c[0]]) as [number, number][],
      metros: r.distance,
      segundos: r.duration,
      aproximada: false,
    };
  }

  // Respaldo: línea recta. La distancia es real (en línea recta) pero NO damos tiempo.
  function rutaRecta(puntos: Lugar[]): Resultado {
    const rad = Math.PI / 180;
    let metros = 0;
    for (let i = 1; i < puntos.length; i++) {
      const a = puntos[i - 1], b = puntos[i];
      const dLat = ((b.lat as number) - (a.lat as number)) * rad;
      const dLng = ((b.lng as number) - (a.lng as number)) * rad;
      const h = Math.sin(dLat / 2) ** 2 +
        Math.cos((a.lat as number) * rad) * Math.cos((b.lat as number) * rad) * Math.sin(dLng / 2) ** 2;
      metros += 12742000 * Math.asin(Math.sqrt(h));
    }
    return { puntos: puntos.map((p) => [p.lat, p.lng] as [number, number]), metros, segundos: null, aproximada: true };
  }

  function dibujarRuta(res: Resultado | null): void {
    if (capaRuta) { mapa.removeLayer(capaRuta); capaRuta = null; }
    if (!res) return;
    const m = MODOS[modo];
    capaRuta = L.polyline(res.puntos, {
      color: res.aproximada ? "#666666" : m.color,
      weight: 5,
      opacity: 0.85,
      dashArray: res.aproximada ? "3 9" : m.trazo,
    }).addTo(mapa);
  }

  function resumen(res: Resultado | null): void {
    $("res-cantidad").textContent = String(paradas.length);
    $("res-modo").textContent = MODOS[modo].etiqueta;
    $("res-distancia").textContent = res ? (res.aproximada ? "≈ " : "") + formatoDistancia(res.metros) : "—";
    $("res-tiempo").textContent = res && res.segundos !== null ? formatoTiempo(res.segundos) : "—";
  }

  async function calcularRuta(): Promise<void> {
    const id = ++numeroSolicitud;
    const puntos = lugaresDeParadas();
    if (puntos.length < 2) {
      dibujarRuta(null);
      resumen(null);
      mensajeRuta(puntos.length === 0
        ? "Agrega al menos dos lugares para crear tu ruta."
        : "Agrega un segundo lugar para calcular la ruta.");
      return;
    }
    mensajeRuta("Calculando ruta…");
    let res: Resultado;
    let aviso = "";
    try {
      res = await rutaReal(puntos, modo);
    } catch {
      res = rutaRecta(puntos);
      aviso = "No pudimos calcular la ruta por calles ahora. Mostramos una línea recta aproximada (sin tiempo estimado).";
    }
    if (id !== numeroSolicitud) return; // llegó tarde: el usuario ya cambió algo
    dibujarRuta(res);
    resumen(res);
    mensajeRuta(aviso || "Recorrido generado correctamente.");
  }

  // ---------- flujo general ----------
  function actualizarTodo(ajustar: boolean): void {
    renderLugares();
    renderParadas();
    if (mapa) {
      renderMarcadores();
      if (ajustar) ajustarZoom();
      void calcularRuta();
    }
  }

  function cambiarModo(nuevo: Modo): void {
    modo = nuevo;
    document.querySelectorAll<HTMLButtonElement>(".modo").forEach((b) => {
      const activo = b.dataset.modo === nuevo;
      b.classList.toggle("activo", activo);
      b.setAttribute("aria-pressed", String(activo));
    });
    actualizarTodo(false); // recalcula con el perfil del nuevo modo
  }

  async function cargarLugares(): Promise<void> {
    estadoLugares("Cargando lugares…");
    $("lista-lugares").replaceChildren();
    try {
      const datos = await pedirJSON(API_URL);
      if (!Array.isArray(datos)) throw new Error("Respuesta inválida");
      lugares = datos.map(normalizar).filter((l): l is Lugar => l !== null);
    } catch {
      lugares = [];
      estadoLugares("No pudimos cargar los lugares. Revisa tu conexión e inténtalo de nuevo.", () => void cargarLugares());
      actualizarTodo(false);
      return;
    }
    if (lugares.length === 0) estadoLugares("Todavía no hay lugares disponibles.");
    else estadoLugares("");
    llenarSelect("filtro-sector", lugares.map((l) => l.sector));
    llenarSelect("filtro-categoria", lugares.map((l) => l.categoria));
    paradas = paradas.filter((id) => buscarLugar(id)); // descarta ids que ya no existan
    actualizarTodo(true);
  }

  function limpiar(): void {
    paradas = [];
    $<HTMLInputElement>("buscador").value = "";
    $<HTMLSelectElement>("filtro-sector").value = "todos";
    $<HTMLSelectElement>("filtro-categoria").value = "todas";
    void cargarLugares(); // vuelve a consultar MockAPI
  }

  function iniciar(): void {
    if (L) {
      mapa = L.map("mapa-ruta").setView(CENTRO_TEMUCO, 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · rutas: OSRM / FOSSGIS',
      }).addTo(mapa);
      capaMarcadores = L.layerGroup().addTo(mapa);
    } else {
      mensajeRuta("No se pudo cargar el mapa. Revisa tu conexión y recarga la página.");
    }
    document.querySelectorAll<HTMLButtonElement>(".modo").forEach((b) =>
      b.addEventListener("click", () => cambiarModo(b.dataset.modo as Modo))
    );
    ["buscador", "filtro-sector", "filtro-categoria"].forEach((id) =>
      $(id).addEventListener(id === "buscador" ? "input" : "change", renderLugares)
    );
    $("btn-limpiar").addEventListener("click", limpiar);
    resumen(null);
    void cargarLugares();
  }

  iniciar();
})();
