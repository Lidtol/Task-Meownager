// Tests de la app con el ejecutor de Node (node --test) y jsdom.
// Cargan index.html y js/app.js tal cual, como lo haría el navegador.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const raiz = path.join(__dirname, "..");
const html = fs
  .readFileSync(path.join(raiz, "index.html"), "utf8")
  .replace(/<script src="js\/app\.js" defer><\/script>/, "");
const codigo = fs.readFileSync(path.join(raiz, "js", "app.js"), "utf8");

const CLAVE = "task-meownager-tareas";

// Fecha en formato AAAA-MM-DD desplazada unos días respecto a hoy
function fechaRelativa(dias) {
  const fecha = new Date();

  fecha.setDate(fecha.getDate() + dias);

  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");

  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

function tarea(id, datos = {}) {
  return {
    id,
    titulo: `Tarea ${id}`,
    prioridad: "media",
    categoria: "Casa",
    completada: false,
    ...datos,
  };
}

// Arranca la app con el almacenamiento y las preferencias indicadas
function abrirApp(t, { almacen = {}, sistemaOscuro = false } = {}) {
  const oyentesSistema = [];

  const dom = new JSDOM(html, {
    url: "https://example.test/",
    runScripts: "dangerously",
    beforeParse(ventana) {
      for (const [clave, valor] of Object.entries(almacen)) {
        ventana.localStorage.setItem(clave, valor);
      }

      ventana.matchMedia = () => ({
        matches: sistemaOscuro,
        addEventListener: (_tipo, oyente) => oyentesSistema.push(oyente),
      });

      // jsdom no implementa scrollIntoView
      ventana.HTMLElement.prototype.scrollIntoView = () => {};
    },
  });

  const ventana = dom.window;
  const documento = ventana.document;

  ventana.eval(codigo);
  documento.dispatchEvent(new ventana.Event("DOMContentLoaded"));

  // Cierra la ventana al acabar para detener los temporizadores pendientes
  t.after(() => ventana.close());

  const app = {
    ventana,
    documento,
    $: (selector) => documento.querySelector(selector),
    $$: (selector) => [...documento.querySelectorAll(selector)],
    titulos: () =>
      app.$$("#task-list .task-title").map((titulo) => titulo.textContent),
    guardadas: () => JSON.parse(ventana.localStorage.getItem(CLAVE)),
    cambiarSistema: (oscuro) =>
      oyentesSistema.forEach((oyente) => oyente({ matches: oscuro })),
    enviar(titulo, { prioridad = "media", categoria = "", fecha = "" } = {}) {
      app.$("#task-title").value = titulo;
      app.$("#task-priority").value = prioridad;
      app.$("#task-category").value = categoria;
      app.$("#task-due").value = fecha;
      app
        .$("#add-task-form")
        .dispatchEvent(new ventana.Event("submit", { cancelable: true }));
    },
    tarjeta: (titulo) =>
      app
        .$$("#task-list .task-card")
        .find((c) => c.querySelector(".task-title").textContent === titulo),
  };

  return app;
}

function conTareas(lista) {
  return { almacen: { [CLAVE]: JSON.stringify(lista) } };
}

// ---------- Añadir y editar ----------

test("añade una tarea con su prioridad, categoría y textos accesibles", (t) => {
  const app = abrirApp(t);

  app.enviar("Comprar pienso", { prioridad: "alta", categoria: "Gato" });

  const tarjeta = app.tarjeta("Comprar pienso");

  assert.ok(tarjeta.classList.contains("alta"));
  assert.equal(tarjeta.querySelector(".category").textContent, "Gato");
  assert.equal(
    tarjeta.querySelector('input[type="checkbox"]').getAttribute("aria-label"),
    'Completar "Comprar pienso"',
  );
  assert.deepEqual(
    Array.from(tarjeta.querySelectorAll("button"), (b) =>
      b.getAttribute("aria-label"),
    ),
    ['Editar "Comprar pienso"', 'Eliminar "Comprar pienso"'],
  );
  assert.equal(app.guardadas().length, 1);
  assert.equal(app.$("#task-title").value, "");
});

test("no añade tareas con el título vacío y usa «Otros» sin categoría", (t) => {
  const app = abrirApp(t);

  app.enviar("   ");
  assert.equal(app.titulos().length, 0);

  app.enviar("Sin categoría");
  assert.equal(app.guardadas()[0].categoria, "Otros");
});

test("edita una tarea y vuelve al modo «Añadir»", (t) => {
  const app = abrirApp(t, conTareas([tarea(1)]));

  app.tarjeta("Tarea 1").querySelector("button").click();

  assert.equal(app.$("#form-title").textContent, "Editar tarea ✧");
  assert.equal(app.$("#cancel-edit").hidden, false);

  app.enviar("Tarea editada", { prioridad: "baja", categoria: "Estudio" });

  assert.deepEqual(app.titulos(), ["Tarea editada"]);
  assert.equal(app.guardadas()[0].prioridad, "baja");
  assert.equal(app.$("#form-title").textContent, "Añadir tarea ✧");
  assert.equal(app.$("#cancel-edit").hidden, true);
});

// ---------- Guardado ----------

test("migra las tareas de la clave antigua y la borra", (t) => {
  const antiguas = JSON.stringify([tarea(1, { titulo: "De antes" })]);
  const app = abrirApp(t, {
    almacen: { "cute-task-manager-tareas": antiguas },
  });

  assert.deepEqual(app.titulos(), ["De antes"]);
  assert.equal(
    app.ventana.localStorage.getItem("cute-task-manager-tareas"),
    null,
  );
  assert.ok(app.ventana.localStorage.getItem(CLAVE));
});

test("descarta datos no válidos y añade la fecha vacía a tareas antiguas", (t) => {
  const app = abrirApp(
    t,
    conTareas([
      tarea(1),
      { id: "x", titulo: "Id no válido" },
      tarea(3, { prioridad: "urgente" }),
      tarea(4, { fecha: "mañana" }),
    ]),
  );

  assert.deepEqual(app.titulos(), ["Tarea 1", "Tarea 4"]);

  app.tarjeta("Tarea 1").querySelector('input[type="checkbox"]').click();

  assert.ok(app.guardadas().every((t) => t.fecha === ""));
});

// ---------- Borrar y deshacer ----------

test("borrar muestra el aviso y deshacer devuelve la tarea a su sitio", (t) => {
  const app = abrirApp(t, conTareas([tarea(1), tarea(2), tarea(3)]));

  app.tarjeta("Tarea 2").querySelectorAll("button")[1].click();

  assert.deepEqual(app.titulos(), ["Tarea 1", "Tarea 3"]);
  assert.equal(app.$("#toast").hidden, false);
  assert.equal(
    app.$("#toast-message").textContent,
    'Tarea "Tarea 2" eliminada',
  );

  // El foco pasa a la tarjeta que ocupa su lugar
  assert.equal(
    app.documento.activeElement.getAttribute("aria-label"),
    'Completar "Tarea 3"',
  );

  app.$("#toast-undo").click();

  assert.deepEqual(app.titulos(), ["Tarea 1", "Tarea 2", "Tarea 3"]);
  assert.equal(app.guardadas().length, 3);
  assert.equal(app.$("#toast").hidden, true);
});

test("Control+Z deshace el borrado, también con el foco en una casilla", (t) => {
  const app = abrirApp(t, conTareas([tarea(1), tarea(2)]));

  app.tarjeta("Tarea 1").querySelectorAll("button")[1].click();
  app.documento.activeElement.dispatchEvent(
    new app.ventana.KeyboardEvent("keydown", {
      key: "z",
      ctrlKey: true,
      bubbles: true,
    }),
  );

  assert.deepEqual(app.titulos(), ["Tarea 1", "Tarea 2"]);
});

test("borrar completadas se puede deshacer y conserva el orden", (t) => {
  const app = abrirApp(
    t,
    conTareas([
      tarea(1, { completada: true }),
      tarea(2),
      tarea(3, { completada: true }),
    ]),
  );

  app.$("#clear-completed").click();

  assert.deepEqual(app.titulos(), ["Tarea 2"]);
  assert.equal(
    app.$("#toast-message").textContent,
    "2 tareas completadas eliminadas",
  );
  assert.equal(app.documento.activeElement.id, "toast-undo");

  app.$("#toast-undo").click();

  assert.deepEqual(app.titulos(), ["Tarea 1", "Tarea 2", "Tarea 3"]);
});

test("el aviso se cierra solo y entonces ya no se puede deshacer", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });

  const app = abrirApp(t, conTareas([tarea(1)]));

  app.tarjeta("Tarea 1").querySelectorAll("button")[1].click();
  assert.equal(app.$("#toast").hidden, false);

  t.mock.timers.tick(6000);

  assert.equal(app.$("#toast").hidden, true);
  assert.deepEqual(app.titulos(), []);
});

