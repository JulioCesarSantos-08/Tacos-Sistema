
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-auth.js";

import {
  doc,
  getDoc
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

const ROLES = Object.freeze({
  ADMIN: "admin",
  MESERO: "mesero",
  COCINA: "cocina",
  RECEPCION: "recepcion",
  REPARTIDOR: "repartidor"
});

const MODOS_TRABAJO = Object.freeze({
  ADMINISTRACION: "administracion",
  MESERO: "mesero",
  COCINA: "cocina",
  RECEPCION: "recepcion",
  REPARTIDOR: "repartidor"
});

const RUTAS = Object.freeze({
  login: "index.html",
  administracion: "admin/admin.html",
  mesero: "meseros/index.html",
  cocina: "cocina/index.html",
  recepcion: "recepcion/index.html",
  repartidor: "repartidores/index.html"
});

const MODOS_VALIDOS = Object.values(MODOS_TRABAJO);
const ROLES_VALIDOS = Object.values(ROLES);

const URL_BASE = new URL("../", import.meta.url);

let empleadoActual = null;
let promesaSesion = null;

function normalizarNombre(nombre) {
  return String(nombre ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleUpperCase("es-MX");
}

function contarLetras(nombre) {
  const coincidencias = normalizarNombre(nombre).match(/\p{L}/gu);
  return coincidencias ? coincidencias.length : 0;
}

function validarNombreCompleto(nombre) {
  const nombreNormalizado = normalizarNombre(nombre);

  if (!nombreNormalizado) {
    return {
      valido: false,
      nombre: "",
      mensaje: "Ingresa el nombre completo del empleado."
    };
  }

  if (contarLetras(nombreNormalizado) < 12) {
    return {
      valido: false,
      nombre: nombreNormalizado,
      mensaje: "El nombre completo debe contener al menos 12 letras."
    };
  }

  const palabras = nombreNormalizado.split(" ").filter(Boolean);

  if (palabras.length < 3) {
    return {
      valido: false,
      nombre: nombreNormalizado,
      mensaje: "Ingresa el nombre y los apellidos del empleado."
    };
  }

  if (!/^[\p{L}\p{M} .'-]+$/u.test(nombreNormalizado)) {
    return {
      valido: false,
      nombre: nombreNormalizado,
      mensaje: "El nombre contiene caracteres no permitidos."
    };
  }

  return {
    valido: true,
    nombre: nombreNormalizado,
    mensaje: ""
  };
}

function obtenerRuta(ruta) {
  return new URL(ruta, URL_BASE).href;
}

function irALogin() {
  window.location.replace(obtenerRuta(RUTAS.login));
}

function obtenerClaveModo(uid) {
  return `tacos_sistema_modo_${uid}`;
}

function obtenerModoPredeterminado(rol) {
  if (rol === ROLES.ADMIN) {
    return MODOS_TRABAJO.ADMINISTRACION;
  }

  return rol;
}

function puedeUsarModo(empleado, modo) {
  if (!empleado || !empleado.activo) {
    return false;
  }

  if (!MODOS_VALIDOS.includes(modo)) {
    return false;
  }

  if (empleado.rol === ROLES.ADMIN) {
    return true;
  }

  return empleado.rol === modo;
}

function obtenerModoTrabajo(empleado = empleadoActual) {
  if (!empleado) {
    return null;
  }

  const predeterminado = obtenerModoPredeterminado(empleado.rol);

  try {
    const guardado = sessionStorage.getItem(
      obtenerClaveModo(empleado.uid)
    );

    if (puedeUsarModo(empleado, guardado)) {
      return guardado;
    }
  } catch {
    return predeterminado;
  }

  return predeterminado;
}

function guardarModoTrabajo(modo, empleado = empleadoActual) {
  if (!empleado) {
    throw new Error("No existe una sesión de empleado activa.");
  }

  if (!puedeUsarModo(empleado, modo)) {
    throw new Error("No tienes permiso para utilizar este módulo.");
  }

  try {
    sessionStorage.setItem(
      obtenerClaveModo(empleado.uid),
      modo
    );
  } catch {
    if (modo !== obtenerModoPredeterminado(empleado.rol)) {
      throw new Error(
        "No fue posible conservar el modo de trabajo en este navegador."
      );
    }
  }

  return modo;
}

function obtenerRutaModo(modo) {
  const ruta = RUTAS[modo];

  if (!ruta) {
    throw new Error("El módulo solicitado no existe.");
  }

  return obtenerRuta(ruta);
}

function redirigirSegunRol(empleado = empleadoActual) {
  if (!empleado) {
    irALogin();
    return;
  }

  const modo = obtenerModoTrabajo(empleado);
  window.location.replace(obtenerRutaModo(modo));
}

function cambiarModoTrabajo(modo) {
  guardarModoTrabajo(modo);
  window.location.assign(obtenerRutaModo(modo));
}

function volverAdministracion() {
  if (!empleadoActual || empleadoActual.rol !== ROLES.ADMIN) {
    throw new Error("Esta función es exclusiva del administrador.");
  }

  cambiarModoTrabajo(MODOS_TRABAJO.ADMINISTRACION);
}

function validarPerfilEmpleado(uid, datos, correoAuth) {
  if (!datos || typeof datos !== "object") {
    throw new Error("Tu cuenta no tiene un perfil de empleado registrado.");
  }

  if (datos.activo !== true) {
    throw new Error(
      "Tu cuenta se encuentra desactivada. Comunícate con el administrador."
    );
  }

  if (!ROLES_VALIDOS.includes(datos.rol)) {
    throw new Error(
      "Tu cuenta no tiene un rol válido. Comunícate con el administrador."
    );
  }

  const validacion = validarNombreCompleto(datos.nombre || datos.nombreCompleto);

  if (!validacion.valido) {
    throw new Error(
      "Tu perfil no tiene un nombre completo válido. Solicita su corrección al administrador."
    );
  }

  const correo = String(correoAuth ?? "").trim().toLowerCase();

  if (!correo) {
    throw new Error(
      "No fue posible verificar el correo electrónico de tu cuenta."
    );
  }

  return Object.freeze({
    uid,
    nombre: validacion.nombre,
    correo,
    rol: datos.rol,
    activo: true
  });
}

async function cargarPerfilEmpleado(usuario) {
  if (!usuario) {
    throw new Error("No existe una sesión autenticada.");
  }

  const referencia = doc(db, "empleados", usuario.uid);
  const documento = await getDoc(referencia);

  if (!documento.exists()) {
    throw new Error(
      "Tu cuenta existe, pero todavía no está autorizada para ingresar al sistema."
    );
  }

  return validarPerfilEmpleado(
    usuario.uid,
    documento.data(),
    usuario.email
  );
}

function esperarEstadoAuth() {
  return new Promise((resolve, reject) => {
    const cancelar = onAuthStateChanged(
      auth,
      usuario => {
        cancelar();
        resolve(usuario);
      },
      error => {
        cancelar();
        reject(error);
      }
    );
  });
}

async function obtenerSesionActual(forzarRecarga = false) {
  if (forzarRecarga) {
    promesaSesion = null;
    empleadoActual = null;
  }

  if (promesaSesion) {
    return promesaSesion;
  }

  const solicitud = (async () => {
    const usuario = await esperarEstadoAuth();

    if (!usuario || usuario.isAnonymous) {
      empleadoActual = null;
      return null;
    }

    const perfil = await cargarPerfilEmpleado(usuario);
    empleadoActual = perfil;

    return perfil;
  })();

  promesaSesion = solicitud;

  try {
    return await solicitud;
  } catch (error) {
    if (promesaSesion === solicitud) {
      promesaSesion = null;
    }

    empleadoActual = null;
    throw error;
  }
}

async function iniciarSesion(correo, contrasena) {
  const email = String(correo ?? "").trim().toLowerCase();
  const password = String(contrasena ?? "");

  if (!email || !password) {
    throw new Error("Ingresa tu correo electrónico y contraseña.");
  }

  const credenciales = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  try {
    const empleado = await cargarPerfilEmpleado(credenciales.user);

    empleadoActual = empleado;
    promesaSesion = Promise.resolve(empleado);

    guardarModoTrabajo(
      obtenerModoPredeterminado(empleado.rol),
      empleado
    );

    return empleado;
  } catch (error) {
    empleadoActual = null;
    promesaSesion = null;
    await signOut(auth);
    throw error;
  }
}

async function cerrarSesion() {
  const uid = empleadoActual?.uid || auth.currentUser?.uid;

  if (uid) {
    try {
      sessionStorage.removeItem(obtenerClaveModo(uid));
    } catch {
    }
  }

  await signOut(auth);

  empleadoActual = null;
  promesaSesion = null;

  irALogin();
}

async function protegerPagina(modosPermitidos = []) {
  try {
    const empleado = await obtenerSesionActual(true);

    if (!empleado) {
      irALogin();
      return null;
    }

    const modo = obtenerModoTrabajo(empleado);

    if (
      modosPermitidos.length > 0 &&
      !modosPermitidos.includes(modo)
    ) {
      redirigirSegunRol(empleado);
      return null;
    }

    return empleado;
  } catch (error) {
    empleadoActual = null;

    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }

    irALogin();
    return null;
  }
}

function obtenerEmpleadoActual() {
  return empleadoActual;
}

function esAdministrador(empleado = empleadoActual) {
  return Boolean(
    empleado &&
    empleado.activo &&
    empleado.rol === ROLES.ADMIN
  );
}

function crearDatosResponsable(empleado = empleadoActual) {
  if (!empleado || !empleado.activo) {
    throw new Error("No hay un empleado autorizado.");
  }

  return {
    uid: empleado.uid,
    nombre: empleado.nombre,
    rol: empleado.rol
  };
}

export {
  ROLES,
  MODOS_TRABAJO,
  RUTAS,
  normalizarNombre,
  contarLetras,
  validarNombreCompleto,
  obtenerRuta,
  obtenerRutaModo,
  obtenerModoPredeterminado,
  obtenerModoTrabajo,
  guardarModoTrabajo,
  cambiarModoTrabajo,
  volverAdministracion,
  puedeUsarModo,
  iniciarSesion,
  cerrarSesion,
  obtenerSesionActual,
  obtenerEmpleadoActual,
  cargarPerfilEmpleado,
  protegerPagina,
  redirigirSegunRol,
  esAdministrador,
  crearDatosResponsable
};
