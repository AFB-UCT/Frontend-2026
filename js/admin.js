"use strict";
(() => {
  const login = document.getElementById("form-admin-login");
  const loginSection = document.getElementById("admin-login");
  const contenido = document.getElementById("admin-contenido");
  const usuario = document.getElementById("admin-usuario");
  const clave = document.getElementById("admin-clave");
  const loginError = document.getElementById("admin-login-error");
  const btnCerrarSesion = document.getElementById("btn-cerrar-sesion");
  const CLAVE_SESION = "ecoruta-admin-autenticado";
  const USUARIO_ADMIN = "admin";
  const HASH_CLAVE_ADMIN = "87a35c9fc0752e4328e85fa25fbee6eba0f50bad8dacead2ae594c6de4e691c0";
  let panelInicializado = false;

  function mostrarPanel(autenticado) {
    loginSection.hidden = autenticado;
    contenido.hidden = !autenticado;
    if (autenticado && !panelInicializado) {
      panelInicializado = true;
      iniciarPanelAdmin();
    }
  }

  login.addEventListener("submit", async (event) => {
    event.preventDefault();
    loginError.hidden = true;

    if (!window.crypto?.subtle) {
      loginError.textContent = "El navegador no permite validar la contraseña. Abre el proyecto desde localhost o HTTPS.";
      loginError.hidden = false;
      return;
    }

    try {
      const bytes = new TextEncoder().encode(clave.value);
      const digest = await window.crypto.subtle.digest("SHA-256", bytes);
      const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const usuarioValido = usuario.value.trim().toLowerCase() === USUARIO_ADMIN;

      if (usuarioValido && hash === HASH_CLAVE_ADMIN) {
        sessionStorage.setItem(CLAVE_SESION, "true");
        login.reset();
        mostrarPanel(true);
      } else {
        loginError.textContent = "Usuario o contraseña incorrectos.";
        loginError.hidden = false;
        clave.select();
      }
    } catch (error) {
      console.error("Error validando el acceso administrativo:", error);
      loginError.textContent = "No se pudo validar el acceso. Intenta nuevamente.";
      loginError.hidden = false;
    }
  });

  btnCerrarSesion.addEventListener("click", () => {
    sessionStorage.removeItem(CLAVE_SESION);
    mostrarPanel(false);
    usuario.focus();
  });

  function iniciarPanelAdmin() {
  const api = window.EcoRutaSolicitudes;
  if (!api) return;

  const statPendientes = document.getElementById("stat-pendientes");
  const statEmpPendientes = document.getElementById("stat-emp-pendientes");
  const statEvtPendientes = document.getElementById("stat-evt-pendientes");
  const statPublicados = document.getElementById("stat-publicados");

  const tabsVista = document.querySelectorAll(".vista-tab");
  const tabsSugerencias = document.querySelectorAll(".sugerencias-tab");
  const barraVistasSugerencias = document.getElementById("admin-sugerencias-vistas");
  const filtroTipo = document.getElementById("filtro-tipo");
  const filtroEstado = document.getElementById("filtro-estado");
  const grupoFiltroEstado = document.getElementById("grupo-filtro-estado");
  const filtros = document.querySelector(".admin__filtros");
  const inputBusqueda = document.getElementById("admin-busqueda");

  const alerta = document.getElementById("admin-alerta");
  const listaContenedor = document.getElementById("admin-lista");
  const vacioMensaje = document.getElementById("admin-vacio");
  const sugerenciasLista = document.getElementById("admin-sugerencias-lista");
  const sugerenciasAlerta = document.getElementById("admin-sugerencias-alerta");
  const sugerenciasVacio = document.getElementById("admin-sugerencias-vacio");
  const btnDemo = document.getElementById("btn-cargar-demo");
  const btnActualizar = document.getElementById("btn-actualizar");

  let vistaActual = "solicitudes";
  let vistaSugerenciasActual = "nuevas";
  let temporizadorAlerta = null;
  let solicitudesEmprendimientos = [];
  let solicitudesEventos = [];
  let sugerencias = [];
  let cargando = false;
  let cargandoSugerencias = false;
  let errorSugerencias = "";

  function mostrarAlerta(mensaje, tipo = "exito") {
    if (!alerta) return;
    alerta.hidden = false;
    alerta.textContent = mensaje;
    alerta.classList.remove("admin__alerta--aviso", "admin__alerta--error");
    if (tipo === "aviso") alerta.classList.add("admin__alerta--aviso");
    if (tipo === "error") alerta.classList.add("admin__alerta--error");

    if (temporizadorAlerta) {
      clearTimeout(temporizadorAlerta);
    }
    temporizadorAlerta = setTimeout(() => {
      alerta.hidden = true;
      alerta.textContent = "";
      alerta.classList.remove("admin__alerta--aviso", "admin__alerta--error");
    }, 4500);
  }

  function formatearFechaHora(iso) {
    if (!iso) return "";
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) return "";
    return fecha.toLocaleString("es-CL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function formatearFechaCorta(isoDate) {
    const partes = String(isoDate || "").split("-");
    if (partes.length !== 3) return isoDate || "";
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  function etiquetaEstado(estado) {
    if (estado === "aprobado") return "Aprobada";
    if (estado === "rechazado") return "Rechazada";
    return "Pendiente";
  }

  function crearLineaDetalle(etiqueta, valor) {
    const p = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = `${etiqueta}: `;
    const span = document.createElement("span");
    span.textContent = valor;
    p.append(strong, span);
    return p;
  }

  function actualizarResumen() {
    const empPendientes = solicitudesEmprendimientos.filter((s) => s.estado === "pendiente").length;
    const evtPendientes = solicitudesEventos.filter((s) => s.estado === "pendiente").length;
    const pubEmp = solicitudesEmprendimientos.filter((s) => s.estado === "aprobado").length;
    const pubEvt = solicitudesEventos.filter((s) => s.estado === "aprobado").length;

    if (statPendientes) statPendientes.textContent = String(empPendientes + evtPendientes);
    if (statEmpPendientes) statEmpPendientes.textContent = String(empPendientes);
    if (statEvtPendientes) statEvtPendientes.textContent = String(evtPendientes);
    if (statPublicados) statPublicados.textContent = String(pubEmp + pubEvt);
  }

  function coincideBusqueda(item, consulta) {
    if (!consulta) return true;
    const texto = [
      item.nombre,
      item.responsable,
      item.emprendimiento,
      item.categoria,
      item.sector,
      item.lugar,
      item.correo,
      item.descripcion
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return texto.includes(consulta);
  }

  function construirDetallesTarjeta(item) {
    const detalles = document.createElement("div");
    detalles.className = "solicitud-card__detalles";

    if (item.tipo === "emprendimiento") {
      detalles.append(
        crearLineaDetalle("Categoría", item.categoria || "Sin categoría"),
        crearLineaDetalle("Sector", item.sector || "Sin sector"),
        crearLineaDetalle("Teléfono", item.telefono || "No indicado"),
        crearLineaDetalle("Correo", item.correo || "No indicado")
      );
    } else {
      detalles.append(
        crearLineaDetalle("Emprendimiento", item.emprendimiento || "No indicado"),
        crearLineaDetalle("Lugar / sector", item.lugar || "No indicado"),
        crearLineaDetalle("Fecha", formatearFechaCorta(item.fecha)),
        crearLineaDetalle("Horario", `${item.inicio || "--:--"} - ${item.fin || "--:--"}`)
      );
    }
    return detalles;
  }

  function bloquearBotonesCard(card, bloquear) {
    card.querySelectorAll("button").forEach((btn) => {
      btn.disabled = bloquear;
    });
  }

  async function ejecutarAccion(card, accionFn, mensajeOk) {
    bloquearBotonesCard(card, true);
    try {
      await accionFn();
      await cargarDatos();
      if (mensajeOk) {
        mostrarAlerta(mensajeOk.texto, mensajeOk.tipo || "exito");
      }
    } catch (error) {
      console.error("Error ejecutando acción administrativa:", error);
      mostrarAlerta("Error al guardar los cambios en la API. Intenta nuevamente.", "error");
      bloquearBotonesCard(card, false);
    }
  }

  function crearPanelRechazoInline(item, accionesContenedor, card) {
    if (card.querySelector(".rechazo-inline")) return;

    const panel = document.createElement("div");
    panel.className = "rechazo-inline";

    const label = document.createElement("label");
    const inputId = `motivo-${item.tipo}-${item.id}`;
    label.setAttribute("for", inputId);
    label.textContent = "Motivo del rechazo (opcional):";

    const input = document.createElement("input");
    input.type = "text";
    input.id = inputId;
    input.placeholder = "Ej: Falta completar datos de contacto o fecha inválida";

    const botones = document.createElement("div");
    botones.className = "rechazo-inline__botones";

    const btnConfirmar = document.createElement("button");
    btnConfirmar.type = "button";
    btnConfirmar.className = "btn-rechazar";
    btnConfirmar.textContent = "Confirmar rechazo";
    btnConfirmar.addEventListener("click", () => {
      ejecutarAccion(
        card,
        () => api.rechazarSolicitud(item.tipo, item.id, input.value),
        { texto: `Solicitud "${item.nombre}" rechazada.`, tipo: "aviso" }
      );
    });

    const btnCancelar = document.createElement("button");
    btnCancelar.type = "button";
    btnCancelar.className = "admin-btn admin-btn--secundario";
    btnCancelar.textContent = "Cancelar";
    btnCancelar.addEventListener("click", () => {
      panel.remove();
      accionesContenedor.hidden = false;
    });

    botones.append(btnConfirmar, btnCancelar);
    panel.append(label, input, botones);
    accionesContenedor.hidden = true;
    card.appendChild(panel);
    input.focus();
  }

  function crearTarjetaSolicitud(item) {
    const card = document.createElement("article");
    card.className = `solicitud-card solicitud-card--${item.estado}`;

    const top = document.createElement("div");
    top.className = "solicitud-card__top";

    const badges = document.createElement("div");
    badges.className = "solicitud-card__badges";

    const badgeTipo = document.createElement("span");
    badgeTipo.className = `badge badge--${item.tipo}`;
    badgeTipo.textContent = item.tipo === "emprendimiento" ? "Emprendimiento" : "Evento";

    const badgeEstado = document.createElement("span");
    badgeEstado.className = `badge badge--${item.estado}`;
    badgeEstado.textContent = etiquetaEstado(item.estado);

    badges.append(badgeTipo, badgeEstado);

    const fecha = document.createElement("span");
    fecha.className = "solicitud-card__fecha";
    fecha.textContent = item.fechaSolicitud
      ? `Enviada: ${formatearFechaHora(item.fechaSolicitud)}`
      : `ID #${item.id}`;

    top.append(badges, fecha);

    const titulo = document.createElement("h3");
    titulo.className = "solicitud-card__titulo";
    titulo.textContent = item.nombre;

    const subtitulo = document.createElement("p");
    subtitulo.className = "solicitud-card__subtitulo";
    subtitulo.textContent =
      item.tipo === "emprendimiento"
        ? `Responsable: ${item.responsable}`
        : `Organiza: ${item.emprendimiento}`;

    const detalles = construirDetallesTarjeta(item);
    card.append(top, titulo, subtitulo, detalles);

    if (item.descripcion) {
      const desc = document.createElement("p");
      desc.className = "solicitud-card__descripcion";
      desc.textContent = item.descripcion;
      card.appendChild(desc);
    }

    if (item.tipo === "emprendimiento" && item.enlace && /^https?:\/\//i.test(item.enlace)) {
      const link = document.createElement("a");
      link.href = item.enlace;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "solicitud-card__enlace";
      link.textContent = item.enlace;
      card.appendChild(link);
    }

    if (item.estado === "rechazado" && item.motivoRechazo) {
      const motivo = document.createElement("p");
      motivo.className = "solicitud-card__motivo";
      motivo.textContent = `Motivo: ${item.motivoRechazo}`;
      card.appendChild(motivo);
    }

    const acciones = document.createElement("div");
    acciones.className = "solicitud-card__acciones";

    if (item.estado === "pendiente") {
      const btnAprobar = document.createElement("button");
      btnAprobar.type = "button";
      btnAprobar.className = "btn-aprobar";
      btnAprobar.textContent = "Aceptar y publicar";
      btnAprobar.addEventListener("click", () => {
        ejecutarAccion(
          card,
          () => api.aprobarSolicitud(item.tipo, item.id),
          { texto: `"${item.nombre}" fue aprobado y publicado en el sitio.` }
        );
      });

      const btnRechazar = document.createElement("button");
      btnRechazar.type = "button";
      btnRechazar.className = "btn-rechazar";
      btnRechazar.textContent = "Rechazar";
      btnRechazar.addEventListener("click", () => {
        crearPanelRechazoInline(item, acciones, card);
      });

      acciones.append(btnAprobar, btnRechazar);
    } else if (item.estado === "aprobado") {
      const linkSitio = document.createElement("a");
      linkSitio.href = item.tipo === "emprendimiento" ? "emprendimientos.html" : "horarios.html";
      linkSitio.className = "btn-ver-sitio";
      linkSitio.textContent = "Ver en sitio";

      const btnRetirar = document.createElement("button");
      btnRetirar.type = "button";
      btnRetirar.className = "btn-rechazar";
      btnRetirar.textContent = "Retirar publicación";
      btnRetirar.addEventListener("click", () => {
        ejecutarAccion(
          card,
          () => api.despublicarItem(item.tipo, item.id),
          { texto: `"${item.nombre}" fue retirado de la vista pública.`, tipo: "aviso" }
        );
      });

      acciones.append(linkSitio, btnRetirar);
    } else {
      const btnReaprobar = document.createElement("button");
      btnReaprobar.type = "button";
      btnReaprobar.className = "btn-aprobar";
      btnReaprobar.textContent = "Aprobar y publicar";
      btnReaprobar.addEventListener("click", () => {
        ejecutarAccion(
          card,
          () => api.aprobarSolicitud(item.tipo, item.id),
          { texto: `"${item.nombre}" fue aprobado y publicado en el sitio.` }
        );
      });

      const btnEliminar = document.createElement("button");
      btnEliminar.type = "button";
      btnEliminar.className = "btn-rechazar";
      btnEliminar.textContent = "Eliminar registro";
      btnEliminar.addEventListener("click", () => {
        ejecutarAccion(
          card,
          () => api.eliminarSolicitud(item.tipo, item.id),
          { texto: `Registro "${item.nombre}" eliminado de la API.`, tipo: "aviso" }
        );
      });

      acciones.append(btnReaprobar, btnEliminar);
    }

    card.appendChild(acciones);
    return card;
  }

  function obtenerElementosFiltrados() {
    const tipo = filtroTipo ? filtroTipo.value : "todos";
    const estado = filtroEstado ? filtroEstado.value : "pendiente";
    const consulta = (inputBusqueda ? inputBusqueda.value : "").trim().toLowerCase();

    const todos = [...solicitudesEmprendimientos, ...solicitudesEventos];
    todos.sort((a, b) => {
      const tA = new Date(a.fechaSolicitud || 0).getTime();
      const tB = new Date(b.fechaSolicitud || 0).getTime();
      return tB - tA;
    });

    if (vistaActual === "publicados") {
      return todos
        .filter((item) => item.estado === "aprobado")
        .filter((item) => tipo === "todos" || item.tipo === tipo)
        .filter((item) => coincideBusqueda(item, consulta));
    }

    return todos
      .filter((item) => tipo === "todos" || item.tipo === tipo)
      .filter((item) => estado === "todos" || item.estado === estado)
      .filter((item) => coincideBusqueda(item, consulta));
  }

  function crearTarjetaSugerencia(item) {
    const card = document.createElement("article");
    card.className = "sugerencia-card";

    const top = document.createElement("div");
    top.className = "solicitud-card__top";

    const titulo = document.createElement("h3");
    titulo.className = "solicitud-card__titulo";
    titulo.textContent = item["mail-subject"] || "Sin asunto";

    const fecha = item.createdAt ? new Date(item.createdAt) : null;
    const fechaTexto = fecha && !Number.isNaN(fecha.getTime())
      ? fecha.toLocaleString("es-CL", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        })
      : `ID #${item.id || "—"}`;
    const meta = document.createElement("span");
    meta.className = "solicitud-card__fecha";
    meta.textContent = fechaTexto;

    const estadoLectura = document.createElement("span");
    estadoLectura.className = `badge ${item.leida ? "badge--aprobado" : "badge--pendiente"}`;
    estadoLectura.textContent = item.leida ? "Leída" : "Nueva";
    top.append(titulo, estadoLectura, meta);

    const remitente = document.createElement("p");
    remitente.className = "solicitud-card__subtitulo";
    remitente.textContent = item.name || "Remitente sin nombre";

    const correo = document.createElement("a");
    correo.className = "sugerencia-card__correo";
    correo.href = `mailto:${item.mail || ""}`;
    correo.textContent = item.mail || "Sin correo";

    const mensaje = document.createElement("p");
    mensaje.className = "solicitud-card__descripcion sugerencia-card__mensaje";
    mensaje.textContent = item["mail-body"] || "Sin mensaje";

    const acciones = document.createElement("div");
    acciones.className = "solicitud-card__acciones";

    const btnLeida = document.createElement("button");
    btnLeida.type = "button";
    btnLeida.className = item.leida ? "admin-btn admin-btn--secundario" : "btn-aprobar";
    btnLeida.textContent = item.leida ? "Marcar como nueva" : "Marcar como leída";
    btnLeida.addEventListener("click", () => {
      const nuevoEstado = !Boolean(item.leida);
      ejecutarAccionSugerencia(
        card,
        () => api.actualizarEstadoSugerencia(item, nuevoEstado),
        nuevoEstado ? "Sugerencia marcada como leída." : "Sugerencia movida a nuevas."
      );
    });

    const btnEliminar = document.createElement("button");
    btnEliminar.type = "button";
    btnEliminar.className = "btn-rechazar";
    btnEliminar.textContent = "Eliminar";
    btnEliminar.addEventListener("click", () => {
      if (!window.confirm("¿Quieres eliminar esta sugerencia o reporte? Esta acción no se puede deshacer.")) {
        return;
      }
      ejecutarAccionSugerencia(
        card,
        () => api.eliminarSugerencia(item.id),
        "Sugerencia eliminada."
      );
    });

    acciones.append(btnLeida, btnEliminar);
    card.append(top, remitente, correo, mensaje, acciones);
    return card;
  }

  async function ejecutarAccionSugerencia(card, accion, mensajeOk) {
    card.querySelectorAll("button").forEach((boton) => {
      boton.disabled = true;
    });
    try {
      await accion();
      await cargarSugerencias();
      mostrarAlerta(mensajeOk);
    } catch (error) {
      console.error("Error actualizando sugerencia:", error);
      card.querySelectorAll("button").forEach((boton) => {
        boton.disabled = false;
      });
      const detalle = error instanceof Error ? error.message : String(error);
      mostrarAlerta(`No se pudo actualizar la sugerencia en MockAPI. ${detalle}`, "error");
    }
  }

  function renderizarSugerencias() {
    sugerenciasLista.replaceChildren();
    sugerenciasAlerta.hidden = true;
    sugerenciasAlerta.textContent = "";
    sugerenciasAlerta.classList.remove("admin__alerta--error", "admin__alerta--aviso");
    sugerenciasVacio.hidden = true;

    if (cargandoSugerencias) {
      sugerenciasAlerta.hidden = false;
      sugerenciasAlerta.textContent = "Cargando sugerencias y reportes desde MockAPI...";
      return;
    }

    if (errorSugerencias) {
      sugerenciasAlerta.hidden = false;
      sugerenciasAlerta.classList.add("admin__alerta--error");
      sugerenciasAlerta.textContent = errorSugerencias;
      return;
    }

    const sugerenciasFiltradas = sugerencias.filter((item) =>
      vistaSugerenciasActual === "leidas" ? Boolean(item.leida) : !Boolean(item.leida)
    );

    if (sugerenciasFiltradas.length === 0) {
      sugerenciasVacio.hidden = false;
      sugerenciasVacio.textContent = vistaSugerenciasActual === "leidas"
        ? "Todavía no hay sugerencias ni reportes leídos."
        : "No hay sugerencias ni reportes nuevos.";
      return;
    }

    const fragmento = document.createDocumentFragment();
    for (const item of sugerenciasFiltradas) {
      fragmento.appendChild(crearTarjetaSugerencia(item));
    }
    sugerenciasLista.appendChild(fragmento);
  }

  function renderizar() {
    actualizarResumen();
    if (!listaContenedor) return;

    const mostrandoSugerencias = vistaActual === "sugerencias";
    if (filtros) filtros.hidden = mostrandoSugerencias;
    barraVistasSugerencias.hidden = !mostrandoSugerencias;
    listaContenedor.hidden = mostrandoSugerencias;
    sugerenciasLista.hidden = !mostrandoSugerencias;

    if (mostrandoSugerencias) {
      if (vacioMensaje) vacioMensaje.hidden = true;
      renderizarSugerencias();
      return;
    }
    sugerenciasAlerta.hidden = true;
    sugerenciasVacio.hidden = true;

    if (grupoFiltroEstado) {
      grupoFiltroEstado.hidden = vistaActual === "publicados";
    }

    if (cargando) {
      listaContenedor.replaceChildren();
      if (vacioMensaje) {
        vacioMensaje.hidden = false;
        vacioMensaje.textContent = "Cargando solicitudes desde las APIs...";
      }
      return;
    }

    const items = obtenerElementosFiltrados();
    listaContenedor.replaceChildren();

    if (items.length === 0) {
      if (vacioMensaje) {
        vacioMensaje.hidden = false;
        vacioMensaje.textContent =
          vistaActual === "publicados"
            ? "No hay emprendimientos ni eventos publicados actualmente."
            : "No hay solicitudes que coincidan con los filtros actuales.";
      }
      return;
    }

    if (vacioMensaje) vacioMensaje.hidden = true;
    const fragmento = document.createDocumentFragment();
    for (const item of items) {
      fragmento.appendChild(crearTarjetaSolicitud(item));
    }
    listaContenedor.appendChild(fragmento);
  }

  async function cargarDatos(mostrarAvisoActualizado = false) {
    cargando = true;
    renderizar();

    try {
      const [emp, evt] = await Promise.all([
        api.obtenerSolicitudesEmprendimientos(),
        api.obtenerSolicitudesEventos()
      ]);
      solicitudesEmprendimientos = emp;
      solicitudesEventos = evt;
      cargando = false;
      renderizar();
      if (mostrarAvisoActualizado) {
        mostrarAlerta("Bandeja actualizada desde la API.");
      }
    } catch (error) {
      console.error("Error cargando solicitudes:", error);
      cargando = false;
      solicitudesEmprendimientos = [];
      solicitudesEventos = [];
      renderizar();
      if (vacioMensaje) {
        vacioMensaje.hidden = false;
        vacioMensaje.textContent =
          "No se pudieron obtener las solicitudes desde MockAPI. Revisa tu conexión e intenta nuevamente.";
      }
      mostrarAlerta("Error al conectar con las APIs de EcoRuta.", "error");
    }
  }

  async function cargarSugerencias() {
    cargandoSugerencias = true;
    errorSugerencias = "";
    renderizar();

    try {
      sugerencias = await api.obtenerSugerencias();
      sugerencias.sort((a, b) => {
        const fechaA = new Date(a.createdAt || 0).getTime();
        const fechaB = new Date(b.createdAt || 0).getTime();
        return fechaB - fechaA;
      });
    } catch (error) {
      console.error("Error cargando sugerencias y reportes:", error);
      sugerencias = [];
      errorSugerencias = "No se pudieron obtener las sugerencias y reportes desde MockAPI. Revisa tu conexión e intenta nuevamente.";
    } finally {
      cargandoSugerencias = false;
      renderizar();
    }
  }

  tabsVista.forEach((tab) => {
    tab.addEventListener("click", () => {
      vistaActual = tab.dataset.vista || "solicitudes";
      tabsVista.forEach((t) => {
        const activo = t === tab;
        t.classList.toggle("activo", activo);
        t.setAttribute("aria-selected", String(activo));
      });
      if (vistaActual === "sugerencias") {
        cargarSugerencias();
      } else {
        renderizar();
      }
    });
  });

  tabsSugerencias.forEach((tab) => {
    tab.addEventListener("click", () => {
      vistaSugerenciasActual = tab.dataset.sugerenciasVista || "nuevas";
      tabsSugerencias.forEach((t) => {
        const activo = t === tab;
        t.classList.toggle("activo", activo);
        t.setAttribute("aria-selected", String(activo));
      });
      renderizar();
    });
  });

  filtroTipo?.addEventListener("change", renderizar);
  filtroEstado?.addEventListener("change", renderizar);
  inputBusqueda?.addEventListener("input", renderizar);

  btnDemo?.addEventListener("click", async () => {
    btnDemo.disabled = true;
    const textoOriginal = btnDemo.textContent;
    btnDemo.textContent = "Cargando...";
    try {
      const agregados = await api.cargarSolicitudesDemo();
      await cargarDatos();
      if (agregados > 0) {
        mostrarAlerta(`Se cargaron ${agregados} solicitudes de prueba en MockAPI.`);
      } else {
        mostrarAlerta("Las solicitudes de prueba ya existían en MockAPI.", "aviso");
      }
    } catch (error) {
      console.error("Error cargando demos:", error);
      mostrarAlerta("No se pudieron cargar las solicitudes de prueba en MockAPI.", "error");
    } finally {
      btnDemo.disabled = false;
      btnDemo.textContent = textoOriginal;
    }
  });

  btnActualizar?.addEventListener("click", () => {
    if (vistaActual === "sugerencias") {
      cargarSugerencias();
    } else {
      cargarDatos(true);
    }
  });

  window.addEventListener("storage", (event) => {
    if (event.key === api.CLAVE_SYNC) {
      cargarDatos();
    }
  });

  cargarDatos();
  }

  mostrarPanel(sessionStorage.getItem(CLAVE_SESION) === "true");
})();
