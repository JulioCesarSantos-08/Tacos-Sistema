import { iniciarNotificaciones } from './notificaciones.js';
import { MODOS_TRABAJO, protegerPagina, volverAdministracion, cerrarSesion } from "./auth.js";
import { inicializarPedidos } from "./admin/pedidos.js";
import { inicializarCocina } from "./cocina.js";
import { inicializarRecepcion } from "./recepcion.js";
import { inicializarRepartidores } from "./repartidores.js";

const modo = document.body.dataset.modo;
const titulos = { mesero: "Mesero", cocina: "Cocina", recepcion: "RecepciÃ³n", repartidor: "Repartidor" };
const pendientes = {
  cocina: "AquÃ­ llegarÃ¡n las comandas asignadas a Cocina 1 y Cocina 2.",
  recepcion: "AquÃ­ se registrarÃ¡n los pedidos por telÃ©fono, WhatsApp, para recoger y a domicilio.",
  repartidor: "AquÃ­ se mostrarÃ¡n las entregas asignadas y sus estados."
};

async function iniciar() {
  const empleado = await protegerPagina([modo]);
  if (!empleado) return;
  document.getElementById("nombreEmpleado").textContent = empleado.nombre;
  document.getElementById("tituloPanel").textContent = `Panel de ${titulos[modo]}`;
  document.getElementById("cargando").hidden = true;
  document.getElementById("aplicacion").hidden = false; iniciarNotificaciones();
  const regreso = document.getElementById("volverAdmin");
  regreso.hidden = empleado.rol !== "admin";
  regreso.addEventListener("click", () => volverAdministracion());
  document.getElementById("salir").addEventListener("click", async () => {
    if (confirm("Â¿Deseas cerrar sesiÃ³n?")) await cerrarSesion();
  });
  if (modo === MODOS_TRABAJO.MESERO) {
    inicializarPedidos();
  } else if (modo === MODOS_TRABAJO.COCINA) {
    inicializarCocina();
  } else if (modo === MODOS_TRABAJO.RECEPCION) {
    inicializarRecepcion();
  } else if (modo === MODOS_TRABAJO.REPARTIDOR) {
    inicializarRepartidores();
  } else {
    document.getElementById("contenidoOperativo").innerHTML = `<div class="aviso"><h2>Panel de ${titulos[modo]}</h2><p>${pendientes[modo]}</p><p>Tu sesiÃ³n y permisos ya estÃ¡n conectados. La operaciÃ³n se integrarÃ¡ en el siguiente mÃ³dulo.</p></div>`;
  }
}

iniciar().catch(error => {
  console.error(error);
  document.getElementById("cargando").textContent = "No se pudo iniciar el panel. Verifica tu sesiÃ³n.";
});