// ---------- Fecha límite ----------

test("marca las tareas atrasadas y las que vencen hoy", (t) => {
  const app = abrirApp(
    t,
    conTareas([
      tarea(1, { fecha: fechaRelativa(-1) }),
      tarea(2, { fecha: fechaRelativa(0) }),
      tarea(3, { fecha: fechaRelativa(3) }),
      tarea(4, { fecha: fechaRelativa(-1), completada: true }),
      tarea(5, { fecha: "" }),
    ]),
  );

  const fecha = (titulo) => app.tarjeta(titulo).querySelector(".due");

  assert.ok(fecha("Tarea 1").classList.contains("due-late"));
  assert.match(fecha("Tarea 1").textContent, /^Venció el /);
  assert.ok(fecha("Tarea 2").classList.contains("due-today"));
  assert.match(fecha("Tarea 2").textContent, /Vence hoy/);
  assert.equal(fecha("Tarea 3").className, "task-tag due");
  assert.equal(fecha("Tarea 4").className, "task-tag due");
  assert.equal(fecha("Tarea 5"), null);
});

test("guarda la fecha al añadir y la carga al editar", (t) => {
  const app = abrirApp(t);
  const manana = fechaRelativa(1);

  app.enviar("Con fecha", { fecha: manana });

  assert.equal(app.guardadas()[0].fecha, manana);
  assert.equal(app.$("#task-due").value, "");

  app.tarjeta("Con fecha").querySelector("button").click();

  assert.equal(app.$("#task-due").value, manana);
});

