
import { auth } from "./firebase.js";

import {
  iniciarSesion,
  obtenerSesionActual,
  redirigirSegunRol
} from "./auth.js";

import {
  signOut
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";

const formulario = document.getElementById("formLogin");
const correoInput = document.getElementById("correo");
const contrasenaInput = document.getElementById("contrasena");
const mostrarContrasena = document.getElementById("mostrarContrasena");
const iconoMostrar = document.getElementById("iconoMostrar");
const mensajeLogin = document.getElementById("mensajeLogin");
const botonIngresar = document.getElementById("botonIngresar");
const textoIngresar = document.getElementById("textoIngresar");
const flechaIngresar = document.getElementById("flechaIngresar");
const cargandoIngresar = document.getElementById("cargandoIngresar");
const anioActual = document.getElementById("anioActual");

let procesando = false;

const ICONO_OJO = `
  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"></path>
  <circle cx="12" cy="12" r="3"></circle>
`;

const ICONO_OJO_CERRADO = `
  <path d="M3 3l18 18"></path>
  <path d="M10.6 5.1A11.8 11.8 0 0 1 12 5c6.5 0 10 7 10 7a15.5 15.5 0 0 1-3.1 3.9"></path>
  <path d="M6.1 6.1C3.4 8.1 2 12 2 12s3.5 7 10 7a10.7 10.7 0 0 0 4.1-.8"></path>
  <path d="M10 10a3 3 0 0 0 4 4"></path>
`;

function establecerEstadoCarga(cargando, texto = "Ingresar al sistema") {
  procesando = cargando;

  botonIngresar.disabled = cargando;
  correoInput.disabled = cargando;
  contrasenaInput.disabled = cargando;
  mostrarContrasena.disabled = cargando;

  textoIngresar.textContent = cargando
    ? "Verificando acceso..."
    : texto;

  flechaIngresar.hidden = cargando;
  cargandoIngresar.hidden = !cargando;

  formulario.setAttribute("aria-busy", String(cargando));
}

function mostrarMensaje(mensaje, tipo = "error") {
  mensajeLogin.textContent = mensaje;
  mensajeLogin.className = "mensaje-login";

  if (tipo === "exito") {
    mensajeLogin.classList.add("exito");
  }

  if (tipo === "advertencia") {
    mensajeLogin.classList.add("advertencia");
  }

  mensajeLogin.hidden = false;
}

function ocultarMensaje() {
  mensajeLogin.hidden = true;
  mensajeLogin.textContent = "";
  mensajeLogin.className = "mensaje-login";
}

function obtenerMensajeError(error) {
  const codigo = error?.code || "";
  const mensaje = error?.message || "";

  const mensajes = {
    "auth/invalid-email": "El correo electrónico no tiene un formato válido.",
    "auth/invalid-credential": "El correo o la contraseña son incorrectos.",
    "auth/wrong-password": "El correo o la contraseña son incorrectos.",
    "auth/user-not-found": "El correo o la contraseña son incorrectos.",
    "auth/user-disabled": "Esta cuenta está deshabilitada. Comunícate con el administrador.",
    "auth/too-many-requests": "Se han realizado demasiados intentos. Espera unos minutos antes de volver a intentar.",
    "auth/network-request-failed": "No fue posible conectar con Firebase. Revisa tu conexión a internet.",
    "auth/operation-not-allowed": "El acceso mediante correo y contraseña no está habilitado.",
    "auth/invalid-api-key": "La configuración de Firebase no es válida.",
    "auth/app-not-authorized": "Este sitio no está autorizado para utilizar Firebase Authentication.",
    "permission-denied": "Tu cuenta no tiene permiso para consultar su perfil. Comunícate con el administrador.",
    "unavailable": "La base de datos no está disponible temporalmente. Intenta nuevamente."
  };

  if (mensajes[codigo]) {
    return mensajes[codigo];
  }

  if (
    mensaje.includes("no tiene un perfil") ||
    mensaje.includes("no está autorizada") ||
    mensaje.includes("se encuentra desactivada") ||
    mensaje.includes("no tiene un rol válido") ||
    mensaje.includes("nombre completo válido") ||
    mensaje.includes("verificar el correo")
  ) {
    return mensaje;
  }

  return "No fue posible iniciar sesión. Intenta nuevamente o comunícate con el administrador.";
}

function validarFormulario() {
  const correo = correoInput.value.trim().toLowerCase();
  const contrasena = contrasenaInput.value;

  if (!correo) {
    mostrarMensaje("Ingresa tu correo electrónico.");
    correoInput.focus();
    return null;
  }

  if (!correoInput.validity.valid) {
    mostrarMensaje("Ingresa una dirección de correo electrónico válida.");
    correoInput.focus();
    return null;
  }

  if (!contrasena) {
    mostrarMensaje("Ingresa tu contraseña.");
    contrasenaInput.focus();
    return null;
  }

  if (contrasena.length < 6) {
    mostrarMensaje("La contraseña debe contener al menos 6 caracteres.");
    contrasenaInput.focus();
    return null;
  }

  return {
    correo,
    contrasena
  };
}

async function procesarLogin(evento) {
  evento.preventDefault();

  if (procesando) {
    return;
  }

  ocultarMensaje();

  const datos = validarFormulario();

  if (!datos) {
    return;
  }

  establecerEstadoCarga(true);

  try {
    const empleado = await iniciarSesion(
      datos.correo,
      datos.contrasena
    );

    mostrarMensaje(
      `Bienvenido, ${empleado.nombre}. Preparando tu espacio de trabajo...`,
      "exito"
    );

    textoIngresar.textContent = "Acceso autorizado";

    redirigirSegunRol(empleado);
  } catch (error) {
    mostrarMensaje(obtenerMensajeError(error));
    establecerEstadoCarga(false);
  }
}

function alternarContrasena() {
  const visible = contrasenaInput.type === "text";

  contrasenaInput.type = visible ? "password" : "text";

  mostrarContrasena.setAttribute(
    "aria-label",
    visible ? "Mostrar contraseña" : "Ocultar contraseña"
  );

  mostrarContrasena.setAttribute(
    "aria-pressed",
    String(!visible)
  );

  iconoMostrar.innerHTML = visible
    ? ICONO_OJO
    : ICONO_OJO_CERRADO;
}

async function verificarSesionExistente() {
  establecerEstadoCarga(true);

  try {
    const empleado = await obtenerSesionActual(true);

    if (empleado) {
      mostrarMensaje(
        `Sesión activa: ${empleado.nombre}. Redirigiendo...`,
        "exito"
      );

      redirigirSegunRol(empleado);
      return;
    }

    establecerEstadoCarga(false);
  } catch (error) {
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }

    establecerEstadoCarga(false);

    mostrarMensaje(
      obtenerMensajeError(error),
      "advertencia"
    );
  }
}

function inicializarLogin() {
  if (anioActual) {
    anioActual.textContent = new Date().getFullYear();
  }

  formulario.addEventListener("submit", procesarLogin);

  mostrarContrasena.addEventListener(
    "click",
    alternarContrasena
  );

  correoInput.addEventListener("input", ocultarMensaje);
  contrasenaInput.addEventListener("input", ocultarMensaje);

  verificarSesionExistente();
}

inicializarLogin();
