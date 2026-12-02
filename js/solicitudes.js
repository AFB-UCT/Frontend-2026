"use strict";
(() => {
  const API_EMPRENDIMIENTOS = "https://6ad7dc9f95e98f36aef2d123.mockapi.io/api/v1/emprendimientos";
  const API_EVENTOS = "https://6b0f6e7bc997849d0c50b40c.mockapi.io/api/v1/eventos";
  const API_SUGERENCIAS = "https://6b0f6e7bc997849d0c50b40c.mockapi.io/api/v1/sugerencias";
  const CLAVE_SYNC = "ecoruta:api:ultima-actualizacion";
  const TIEMPO_MAXIMO_MS = 10000;

  function notificarCambio(tipo) {
    try {
      localStorage.setItem(CLAVE_SYNC, JSON.stringify({ tipo, ts: Date.now() }));
    } catch {
    }
  }

  async function requestJson(url, opciones = {}) {
    const controlador = new AbortController();
    const timer = setTimeout(() => controlador.abort(), TIEMPO_MAXIMO_MS);

    try {
      const config = {
        ...opciones,
        signal: controlador.signal,
        headers: {
          "Content-Type": "application/json",
          ...(opciones.headers || {})
        }
      };

      const respuesta = await fetch(url, config);
      if (!respuesta.ok) {
        const detalle = await respuesta.text();
        throw new Error(`Error HTTP ${respuesta.status}${detalle ? `: ${detalle}` : ""}`);
      }
      const contenido = await respuesta.text();
      return contenido ? JSON.parse(contenido) : null;
    } finally {
      clearTimeout(timer);
    }
  }

  function endpointPorTipo(tipo) {
    return tipo === "emprendimiento" ? API_EMPRENDIMIENTOS : API_EVENTOS;
  }

  function normalizarEmprendimiento(item) {
    return {
      id: String(item.id),
      tipo: "emprendimiento",
      nombre: item.nombre || "",
      responsable: item.responsable || "",
      categoria: item.categoria || "",
      sector: item.sector || "",
      telefono: item.telefono || "",
      correo: item.correo || "",
      enlace: item.enlace || "",
      descripcion: item.descripcion || "",
      estado: item.estado || "pendiente",
      fechaSolicitud: item.fechaSolicitud || null,
      fechaResolucion: item.fechaResolucion || null,
      motivoRechazo: item.motivoRechazo || ""
    };
  }

  function normalizarEvento(item) {
    return {
      id: String(item.id),
      tipo: "evento",
      emprendimiento: item.emprendimiento || "",
      nombre: item.nombre || "",
      lugar: item.lugar || "",
      fecha: item.fecha || "",
      inicio: item.inicio || "",
      fin: item.fin || "",
      descripcion: item.descripcion || "",
      estado: item.estado || "pendiente",
      fechaSolicitud: item.fechaSolicitud || null,
      fechaResolucion: item.fechaResolucion || null,
      motivoRechazo: item.motivoRechazo || ""
    };
  }

  async function obtenerSolicitudesEmprendimientos() {
    const data = await requestJson(API_EMPRENDIMIENTOS);
    return Array.isArray(data) ? data.map(normalizarEmprendimiento) : [];
  }

  async function obtenerSolicitudesEventos() {
    const data = await requestJson(API_EVENTOS);
    return Array.isArray(data) ? data.map(normalizarEvento) : [];
  }

  async function obtenerSugerencias() {
    const data = await requestJson(API_SUGERENCIAS);
    return Array.isArray(data) ? data : [];
  }

  async function actualizarEstadoSugerencia(sugerencia, leida) {
    const { id, ...datos } = sugerencia;
    return requestJson(`${API_SUGERENCIAS}/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify({ ...datos, leida })
    });
  }

  async function eliminarSugerencia(id) {
    return requestJson(`${API_SUGERENCIAS}/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
  }

  async function obtenerEmprendimientosPublicados() {
    const lista = await obtenerSolicitudesEmprendimientos();
    return lista.filter((item) => item.estado === "aprobado");
  }

  async function obtenerEventosPublicados() {
    const lista = await obtenerSolicitudesEventos();
    return lista.filter((item) => item.estado === "aprobado");
  }

  async function enviarSolicitudEmprendimiento(datos) {
    const payload = {
      nombre: datos.nombre || "",
      responsable: datos.responsable || "",
      categoria: datos.categoria || "",
      sector: datos.sector || "",
      telefono: datos.telefono || "",
      correo: datos.correo || "",
      enlace: datos.enlace || "",
      descripcion: datos.descripcion || "",
      estado: "pendiente",
      fechaSolicitud: new Date().toISOString(),
      fechaResolucion: null,
      motivoRechazo: ""
    };

    const creado = await requestJson(API_EMPRENDIMIENTOS, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    notificarCambio("emprendimiento");
    return normalizarEmprendimiento(creado);
  }

  async function enviarSolicitudEvento(datos) {
    const payload = {
      emprendimiento: datos.emprendimiento || "",
      nombre: datos.nombre || "",
      lugar: datos.lugar || "",
      fecha: datos.fecha || "",
      inicio: datos.inicio || "",
      fin: datos.fin || "",
      descripcion: datos.descripcion || "",
      estado: "pendiente",
      fechaSolicitud: new Date().toISOString(),
      fechaResolucion: null,
      motivoRechazo: ""
    };

    const creado = await requestJson(API_EVENTOS, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    notificarCambio("evento");
    return normalizarEvento(creado);
  }

  async function aprobarSolicitud(tipo, id) {
    const url = `${endpointPorTipo(tipo)}/${encodeURIComponent(id)}`;
    const actualizado = await requestJson(url, {
      method: "PUT",
      body: JSON.stringify({
        estado: "aprobado",
        fechaResolucion: new Date().toISOString(),
        motivoRechazo: ""
      })
    });
    notificarCambio(tipo);
    return tipo === "emprendimiento"
      ? normalizarEmprendimiento(actualizado)
      : normalizarEvento(actualizado);
  }

  async function rechazarSolicitud(tipo, id, motivo = "") {
    const url = `${endpointPorTipo(tipo)}/${encodeURIComponent(id)}`;
    const actualizado = await requestJson(url, {
      method: "PUT",
      body: JSON.stringify({
        estado: "rechazado",
        fechaResolucion: new Date().toISOString(),
        motivoRechazo: motivo.trim()
      })
    });
    notificarCambio(tipo);
    return tipo === "emprendimiento"
      ? normalizarEmprendimiento(actualizado)
      : normalizarEvento(actualizado);
  }

  async function despublicarItem(tipo, id) {
    return rechazarSolicitud(tipo, id, "Retirado de publicación por administración");
  }

  async function eliminarSolicitud(tipo, id) {
    const url = `${endpointPorTipo(tipo)}/${encodeURIComponent(id)}`;
    await requestJson(url, { method: "DELETE" });
    notificarCambio(tipo);
  }

  async function cargarSolicitudesDemo() {
    const [empActuales, evtActuales] = await Promise.all([
      obtenerSolicitudesEmprendimientos(),
      obtenerSolicitudesEventos()
    ]);

    const ahora = new Date().toISOString();

    const demosEmp = [
      {
        nombre: "Mieles del Ñielol",
        responsable: "Camila Soto",
        categoria: "Productos agrícolas",
        sector: "Temuco",
        telefono: "+56987654321",
        correo: "contacto@mielesnielol.cl",
        enlace: "https://instagram.com/mielesnielol",
        descripcion: "Producción artesanal de miel multiflora, propóleo y velas de cera de abeja cosechadas en los alrededores del Cerro Ñielol.",
        estado: "pendiente",
        fechaSolicitud: ahora,
        fechaResolucion: null,
        motivoRechazo: ""
      },
      {
        nombre: "Telares Rayen",
        responsable: "Marta Huenchulaf",
        categoria: "Artesanía",
        sector: "Padre Las Casas",
        telefono: "+56976543210",
        correo: "telares.rayen@gmail.com",
        enlace: "",
        descripcion: "Tejidos a telar tradicional en lana de oveja teñida con tintes naturales de la Araucanía.",
        estado: "pendiente",
        fechaSolicitud: ahora,
        fechaResolucion: null,
        motivoRechazo: ""
      }
    ];

    const demosEvt = [
      {
        emprendimiento: "Mieles del Ñielol",
        nombre: "Feria Agroecológica de Primavera",
        lugar: "Parque Urbano Isla Cautín, Temuco",
        fecha: "2026-12-12",
        inicio: "10:00",
        fin: "17:30",
        descripcion: "Exposición y venta de productores locales, degustaciones y charlas sobre polinización.",
        estado: "pendiente",
        fechaSolicitud: ahora,
        fechaResolucion: null,
        motivoRechazo: ""
      },
      {
        emprendimiento: "Telares Rayen",
        nombre: "Taller Abierto de Teñido Natural",
        lugar: "Centro Cultural Padre Las Casas",
        fecha: "2026-12-19",
        inicio: "15:00",
        fin: "18:00",
        descripcion: "Actividad familiar gratuita para conocer técnicas ancestrales de teñido con cortezas y flores locales.",
        estado: "pendiente",
        fechaSolicitud: ahora,
        fechaResolucion: null,
        motivoRechazo: ""
      }
    ];

    let agregados = 0;

    for (const d of demosEmp) {
      const yaExiste = empActuales.some(
        (e) => e.nombre.toLowerCase() === d.nombre.toLowerCase() && e.correo.toLowerCase() === d.correo.toLowerCase()
      );
      if (!yaExiste) {
        await requestJson(API_EMPRENDIMIENTOS, {
          method: "POST",
          body: JSON.stringify(d)
        });
        agregados++;
      }
    }

    for (const d of demosEvt) {
      const yaExiste = evtActuales.some(
        (e) => e.nombre.toLowerCase() === d.nombre.toLowerCase() && e.fecha === d.fecha
      );
      if (!yaExiste) {
        await requestJson(API_EVENTOS, {
          method: "POST",
          body: JSON.stringify(d)
        });
        agregados++;
      }
    }

    if (agregados > 0) {
      notificarCambio("todos");
    }

    return agregados;
  }

  window.EcoRutaSolicitudes = {
    API_EMPRENDIMIENTOS,
    API_EVENTOS,
    API_SUGERENCIAS,
    CLAVE_SYNC,
    enviarSolicitudEmprendimiento,
    enviarSolicitudEvento,
    obtenerSolicitudesEmprendimientos,
    obtenerSolicitudesEventos,
    obtenerSugerencias,
    actualizarEstadoSugerencia,
    eliminarSugerencia,
    obtenerEmprendimientosPublicados,
    obtenerEventosPublicados,
    aprobarSolicitud,
    rechazarSolicitud,
    eliminarSolicitud,
    despublicarItem,
    cargarSolicitudesDemo
  };
})();
