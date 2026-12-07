# Task Meownager 🐱

Gestor de tareas con estética pastel y una mascota gatuna que te anima según avanzas.
Funciona en el navegador, sin instalación y sin dependencias: las tareas se guardan
en tu propio dispositivo.

**Demo:** <https://lidtol.github.io/Task-Meownager/>

## Funcionalidades

- Añadir, editar y eliminar tareas.
- Prioridad (alta, media o baja) con color propio en cada tarjeta.
- Categoría libre para cada tarea.
- Fecha límite opcional, con aviso de las tareas que vencen hoy o están atrasadas.
- Marcar tareas como completadas y borrar todas las completadas de una vez.
- Deshacer los borrados desde el aviso o con Control+Z.
- Filtros: todas, pendientes y completadas.
- Resumen con tareas pendientes y barra de progreso.
- Mascota que cambia de cara y de mensaje según el progreso.
- Modo claro y modo oscuro, que recuerda tu elección o sigue la del sistema.
- Guardado automático en `localStorage`.
- Pensado para ser accesible: etiquetas en el formulario, textos para lectores
  de pantalla y contraste suficiente.

## Tecnologías

- HTML5
- CSS3 (variables CSS, Flexbox, tema oscuro con `data-theme`)
- JavaScript vanilla (clases ES6, `localStorage`)
- Fuente [Nunito](https://fonts.google.com/specimen/Nunito) de Google Fonts
- Tests con el ejecutor de Node (`node --test`) y jsdom
- GitHub Actions: validación de HTML, enlaces, formato con Prettier, tests y auditoría con Lighthouse CI
- GitHub Pages para la publicación

## Capturas

<!-- Añade aquí las capturas, por ejemplo: ![Modo claro](docs/captura-claro.png) -->

_Próximamente._

## Uso en local

Clona el repositorio y abre `index.html` en el navegador. No hace falta compilar nada.

```bash
git clone https://github.com/Lidtol/Task-Meownager.git
```

## Tests

Necesitas Node 22 o superior.

```bash
npm install
npm test
```
