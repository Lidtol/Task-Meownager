// ==========================================
// TEMA CLARO / OSCURO
// ==========================================

class Tema {
  constructor(boton) {
    this.boton = boton;
    this.raiz = document.documentElement;
    this.clave = "theme";
  }

  // El script del <head> ya ha puesto data-theme; aquí se sincroniza el botón
  init() {
    const actual =
      this.raiz.getAttribute("data-theme") === "dark" ? "dark" : "light";

    this.aplicar(actual);

    // Si no has elegido tema, sigue los cambios del sistema sin recargar
    window
      .matchMedia("(prefers-color-scheme: dark)")
      .addEventListener("change", (evento) => {
        if (this.leerGuardado() === null) {
          this.aplicar(evento.matches ? "dark" : "light");
        }
      });

    this.boton.addEventListener("click", () => {
      const nuevo = this.esOscuro() ? "light" : "dark";

      this.aplicar(nuevo);
      this.guardar(nuevo);
    });
  }

  esOscuro() {
    return this.raiz.getAttribute("data-theme") === "dark";
  }

  aplicar(tema) {
    const oscuro = tema === "dark";

    // El icono (luna o sol) lo cambia el CSS según data-theme
    this.raiz.setAttribute("data-theme", tema);
    this.boton.setAttribute("aria-pressed", oscuro);
    this.boton.setAttribute(
      "aria-label",
      oscuro ? "Activar modo claro" : "Activar modo oscuro",
    );
  }

  leerGuardado() {
    try {
      const tema = localStorage.getItem(this.clave);

      return tema === "dark" || tema === "light" ? tema : null;
    } catch (error) {
      return null;
    }
  }

  guardar(tema) {
    try {
      localStorage.setItem(this.clave, tema);
    } catch (error) {
      console.error("Error al guardar el tema:", error);
    }
  }
}

// ==========================================
// TAREAS
// ==========================================

class Tareas {
  constructor() {
    this.tareas = [];
    this.filtroActual = "all";
    this.idEditando = null;
    this.claveStorage = "task-meownager-tareas";
    this.claveAntigua = "cute-task-manager-tareas";

    // Para deshacer el último borrado
    this.ultimoBorrado = null;
    this.temporizadorAviso = null;
    this.duracionAviso = 6000;
  }

  // Copia las tareas guardadas con la clave antigua y la borra
  migrarClaveAntigua() {
    try {
      const antiguas = localStorage.getItem(this.claveAntigua);

      if (antiguas === null) return;

      if (localStorage.getItem(this.claveStorage) === null) {
        localStorage.setItem(this.claveStorage, antiguas);
      }

      localStorage.removeItem(this.claveAntigua);
    } catch (error) {
      console.error("Error al migrar las tareas:", error);
    }
  }

  // Carga las tareas guardadas en el navegador
  init() {
    this.migrarClaveAntigua();

    try {
      const datos = localStorage.getItem(this.claveStorage);

      if (datos) {
        const guardadas = JSON.parse(datos);

        if (Array.isArray(guardadas)) {
          this.tareas = guardadas
            .filter(
              (tarea) =>
                tarea &&
                Number.isSafeInteger(tarea.id) &&
                typeof tarea.titulo === "string" &&
                ["alta", "media", "baja"].includes(tarea.prioridad) &&
                typeof tarea.categoria === "string" &&
                typeof tarea.completada === "boolean",
            )
            // Las tareas guardadas antes de existir la fecha límite no la tienen
            .map((tarea) => ({
              ...tarea,
              fecha: Tareas.esFechaValida(tarea.fecha) ? tarea.fecha : "",
            }));
        }
      }
    } catch (error) {
      console.error("Error al cargar las tareas:", error);
    }

    this.renderizar();
  }

  // Guarda las tareas en localStorage
  guardar() {
    try {
      localStorage.setItem(this.claveStorage, JSON.stringify(this.tareas));
    } catch (error) {
      console.error("Error al guardar las tareas:", error);
      alert("No se pudieron guardar los cambios.");
    }
  }

