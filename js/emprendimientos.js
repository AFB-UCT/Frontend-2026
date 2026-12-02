"use strict";
(() => {
  const solicitudesApi = window.EcoRutaSolicitudes;
  const CLAVE_SYNC = solicitudesApi
    ? solicitudesApi.CLAVE_SYNC
    : "ecoruta:api:ultima-actualizacion";

  const form = document.getElementById("form-emprendimiento");
  const listaContenedor = document.getElementById("lista-emprendimientos");
  const vacioMensaje = document.getElementById("emprendimientos-vacio");
  const estado = document.getElementById("emp-estado");
  if (!form || !listaContenedor) return;

  const boton = form.querySelector(".formulario-emprendimiento__btn");
  const nombre = document.getElementById("emp-nombre");
  const responsable = document.getElementById("emp-responsable");
  const categoria = document.getElementById("emp-categoria");
  const sector = document.getElementById("emp-sector");
  const telefono = document.getElementById("emp-telefono");
  const correo = document.getElementById("emp-correo");
  const enlace = document.getElementById("emp-enlace");
  const descripcion = document.getElementById("emp-descripcion");

  const todosLosCampos = [
    nombre,
    responsable,
    categoria,
    sector,
    telefono,
    correo,
    enlace,
    descripcion
  ];

  for (const campo of todosLosCampos) {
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

  function limpiarCampoEstado(campo) {
    if (!campo || !campo.parentElement) return;
    campo.classList.remove("error", "exito");
    const aviso = campo.parentElement.querySelector("small");
    if (aviso) {
      aviso.textContent = "";
      aviso.className = "";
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

  function validarSeleccion(campo, etiqueta) {
    if (campo.value.trim() === "") {
      mostrarError(campo, `Selecciona ${etiqueta}`);
      return false;
    }
    mostrarExito(campo);
    return true;
  }

  function validarTelefono() {
    const valor = telefono.value.trim();
    if (valor === "") {
      mostrarError(telefono, "El teléfono es obligatorio");
      return false;
    }
    const digitos = valor.replace(/[\s\-().+]/g, "");
    if (!/^\d{8,15}$/.test(digitos) || !/^\+?[\d\s\-().]+$/.test(valor)) {
      mostrarError(telefono, "Ingresa un número válido (mínimo 8 dígitos)");
      return false;
    }
    mostrarExito(telefono);
    return true;
  }

  function validarCorreo() {
    const valor = correo.value.trim();
    if (valor === "") {
      mostrarError(correo, "El correo es obligatorio");
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
      mostrarError(correo, "Escribe un correo válido");
      return false;
    }
    mostrarExito(correo);
    return true;
  }

  function validarEnlace() {
    const valor = enlace.value.trim();
    if (valor === "") {
      limpiarCampoEstado(enlace);
      return true;
    }
    if (!/^https?:\/\/\S+$/i.test(valor)) {
      mostrarError(enlace, "Debe comenzar con http:// o https://");
      return false;
    }
    mostrarExito(enlace);
    return true;
  }

  async function leerEmprendimientos() {
    if (!solicitudesApi) return [];
    return await solicitudesApi.obtenerEmprendimientosPublicados();
  }

  function crearTarjetaEmprendimiento(emp) {
    const card = document.createElement("article");
    card.className = "emprendimiento-card";
    card.dataset.id = emp.id;

    const tags = document.createElement("div");
    tags.className = "emprendimiento-card__tags";

    const tagCat = document.createElement("span");
    tagCat.className = "emprendimiento-card__tag";
    tagCat.textContent = emp.categoria;

    const tagSector = document.createElement("span");
    tagSector.className = "emprendimiento-card__tag emprendimiento-card__tag--sector";
    tagSector.textContent = emp.sector;

    tags.append(tagCat, tagSector);

    const titulo = document.createElement("h3");
    titulo.className = "emprendimiento-card__nombre";
    titulo.textContent = emp.nombre;

    const resp = document.createElement("p");
    resp.className = "emprendimiento-card__responsable";
    resp.textContent = `Por ${emp.responsable}`;

    const desc = document.createElement("p");
    desc.className = "emprendimiento-card__descripcion";
    desc.textContent = emp.descripcion;

    const contacto = document.createElement("div");
    contacto.className = "emprendimiento-card__contacto";

    const pTel = document.createElement("p");
    pTel.textContent = `Tel: ${emp.telefono}`;

    const pMail = document.createElement("p");
    pMail.textContent = `Correo: ${emp.correo}`;

    contacto.append(pTel, pMail);

    const acciones = document.createElement("div");
    acciones.className = "emprendimiento-card__acciones";

    if (emp.enlace && /^https?:\/\//i.test(emp.enlace)) {
      const link = document.createElement("a");
      link.href = emp.enlace;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "emprendimiento-card__link";
      link.textContent = "Visitar sitio";
      acciones.appendChild(link);
    }

    if (acciones.childElementCount > 0) {
      card.append(tags, titulo, resp, desc, contacto, acciones);
    } else {
      card.append(tags, titulo, resp, desc, contacto);
    }
    return card;
  }

  async function renderizarEmprendimientos() {
    if (vacioMensaje) {
      vacioMensaje.hidden = false;
      vacioMensaje.textContent = "Cargando emprendimientos...";
      vacioMensaje.classList.remove("estado-error");
    }

    try {
      const lista = await leerEmprendimientos();
      listaContenedor.replaceChildren();

      if (lista.length === 0) {
        if (vacioMensaje) {
          vacioMensaje.hidden = false;
          vacioMensaje.textContent =
            "Aún no hay emprendimientos aprobados. ¡Sé el primero en enviar tu solicitud!";
        }
        return;
      }

      if (vacioMensaje) vacioMensaje.hidden = true;
      const fragmento = document.createDocumentFragment();
      for (const emp of lista) {
        fragmento.appendChild(crearTarjetaEmprendimiento(emp));
      }
      listaContenedor.appendChild(fragmento);
    } catch (error) {
      console.error("Error cargando emprendimientos:", error);
      listaContenedor.replaceChildren();
      if (vacioMensaje) {
        vacioMensaje.hidden = false;
        vacioMensaje.textContent =
          "No se pudieron cargar los emprendimientos. Intenta nuevamente más tarde.";
        vacioMensaje.classList.add("estado-error");
      }
    }
  }

  nombre?.addEventListener("input", () =>
    validarTexto(nombre, "El nombre del emprendimiento")
  );
  responsable?.addEventListener("input", () =>
    validarTexto(responsable, "El nombre del emprendedor/a")
  );
  categoria?.addEventListener("change", () =>
    validarSeleccion(categoria, "una categoría")
  );
  sector?.addEventListener("change", () =>
    validarSeleccion(sector, "un sector")
  );
  telefono?.addEventListener("input", validarTelefono);
  correo?.addEventListener("input", validarCorreo);
  enlace?.addEventListener("input", validarEnlace);
  descripcion?.addEventListener("input", () =>
    validarTexto(descripcion, "La descripción", 10)
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const nomOk = validarTexto(nombre, "El nombre del emprendimiento");
    const respOk = validarTexto(responsable, "El nombre del emprendedor/a");
    const catOk = validarSeleccion(categoria, "una categoría");
    const secOk = validarSeleccion(sector, "un sector");
    const telOk = validarTelefono();
    const corOk = validarCorreo();
    const enlOk = validarEnlace();
    const descOk = validarTexto(descripcion, "La descripción", 10);

    if (!(nomOk && respOk && catOk && secOk && telOk && corOk && enlOk && descOk)) {
      return;
    }

    const datosSolicitud = {
      nombre: nombre.value.trim(),
      responsable: responsable.value.trim(),
      categoria: categoria.value.trim(),
      sector: sector.value.trim(),
      telefono: telefono.value.trim(),
      correo: correo.value.trim(),
      enlace: enlace.value.trim(),
      descripcion: descripcion.value.trim()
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
      await solicitudesApi.enviarSolicitudEmprendimiento(datosSolicitud);

      if (estado) {
        estado.hidden = false;
        estado.classList.remove("error-estado");
        estado.textContent = `Solicitud para "${datosSolicitud.nombre}" enviada. Será publicada una vez aprobada en Administración.`;
      }
      if (boton) {
        boton.textContent = "¡Solicitud enviada!";
        boton.classList.add("enviado");
      }

      form.reset();
      for (const campo of todosLosCampos) {
        limpiarCampoEstado(campo);
      }
    } catch (error) {
      console.error("Error enviando solicitud de emprendimiento:", error);
      if (estado) {
        estado.hidden = false;
        estado.classList.add("error-estado");
        estado.textContent =
          "No se pudo enviar la solicitud al servidor. Verifica tu conexión e intenta nuevamente.";
      }
      if (boton) {
        boton.textContent = "Enviar solicitud";
        boton.classList.remove("enviado");
      }
    } finally {
      if (boton) {
        boton.disabled = false;
      }
    }

    setTimeout(() => {
      if (boton) {
        boton.textContent = "Enviar solicitud";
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
      renderizarEmprendimientos();
    }
  });

  renderizarEmprendimientos();
})();