// ---------- Resumen, filtros y estado vacío ----------

test("actualiza pendientes y progreso", (t) => {
  const app = abrirApp(
    t,
    conTareas([tarea(1, { completada: true }), tarea(2), tarea(3), tarea(4)]),
  );

  assert.equal(app.$("#pending-tasks").textContent, "3");
  assert.equal(app.$("#progress-bar").getAttribute("aria-valuenow"), "25");
  assert.equal(app.$("#progress-percentage").textContent, "25%");
  assert.equal(
    app.$("#progress-bar").style.getPropertyValue("--lleno"),
    "0.512",
  );
});

test("el gato cambia de expresión según el progreso", (t) => {
  const app = abrirApp(t);
  const animo = () => app.$("#progress-bar").dataset.mood;

  assert.equal(animo(), "vacio");

  app.enviar("Una");
  app.enviar("Otra");
  assert.equal(animo(), "triste");

  const casillas = () => app.$$('#task-list input[type="checkbox"]');

  casillas()[0].click();
  assert.equal(animo(), "feliz");

  casillas()[1].click();
  assert.equal(animo(), "encantado");
  assert.equal(
    app.$("#mascot-message").textContent,
    "¡Cuenco lleno! Todo hecho.",
  );
});

test("los filtros muestran cuántas tareas hay en cada uno", (t) => {
  const app = abrirApp(
    t,
    conTareas([tarea(1, { completada: true }), tarea(2), tarea(3)]),
  );
  const contador = (filtro) =>
    app.$('[data-count="' + filtro + '"]').textContent;

  assert.equal(contador("all"), "3");
  assert.equal(contador("pending"), "2");
  assert.equal(contador("completed"), "1");
});

test("la prioridad se ve con almohadillas y se lee como texto", (t) => {
  const app = abrirApp(
    t,
    conTareas([
      tarea(1, { prioridad: "alta" }),
      tarea(2, { prioridad: "baja" }),
    ]),
  );
  const prioridad = (titulo) => app.tarjeta(titulo).querySelector(".prioridad");

  assert.equal(prioridad("Tarea 1").querySelectorAll(".llena").length, 3);
  assert.equal(prioridad("Tarea 2").querySelectorAll(".llena").length, 1);
  assert.equal(
    prioridad("Tarea 1").querySelector(".sr-only").textContent,
    "Prioridad alta",
  );
});

test("los filtros muestran el estado vacío con el texto adecuado", (t) => {
  const app = abrirApp(t, conTareas([tarea(1)]));

  assert.equal(app.$("#empty-state").hidden, true);

  app.$('[data-filter="completed"]').click();

  assert.equal(app.$("#empty-state").hidden, false);
  assert.equal(
    app.$("#empty-text").textContent,
    "Aún no has completado ninguna tarea.",
  );
  assert.equal(
    app.$('[data-filter="completed"]').getAttribute("aria-pressed"),
    "true",
  );

  app.$('[data-filter="pending"]').click();

  assert.equal(app.$("#empty-state").hidden, true);
  assert.deepEqual(app.titulos(), ["Tarea 1"]);
});

test("sin tareas, el estado vacío invita a empezar", (t) => {
  const app = abrirApp(t);

  assert.equal(app.$("#empty-state").hidden, false);
  assert.equal(
    app.$("#empty-title").textContent,
    "¡Tu lista está esperando! ♡",
  );
});

// ---------- Tema ----------

test("aplica el tema guardado y actualiza el botón al cambiarlo", (t) => {
  const app = abrirApp(t, { almacen: { theme: "dark" } });
  const boton = app.$("#theme-toggle");

  assert.equal(app.documento.documentElement.dataset.theme, "dark");
  assert.equal(boton.getAttribute("aria-pressed"), "true");
  assert.equal(boton.getAttribute("aria-label"), "Activar modo claro");

  boton.click();

  assert.equal(app.documento.documentElement.dataset.theme, "light");
  assert.equal(boton.getAttribute("aria-pressed"), "false");
  assert.equal(app.ventana.localStorage.getItem("theme"), "light");
});

test("sin tema elegido sigue al sistema, también cuando cambia", (t) => {
  const app = abrirApp(t, { sistemaOscuro: true });
  const raizHtml = app.documento.documentElement;

  assert.equal(raizHtml.dataset.theme, "dark");

  app.cambiarSistema(false);
  assert.equal(raizHtml.dataset.theme, "light");

  // Tras elegir con el botón, el sistema ya no manda
  app.$("#theme-toggle").click();
  app.cambiarSistema(false);
  assert.equal(raizHtml.dataset.theme, "dark");
});
