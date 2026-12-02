"use strict";
(() => {
  const solicitudesApi = window.EcoRutaSolicitudes;
  const CLAVE_SYNC = solicitudesApi
    ? solicitudesApi.CLAVE_SYNC
    : "ecoruta:api:ultima-actualizacion";

  const form = document.getElementById("form-evento");
  const listaEspeciales = document.getElementById("lista-horarios-especiales");
  const estado = document.getElementById("evento-estado");
  if (!form || !listaEspeciales) return;

  const boton = form.querySelector(".formulario-evento__btn");
  const emprendimiento = document.getElementById("evento-emprendimiento");
  const nombre = document.getElementById("evento-nombre");
  const lugar = document.getElementById("evento-lugar");
  const fecha = document.getElementById("evento-fecha");
  const inicio = document.getElementById("evento-inicio");
  const fin = document.getElementById("evento-fin");
  const descripcion = document.getElementById("evento-descripcion");

  const camposObligatorios = [emprendimiento, nombre, lugar, fecha, inicio, fin];
  const todosLosCampos = [...camposObligatorios, descripcion];

  for (const campo of camposObligatorios) {
    if (!campo || !campo.parentElement) continue;
    const aviso = document.createElement("small");
    campo.parentElement.appendChild(aviso);
  }

  function mostrarError(campo, texto) {
    if (!campo || !campo.parentElement) return;
    campo.classList.add("error");
    campo.classList.remove("exito");
    const aviso = campo.parentElement.querySelector("small");
    if (aviso) {
      aviso.textContent = texto;
      aviso.className = "aviso-error";
    }
  }

  function mostrarExito(campo) {
    if (!campo || !campo.parentElement) return;
    campo.classList.remove("error");
    campo.classList.add("exito");
    const aviso = campo.parentElement.querySelector("small");
    if (aviso) {
      aviso.textContent = "Correcto";
      aviso.className = "aviso-exito";
    }
  }

  function validarTexto(campo, etiqueta, minLargo = 3) {
    const valor = campo.value.trim();
    if (valor === "") {
      mostrarError(campo, `${etiqueta} es obligatorio`);
      return false;
    }
    if (valor.length < minLargo) {
      mostrarError(campo, `Escribe al menos ${minLargo} caracteres`);
      return false;
    }
    mostrarExito(campo);
    return true;
  }

  function validarFecha() {
    if (fecha.value.trim() === "") {
      mostrarError(fecha, "La fecha es obligatoria");
      return false;
    }
    mostrarExito(fecha);
    return true;
  }

  function validarHoras() {
    const valInicio = inicio.value.trim();
    const valFin = fin.value.trim();

    let inicioOk = true;
    if (valInicio === "") {
      mostrarError(inicio, "La hora de inicio es obligatoria");
      inicioOk = false;
    } else {
      mostrarExito(inicio);
    }

    let finOk = true;
    if (valFin === "") {
      mostrarError(fin, "La hora de término es obligatoria");
      finOk = false;
    } else if (valInicio !== "" && valFin <= valInicio) {
      mostrarError(fin, "Debe ser posterior a la hora de inicio");
      finOk = false;
    } else {
      mostrarExito(fin);
    }

    return inicioOk && finOk;
  }

  async function leerEventos() {
    if (!solicitudesApi) return [];
    return await solicitudesApi.obtenerEventosPublicados();
  }

  function formatearFecha(iso) {
    const partes = String(iso).split("-");
    if (partes.length !== 3) return iso;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }

  function crearElementoEvento(ev) {
    const li = document.createElement("li");
    li.className = "evento-emprendedor";
    li.dataset.id = ev.id;

    const spanFecha = document.createElement("span");
    spanFecha.className = "fecha";
    spanFecha.textContent = formatearFecha(ev.fecha);

    const spanEvento = document.createElement("span");
    spanEvento.className = "evento";

    const titulo = document.createElement("strong");
    titulo.className = "evento-emprendedor__titulo";
    titulo.textContent = ev.nombre;

    const meta = document.createElement("span");
    meta.className = "evento-emprendedor__meta";
    meta.textContent = `${ev.emprendimiento} · ${ev.lugar}`;

    spanEvento.append(titulo, meta);

    if (ev.descripcion) {
      const desc = document.createElement("span");
      desc.className = "evento-emprendedor__desc";
      desc.textContent = ev.descripcion;
      spanEvento.appendChild(desc);
    }

    const spanHorario = document.createElement("span");
    spanHorario.className = "horario evento-emprendedor__acciones";

    const rangoHora = document.createElement("span");
    rangoHora.textContent = `${ev.inicio} - ${ev.fin}`;

    spanHorario.append(rangoHora);
    li.append(spanFecha, spanEvento, spanHorario);
    return li;
  }

  async function renderizarEventos() {
    listaEspeciales
      .querySelectorAll(".evento-emprendedor")
      .forEach((nodo) => nodo.remove());

    try {
      const eventos = await leerEventos();
      listaEspeciales
        .querySelectorAll(".evento-emprendedor")
        .forEach((nodo) => nodo.remove());
      for (const ev of eventos) {
        listaEspeciales.appendChild(crearElementoEvento(ev));
      }
    } catch (error) {
      console.error("Error cargando eventos:", error);
    }
  }

  function limpiarEstadoValidacion() {
    for (const campo of todosLosCampos) {
      if (!campo) continue;
      campo.classList.remove("error", "exito");
      const aviso = campo.parentElement?.querySelector("small");
      if (aviso) aviso.textContent = "";
    }
  }

  emprendimiento?.addEventListener("input", () =>
    validarTexto(emprendimiento, "El nombre del emprendimiento")
  );
  nombre?.addEventListener("input", () =>
    validarTexto(nombre, "El nombre del evento")
  );
  lugar?.addEventListener("input", () =>
    validarTexto(lugar, "El lugar o sector")
  );
  fecha?.addEventListener("change", validarFecha);
  inicio?.addEventListener("change", validarHoras);
  fin?.addEventListener("change", validarHoras);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const empOk = validarTexto(emprendimiento, "El nombre del emprendimiento");
    const nomOk = validarTexto(nombre, "El nombre del evento");
    const lugOk = validarTexto(lugar, "El lugar o sector");
    const fecOk = validarFecha();
    const horOk = validarHoras();

    if (!(empOk && nomOk && lugOk && fecOk && horOk)) return;

    const datosEvento = {
      emprendimiento: emprendimiento.value.trim(),
      nombre: nombre.value.trim(),
      lugar: lugar.value.trim(),
      fecha: fecha.value.trim(),
      inicio: inicio.value.trim(),
      fin: fin.value.trim(),
      descripcion: descripcion ? descripcion.value.trim() : ""
    };

    if (boton) {
      boton.disabled = true;
      boton.textContent = "Enviando solicitud...";
    }
    if (estado) {
      estado.hidden = true;
      estado.classList.remove("error-estado");
    }

    try {
      if (!solicitudesApi) {
        throw new Error("Módulo de solicitudes no disponible");
      }
      await solicitudesApi.enviarSolicitudEvento(datosEvento);

      if (estado) {
        estado.hidden = false;
        estado.classList.remove("error-estado");
        estado.textContent = `Solicitud del evento "${datosEvento.nombre}" enviada. Aparecerá en Horarios especiales cuando sea aprobada en Administración.`;
      }
      if (boton) {
        boton.textContent = "¡Solicitud enviada!";
        boton.classList.add("enviado");
      }

      form.reset();
      limpiarEstadoValidacion();
    } catch (error) {
      console.error("Error enviando solicitud de evento:", error);
      if (estado) {
        estado.hidden = false;
        estado.classList.add("error-estado");
        estado.textContent =
          "No se pudo enviar la solicitud al servidor. Verifica tu conexión e intenta nuevamente.";
      }
      if (boton) {
        boton.textContent = "Enviar solicitud de evento";
        boton.classList.remove("enviado");
      }
    } finally {
      if (boton) {
        boton.disabled = false;
      }
    }

    setTimeout(() => {
      if (boton) {
        boton.textContent = "Enviar solicitud de evento";
        boton.classList.remove("enviado");
      }
      if (estado) {
        estado.hidden = true;
        estado.textContent = "";
        estado.classList.remove("error-estado");
      }
    }, 4500);
  });

  window.addEventListener("storage", (event) => {
    if (event.key === CLAVE_SYNC) {
      renderizarEventos();
    }
  });

  renderizarEventos();
})();