  // Fecha vacía o con formato AAAA-MM-DD (el de <input type="date">)
  static esFechaValida(fecha) {
    return (
      fecha === "" ||
      (typeof fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fecha))
    );
  }

  // Fecha de hoy en formato AAAA-MM-DD, según la hora local
  static hoy() {
    const ahora = new Date();
    const mes = String(ahora.getMonth() + 1).padStart(2, "0");
    const dia = String(ahora.getDate()).padStart(2, "0");

    return `${ahora.getFullYear()}-${mes}-${dia}`;
  }

  // Añade una tarea nueva
  agregar(titulo, prioridad, categoria, fecha = "") {
    titulo = titulo.trim();

    if (!titulo) return;

    this.tareas.push({
      id: this.nuevoId(),
      titulo,
      prioridad,
      categoria: categoria.trim() || "Otros",
      fecha: Tareas.esFechaValida(fecha) ? fecha : "",
      completada: false,
    });

    this.actualizar();
  }

  // Genera un identificador único
  nuevoId() {
    let id;

    do {
      id = Date.now() + Math.floor(Math.random() * 1000000);
    } while (this.tareas.some((tarea) => tarea.id === id));

    return id;
  }

  // Edita una tarea existente
  editar(id, titulo, prioridad, categoria, fecha = "") {
    const tarea = this.tareas.find((t) => t.id === id);

    if (!tarea || !titulo.trim()) return;

    tarea.titulo = titulo.trim();
    tarea.prioridad = prioridad;
    tarea.categoria = categoria.trim() || "Otros";
    tarea.fecha = Tareas.esFechaValida(fecha) ? fecha : "";

    this.actualizar();
  }

  // Marca una tarea como completada o pendiente
  cambiarEstado(id) {
    const tarea = this.tareas.find((t) => t.id === id);

    if (!tarea) return;

    tarea.completada = !tarea.completada;
    this.actualizar();
  }

  // Quita las tareas que cumplen la condición y recuerda su posición
  quitar(condicion) {
    const quitadas = [];

    this.tareas = this.tareas.filter((tarea, indice) => {
      if (condicion(tarea)) {
        quitadas.push({ tarea, indice });
        return false;
      }

      return true;
    });

    if (quitadas.some(({ tarea }) => tarea.id === this.idEditando)) {
      this.cancelarEdicion();
    }

    return quitadas;
  }

  // Elimina una tarea
  eliminar(id) {
    const quitadas = this.quitar((t) => t.id === id);

    if (quitadas.length === 0) return;

    this.actualizar();
    this.ofrecerDeshacer(
      quitadas,
      `Tarea "${quitadas[0].tarea.titulo}" eliminada`,
    );
  }

  // Elimina todas las tareas completadas
  borrarCompletadas() {
    const quitadas = this.quitar((t) => t.completada);
    const cantidad = quitadas.length;

    if (cantidad === 0) return;

    this.actualizar();
    this.ofrecerDeshacer(
      quitadas,
      cantidad === 1
        ? "1 tarea completada eliminada"
        : `${cantidad} tareas completadas eliminadas`,
    );
  }

  // Devuelve a su sitio las tareas del último borrado
  deshacer() {
    const quitadas = this.ultimoBorrado;

    if (!quitadas) return;

    // En orden ascendente, cada tarea vuelve a su posición original
    quitadas.forEach(({ tarea, indice }) => {
      if (!this.tareas.some((t) => t.id === tarea.id)) {
        this.tareas.splice(Math.min(indice, this.tareas.length), 0, tarea);
      }
    });

    this.ocultarAviso();
    this.actualizar();
    this.anunciar(
      quitadas.length === 1 ? "Tarea recuperada" : "Tareas recuperadas",
    );

    // Devuelve el foco a la primera tarea recuperada, si está visible
    const tarjeta = document.querySelector(
      `#task-list .task-card[data-id="${quitadas[0].tarea.id}"]`,
    );

    if (tarjeta) {
      tarjeta.querySelector('input[type="checkbox"]').focus();
    } else {
      document.getElementById("task-title").focus();
    }
  }

  // Muestra el aviso con el botón "Deshacer"
  ofrecerDeshacer(quitadas, mensaje) {
    this.ultimoBorrado = quitadas;

    document.getElementById("toast-message").textContent = mensaje;
    document.getElementById("toast").hidden = false;

    this.anunciar(`${mensaje}. Pulsa Control+Z para deshacer.`);
    this.programarCierreAviso();
  }

  programarCierreAviso() {
    clearTimeout(this.temporizadorAviso);
    this.temporizadorAviso = setTimeout(
      () => this.ocultarAviso(),
      this.duracionAviso,
    );
  }

  // Mientras el ratón o el foco estén en el aviso, no se cierra
  pausarCierreAviso() {
    clearTimeout(this.temporizadorAviso);
  }

  ocultarAviso() {
    const aviso = document.getElementById("toast");

    clearTimeout(this.temporizadorAviso);
    this.ultimoBorrado = null;

    if (aviso.contains(document.activeElement)) {
      document.getElementById("task-title").focus();
    }

    aviso.hidden = true;
  }

  // Envía un mensaje a los lectores de pantalla
  anunciar(texto) {
    const region = document.getElementById("announcer");

    // Se vacía antes para que el mismo mensaje se anuncie otra vez
    region.textContent = "";
    setTimeout(() => {
      region.textContent = texto;
    }, 50);
  }

  // Cuenta las tareas pendientes
  pendientes() {
    return this.tareas.filter((t) => !t.completada).length;
  }

  // Calcula el porcentaje de progreso
  progreso() {
    if (this.tareas.length === 0) return 0;

    const completadas = this.tareas.length - this.pendientes();

    return Math.round((completadas / this.tareas.length) * 100);
  }

  // Guarda y vuelve a dibujar la interfaz
  actualizar() {
    this.guardar();
    this.renderizar();
  }

  // Muestra la fecha actual
  mostrarFecha() {
    const fecha = document.getElementById("date");

    fecha.textContent = new Intl.DateTimeFormat("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }

  // Actualiza las cifras y el pienso del cuenco
  actualizarResumen() {
    const pendientes = document.getElementById("pending-tasks");
    const porcentaje = document.getElementById("progress-percentage");
    const cuenco = document.getElementById("progress-bar");

    pendientes.textContent = this.pendientes();

    const valor = this.progreso();

    porcentaje.textContent = `${valor}%`;

    // Con cualquier avance ya asoma un montoncito de pienso en el cuenco
    const nivel = valor === 0 ? 0 : 0.35 + 0.65 * (valor / 100);

    cuenco.style.setProperty("--lleno", nivel.toFixed(3));
    cuenco.setAttribute("aria-valuenow", valor);

    this.actualizarMascota(valor);

    const botonBorrar = document.getElementById("clear-completed");

    // Sin tareas completadas el botón sobra: se oculta todo el pie
    botonBorrar.closest(".pie-lista").hidden = !this.tareas.some(
      (t) => t.completada,
    );
  }

  // El gato cambia de cara y de mensaje según el progreso
  actualizarMascota(valor) {
    const escena = document.getElementById("progress-bar");
    const mensaje = document.getElementById("mascot-message");

    let estado;

    if (this.tareas.length === 0) {
      estado = ["vacio", "¡Miau! Añade una tarea y empezamos."];
    } else if (valor === 100) {
      estado = ["encantado", "¡Cuenco lleno! Todo hecho."];
    } else if (valor >= 50) {
      estado = ["feliz", "¡Más de la mitad! Sigue así."];
    } else if (valor > 0) {
      estado = ["contento", "¡Buen comienzo! Ya huele a pienso."];
    } else {
      estado = ["triste", "Mi cuenco está vacío… ¿completamos una?"];
    }

    escena.dataset.mood = estado[0];

    // Solo se actualiza si cambia, para que el lector de pantalla no lo repita
    if (mensaje.textContent !== estado[1]) {
      mensaje.textContent = estado[1];
    }
  }

  // Crea una etiqueta de categoría o fecha
  crearEtiqueta(texto, clase) {
    const etiqueta = document.createElement("span");

    etiqueta.textContent = texto;
    etiqueta.className = `task-tag ${clase}`;

    return etiqueta;
  }

  // Texto y clase de la etiqueta de fecha límite
  datosFecha(tarea) {
    const [anio, mes, dia] = tarea.fecha.split("-").map(Number);
    const fecha = new Date(anio, mes - 1, dia);
    const opciones = { day: "numeric", month: "short" };

    if (anio !== new Date().getFullYear()) {
      opciones.year = "numeric";
    }

    const texto = new Intl.DateTimeFormat("es-ES", opciones).format(fecha);
    const hoy = Tareas.hoy();

    if (!tarea.completada && tarea.fecha < hoy) {
      return [`Venció el ${texto}`, "due due-late"];
    }

    if (!tarea.completada && tarea.fecha === hoy) {
      return ["Vence hoy", "due due-today"];
    }

    return [`Hasta el ${texto}`, "due"];
  }

  // Tres almohadillas: se rellenan 3, 2 o 1 según la prioridad
  crearPrioridad(prioridad) {
    const niveles = { alta: 3, media: 2, baja: 1 };
    const marca = document.createElement("span");
    const texto = document.createElement("span");

    marca.className = `prioridad priority-${prioridad}`;
    marca.title = `Prioridad ${prioridad}`;
    texto.className = "sr-only";
    texto.textContent = `Prioridad ${prioridad}`;
    marca.append(texto);

    for (let i = 0; i < 3; i++) {
      const almohadilla = document.createElement("i");

      almohadilla.setAttribute("aria-hidden", "true");
      almohadilla.classList.toggle("llena", i < niveles[prioridad]);
      marca.append(almohadilla);
    }

    return marca;
  }

  // Botón con icono para las acciones de la tarjeta
  crearBotonIcono(trazado, etiqueta, titulo) {
    const boton = document.createElement("button");

    boton.type = "button";
    boton.title = titulo;
    boton.setAttribute("aria-label", etiqueta);
    boton.innerHTML = `<svg class="icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${trazado}" /></svg>`;

    return boton;
  }

  // Crea la tarjeta de una tarea
  crearTarjeta(tarea) {
    const tarjeta = document.createElement("article");
    tarjeta.className = "task-card";
    tarjeta.classList.add(tarea.prioridad);
    tarjeta.dataset.id = tarea.id;

    if (tarea.completada) {
      tarjeta.classList.add("completed");
    }

    // Casilla para completar la tarea
    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.checked = tarea.completada;
    checkbox.setAttribute("aria-label", `Completar "${tarea.titulo}"`);

    checkbox.addEventListener("change", () => {
      this.cambiarEstado(tarea.id);
    });

    // Contenido de la tarjeta
    const contenido = document.createElement("div");
    contenido.className = "task-content";

    const titulo = document.createElement("h3");
    titulo.textContent = tarea.titulo;
    titulo.className = "task-title";

    const etiquetas = document.createElement("div");
    etiquetas.className = "task-tags";

    etiquetas.appendChild(this.crearEtiqueta(tarea.categoria, "category"));

    if (tarea.fecha) {
      etiquetas.appendChild(this.crearEtiqueta(...this.datosFecha(tarea)));
    }

    contenido.append(titulo, etiquetas);

    // Botones de edición y eliminación
    const acciones = document.createElement("div");
    acciones.className = "task-actions";

    const botonEditar = this.crearBotonIcono(
      "M4 20h4L19 9l-4-4L4 16v4Z M13.5 6.5l4 4",
      `Editar "${tarea.titulo}"`,
      "Editar tarea",
    );

    botonEditar.addEventListener("click", () => {
      this.iniciarEdicion(tarea);
    });

    const botonEliminar = this.crearBotonIcono(
      "M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3",
      `Eliminar "${tarea.titulo}"`,
      "Eliminar tarea",
    );
    botonEliminar.classList.add("borrar");

    botonEliminar.addEventListener("click", () => {
      const indice = this.indiceVisible(tarea.id);

      this.eliminar(tarea.id);
      this.enfocarTrasBorrar(indice);
    });

    acciones.append(botonEditar, botonEliminar);
    tarjeta.append(
      checkbox,
      contenido,
      this.crearPrioridad(tarea.prioridad),
      acciones,
    );

    return tarjeta;
  }

  // Dibuja las tareas según el filtro seleccionado
  renderizar() {
    const lista = document.getElementById("task-list");
    const estadoVacio = document.getElementById("empty-state");

    lista.replaceChildren();

    const filtradas = this.tareas.filter((tarea) => {
      if (this.filtroActual === "pending") {
        return !tarea.completada;
      }

      if (this.filtroActual === "completed") {
        return tarea.completada;
      }

      return true;
    });

    filtradas.forEach((tarea) => {
      lista.appendChild(this.crearTarjeta(tarea));
    });

    // Muestra el mensaje adecuado si la lista está vacía
    estadoVacio.hidden = filtradas.length > 0;

    let textos;

    if (this.tareas.length === 0) {
      textos = [
        "¡Tu lista está esperando! ♡",
        "Aún no tienes tareas.",
        "Añade una tarea para empezar tu día.",
      ];
    } else if (this.filtroActual === "pending") {
      textos = [
        "¡Todo terminado! ✨",
        "No tienes tareas pendientes.",
        "¡Buen trabajo!",
      ];
    } else {
      textos = [
        "Aquí todavía no hay tareas ♡",
        "Aún no has completado ninguna tarea.",
        "Marca una tarea como hecha para verla aquí.",
      ];
    }

    document.getElementById("empty-title").textContent = textos[0];
    document.getElementById("empty-text").textContent = textos[1];
    document.getElementById("empty-hint").textContent = textos[2];

    // Cuántas tareas hay en cada filtro
    const completadas = this.tareas.length - this.pendientes();
    const contadores = {
      all: this.tareas.length,
      pending: this.pendientes(),
      completed: completadas,
    };

    document.querySelectorAll("[data-count]").forEach((contador) => {
      contador.textContent = contadores[contador.dataset.count];
    });

    // Actualiza el estilo del filtro activo
    document.querySelectorAll("#filters button").forEach((boton) => {
      const activo = boton.dataset.filter === this.filtroActual;

      boton.classList.toggle("active", activo);
      boton.setAttribute("aria-pressed", activo);
    });

    this.actualizarResumen();
  }

  // Posición de una tarea entre las tarjetas visibles
  indiceVisible(id) {
    const tarjetas = [...document.querySelectorAll("#task-list .task-card")];

    return tarjetas.findIndex((tarjeta) => tarjeta.dataset.id === String(id));
  }

  // Tras borrar, lleva el foco a la tarjeta que ocupa su lugar (o a la anterior)
  enfocarTrasBorrar(indice) {
    const tarjetas = document.querySelectorAll("#task-list .task-card");
    const destino = tarjetas[Math.min(indice, tarjetas.length - 1)];

    if (destino) {
      destino.querySelector('input[type="checkbox"]').focus();
    } else {
      document.getElementById("task-title").focus();
    }
  }

  // Prepara el formulario para editar una tarea
  iniciarEdicion(tarea) {
    this.idEditando = tarea.id;

    document.getElementById("task-title").value = tarea.titulo;
    document.getElementById("task-priority").value = tarea.prioridad;
    document.getElementById("task-category").value = tarea.categoria;
    document.getElementById("task-due").value = tarea.fecha;

    const titulo = document.getElementById("form-title");
    const botonGuardar = document.querySelector(
      '#add-task-form button[type="submit"]',
    );
    const cancelar = document.getElementById("cancel-edit");

    if (titulo) titulo.textContent = "Editar tarea ✧";
    botonGuardar.textContent = "Guardar cambios";

    if (cancelar) cancelar.hidden = false;

    document.getElementById("task-title").focus();
    document.getElementById("task-form").scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }

  // Restablece el formulario
  cancelarEdicion() {
    this.idEditando = null;

    const formulario = document.getElementById("add-task-form");
    formulario.reset();

    const titulo = document.getElementById("form-title");
    const botonGuardar = formulario.querySelector('button[type="submit"]');
    const cancelar = document.getElementById("cancel-edit");

    if (titulo) titulo.textContent = "Añadir tarea ✧";
    botonGuardar.textContent = "Añadir";

    if (cancelar) cancelar.hidden = true;
  }
}

// ==========================================
// INICIALIZACIÓN Y EVENTOS
// ==========================================

document.addEventListener("DOMContentLoaded", () => {
  const tareas = new Tareas();

  tareas.mostrarFecha();
  tareas.init();

  const formulario = document.getElementById("add-task-form");
  const campoTitulo = document.getElementById("task-title");
  const campoPrioridad = document.getElementById("task-priority");
  const campoCategoria = document.getElementById("task-category");
  const campoFecha = document.getElementById("task-due");

  // Añadir una tarea o guardar una edición
  formulario.addEventListener("submit", (evento) => {
    evento.preventDefault();

    const titulo = campoTitulo.value.trim();

    if (!titulo) {
      campoTitulo.focus();
      return;
    }

    if (tareas.idEditando !== null) {
      tareas.editar(
        tareas.idEditando,
        titulo,
        campoPrioridad.value,
        campoCategoria.value,
        campoFecha.value,
      );

      tareas.cancelarEdicion();
      tareas.anunciar("Cambios guardados");
    } else {
      tareas.agregar(
        titulo,
        campoPrioridad.value,
        campoCategoria.value,
        campoFecha.value,
      );

      formulario.reset();
      tareas.anunciar("Tarea añadida");
    }

    campoTitulo.focus();
  });

  // Filtros: Todas, Pendientes y Completadas
  document.querySelectorAll("#filters button").forEach((boton) => {
    boton.addEventListener("click", () => {
      tareas.filtroActual = boton.dataset.filter;
      tareas.renderizar();
    });
  });

  // Borrar las tareas completadas
  document.getElementById("clear-completed").addEventListener("click", () => {
    tareas.borrarCompletadas();

    // El botón queda desactivado: el foco pasa a "Deshacer"
    if (tareas.ultimoBorrado) {
      document.getElementById("toast-undo").focus();
    }
  });

  // Aviso para deshacer
  const aviso = document.getElementById("toast");

  document.getElementById("toast-undo").addEventListener("click", () => {
    tareas.deshacer();
  });

  aviso.addEventListener("mouseenter", () => tareas.pausarCierreAviso());
  aviso.addEventListener("focusin", () => tareas.pausarCierreAviso());
  aviso.addEventListener("mouseleave", () => {
    if (!aviso.contains(document.activeElement)) {
      tareas.programarCierreAviso();
    }
  });
  aviso.addEventListener("focusout", (evento) => {
    if (!aviso.hidden && !aviso.contains(evento.relatedTarget)) {
      tareas.programarCierreAviso();
    }
  });

  // Control+Z (o Cmd+Z) deshace el último borrado fuera de los campos de texto
  document.addEventListener("keydown", (evento) => {
    // En los campos de texto, Control+Z sigue deshaciendo lo que escribes
    const enCampo = evento.target.matches(
      'input[type="text"], input[type="date"], select, textarea',
    );

    if (
      (evento.ctrlKey || evento.metaKey) &&
      evento.key.toLowerCase() === "z" &&
      !enCampo &&
      tareas.ultimoBorrado
    ) {
      evento.preventDefault();
      tareas.deshacer();
    }
  });

  // Cancelar una edición
  const botonCancelar = document.getElementById("cancel-edit");

  if (botonCancelar) {
    botonCancelar.addEventListener("click", () => {
      tareas.cancelarEdicion();
    });
  }

  // Tema claro / oscuro
  new Tema(document.getElementById("theme-toggle")).init();
});
