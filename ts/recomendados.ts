(() => {
    interface Lugar {
        id: string;
        name: string;
        description: string;
        image: string;
        address: string;
        googleMapsUrl: string;
        calificacion: number;
        recomendado: boolean;
        categoria?: string;
        sector?: string;
        accesibilidad?: string;
        etiquetas?: string[] | string;
    }

    function normalizarEtiquetas(crudo: unknown): string[] {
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

    function formatoEtiquetaTexto(tag: string): { texto: string; icono: string } {
        const clave = tag.toLowerCase().trim();
        if (clave === "silla_ruedas" || clave === "silla de ruedas") {
            return { texto: "Silla de ruedas", icono: "♿" };
        }
        if (clave === "movilidad_reducida" || clave === "movilidad reducida") {
            return { texto: "Movilidad reducida", icono: "🚶" };
        }
        if (clave === "personas_mayores" || clave === "adultos_mayores" || clave === "personas mayores") {
            return { texto: "Personas mayores", icono: "👵" };
        }
        const legible = tag
            .replace(/[_-]/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());
        return { texto: legible, icono: "🏷️" };
    }

    function crearContenedorTags(lugar: Lugar): HTMLDivElement {
        const contenedor = document.createElement("div");
        contenedor.className = "tarjeta__tags";
        contenedor.setAttribute("aria-label", "Etiquetas informativas");

        if (lugar.recomendado) {
            const tag = document.createElement("span");
            tag.className = "tarjeta__tag tarjeta__tag--recomendado";
            tag.innerHTML = `<span aria-hidden="true">⭐</span> Destacado`;
            contenedor.appendChild(tag);
        }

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

        if (lugar.sector) {
            const tag = document.createElement("span");
            tag.className = "tarjeta__tag tarjeta__tag--sector";
            tag.innerHTML = `<span aria-hidden="true">📍</span> ${lugar.sector}`;
            contenedor.appendChild(tag);
        }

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

        const tagsList = normalizarEtiquetas(lugar.etiquetas);
        if (tagsList.length > 0) {
            tagsList.forEach((etiquetaStr) => {
                if (!etiquetaStr) return;
                const { texto: labelTexto, icono } = formatoEtiquetaTexto(etiquetaStr);
                const tag = document.createElement("span");
                let claseMod = "tarjeta__tag--etiqueta-default";
                const eLower = etiquetaStr.toLowerCase();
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

    const ENDPOINT = "https://6ad7dc9f95e98f36aef2d123.mockapi.io/api/v1/lugares";

    const contenedor = document.getElementById(
        "lista-recomendados"
    ) as HTMLDivElement;


    // Obtener lugares desde MockAPI
    async function obtenerRecomendados(): Promise<void> {

        try {

            const respuesta = await fetch(ENDPOINT);

            if (!respuesta.ok) {
                throw new Error("No se pudieron obtener los lugares");
            }

            const lugares: Lugar[] = await respuesta.json();

            // Filtrar únicamente los recomendados
            const recomendados = lugares.filter(
                lugar => lugar.recomendado === true
            );

            // Limpiar el contenido anterior
            contenedor.innerHTML = "";

            // Comprobar si existen recomendados
            if (recomendados.length === 0) {

                contenedor.innerHTML = `
                    <p class="estado-vacio">
                        Actualmente no hay lugares recomendados.
                    </p>
                `;

                return;
            }

            // Crear una carta por cada lugar recomendado
            recomendados.forEach(lugar => {

                // Contenedor principal
                const elemento = document.createElement("div");
                elemento.className = "recomendado-item";

                // Carta de imagen
                const tarjeta = document.createElement("article");
                tarjeta.className = "lugar-card";

                const imagen = document.createElement("img");
                imagen.src = lugar.image;
                imagen.alt = `Imagen de ${lugar.name}`;
                imagen.loading = "lazy";

                // Información de la tarjeta
                const informacionTarjeta = document.createElement("div");
                informacionTarjeta.className = "lugar-card__info";

                // Botón de Google Maps
                const botonRuta = document.createElement("button");
                botonRuta.className = "btn-ruta";
                botonRuta.textContent = "Ver Ruta";
                botonRuta.setAttribute(
                    "aria-label",
                    `Ver ruta para ${lugar.name}`
                );

                botonRuta.addEventListener("click", () => {

                    if (lugar.googleMapsUrl) {
                        window.open(
                            lugar.googleMapsUrl,
                            "_blank",
                            "noopener,noreferrer"
                        );
                    }

                });

                informacionTarjeta.appendChild(botonRuta);

                tarjeta.appendChild(imagen);
                tarjeta.appendChild(informacionTarjeta);

                if (lugar.recomendado) {
                    const badgeDestacado = document.createElement("span");
                    badgeDestacado.className = "tarjeta__badge-overlay";
                    badgeDestacado.innerHTML = `<span aria-hidden="true">⭐</span> RECOMENDADO`;
                    badgeDestacado.setAttribute("aria-label", "Lugar recomendado");
                    tarjeta.appendChild(badgeDestacado);
                }

                // Panel de información
                const aside = document.createElement("aside");
                aside.className = "lugar-aside";

                // Nombre
                const titulo = document.createElement("h3");
                titulo.textContent = lugar.name;

                // Tags de la API
                const tagsElement = crearContenedorTags(lugar);

                // Descripción
                const descripcion = document.createElement("p");
                descripcion.className = "lugar-descripcion";
                descripcion.textContent = lugar.description;

                // Calificación
                const calificacion = document.createElement("div");
                calificacion.className = "lugar-calificacion";

                const etiqueta = document.createElement("strong");
                etiqueta.textContent = "Calificación:";

                const estrella = document.createElement("span");
                estrella.className = "calificacion-estrella";
                estrella.textContent = "★";

                const valor = document.createElement("span");
                valor.className = "calificacion-valor";
                valor.textContent = `${lugar.calificacion} Estrellas`;

                calificacion.appendChild(etiqueta);
                calificacion.appendChild(estrella);
                calificacion.appendChild(valor);

                // Dirección
                const direccion = document.createElement("div");
                direccion.className = "lugar-direccion";

                const etiquetaDireccion = document.createElement("strong");
                etiquetaDireccion.textContent = "Dirección: ";

                const textoDireccion = document.createElement("span");
                textoDireccion.textContent = lugar.address;

                direccion.appendChild(etiquetaDireccion);
                direccion.appendChild(textoDireccion);

                // Unir información
                aside.appendChild(titulo);
                if (tagsElement.hasChildNodes()) {
                    aside.appendChild(tagsElement);
                }
                aside.appendChild(descripcion);
                aside.appendChild(calificacion);
                aside.appendChild(direccion);

                // Agregar las dos columnas
                elemento.appendChild(tarjeta);
                elemento.appendChild(aside);

                // Agregar al HTML
                contenedor.appendChild(elemento);

            });

        } catch (error) {

            console.error("Error cargando recomendados:", error);

            contenedor.innerHTML = `
                <p class="estado-error">
                    No se pudieron cargar los lugares recomendados.
                    Intenta nuevamente más tarde.
                </p>
            `;

        }

    }


    // Ejecutar al cargar la página
    obtenerRecomendados();
})();