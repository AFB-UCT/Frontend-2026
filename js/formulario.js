const API_URL = "https://6b0f6e7bc997849d0c50b40c.mockapi.io/api/v1/sugerencias";
const TIEMPO_MAXIMO_MS = 10000;
const TEXTO_BOTON = "Enviar";
function obtener(selector) {
    const elemento = document.querySelector(selector);
    if (!elemento) {
        throw new Error("No se encontró el elemento: " + selector);
    }
    return elemento;
}
const form = obtener(".formulario-contacto__form");
const boton = obtener(".formulario-contacto__btn");
const estado = obtener(".formulario-contacto__estado");
const nombre = obtener("#nombre");
const correo = obtener("#correo");
const asunto = obtener("#asunto");
const mensaje = obtener("#mensaje");
const campos = [nombre, correo, asunto, mensaje];
form.noValidate = true;
for (const campo of campos) {
    const aviso = document.createElement("small");
    campo.parentElement?.appendChild(aviso);
}
function obtenerAviso(campo) {
    const aviso = campo.parentElement?.querySelector("small");
    if (!aviso) {
        throw new Error("Falta el aviso del campo: " + campo.id);
    }
    return aviso;
}
function mostrarError(campo, texto) {
    campo.classList.add("error");
    campo.classList.remove("exito");
    const aviso = obtenerAviso(campo);
    aviso.textContent = texto;
    aviso.className = "aviso-error";
}
function mostrarExito(campo) {
    campo.classList.remove("error");
    campo.classList.add("exito");
    const aviso = obtenerAviso(campo);
    aviso.textContent = "Correcto";
    aviso.className = "aviso-exito";
}
function validarNombre() {
    if (nombre.value.trim() === "") {
        mostrarError(nombre, "El nombre es obligatorio");
        return false;
    }
    if (nombre.value.trim().length < 3) {
        mostrarError(nombre, "Escribe al menos 3 letras");
        return false;
    }
    mostrarExito(nombre);
    return true;
}
function validarCorreo() {
    if (correo.value.trim() === "") {
        mostrarError(correo, "El correo es obligatorio");
        return false;
    }
    if (!correo.value.includes("@") || !correo.value.includes(".")) {
        mostrarError(correo, "Escribe un correo válido");
        return false;
    }
    mostrarExito(correo);
    return true;
}
function validarAsunto() {
    if (asunto.value.trim() === "") {
        mostrarError(asunto, "El asunto es obligatorio");
        return false;
    }
    if (asunto.value.trim().length < 3) {
        mostrarError(asunto, "Escribe al menos 3 caracteres");
        return false;
    }
    mostrarExito(asunto);
    return true;
}
function validarMensaje() {
    if (mensaje.value.trim() === "") {
        mostrarError(mensaje, "El mensaje es obligatorio");
        return false;
    }
    if (mensaje.value.trim().length < 10) {
        mostrarError(mensaje, "Escribe al menos 10 caracteres");
        return false;
    }
    mostrarExito(mensaje);
    return true;
}
function mostrarEstado(texto, tipo) {
    estado.textContent = texto;
    estado.className = "formulario-contacto__estado";
    if (tipo) {
        estado.classList.add("formulario-contacto__estado--" + tipo);
    }
}
function limpiarFormulario() {
    form.reset();
    boton.textContent = TEXTO_BOTON;
    boton.classList.remove("enviado");
    for (const campo of campos) {
        campo.classList.remove("error", "exito");
        obtenerAviso(campo).textContent = "";
    }
    mostrarEstado("", null);
}
async function enviarSugerencia(datos) {
    const controlador = new AbortController();
    const temporizador = setTimeout(() => controlador.abort(), TIEMPO_MAXIMO_MS);
    try {
        const respuesta = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos),
            signal: controlador.signal
        });
        if (!respuesta.ok) {
            throw new Error("Error HTTP " + respuesta.status);
        }
        return (await respuesta.json());
    }
    finally {
        clearTimeout(temporizador);
    }
}
nombre.addEventListener("input", validarNombre);
correo.addEventListener("input", validarCorreo);
asunto.addEventListener("input", validarAsunto);
mensaje.addEventListener("input", validarMensaje);
form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombreOk = validarNombre();
    const correoOk = validarCorreo();
    const asuntoOk = validarAsunto();
    const mensajeOk = validarMensaje();
    if (!(nombreOk && correoOk && asuntoOk && mensajeOk)) {
        return;
    }
    const datos = {
        "name": nombre.value.trim(),
        "mail": correo.value.trim(),
        "mail-subject": asunto.value.trim(),
        "mail-body": mensaje.value.trim(),
        "leida": false
    };
    boton.disabled = true;
    boton.textContent = "Enviando...";
    mostrarEstado("", null);
    try {
        await enviarSugerencia(datos);
        boton.textContent = "¡Enviado!";
        boton.classList.add("enviado");
        mostrarEstado("Gracias, recibimos tu mensaje.", "exito");
        setTimeout(() => {
            limpiarFormulario();
            boton.disabled = false;
        }, 3000);
    }
    catch (error) {
        boton.disabled = false;
        boton.textContent = TEXTO_BOTON;
        if (error instanceof DOMException && error.name === "AbortError") {
            mostrarEstado("El servidor tardó demasiado en responder. Inténtalo de nuevo.", "error");
        }
        else {
            mostrarEstado("No pudimos enviar tu mensaje. Revisa tu conexión e inténtalo de nuevo.", "error");
        }
    }
});
