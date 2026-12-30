import { iniciarMenuPublico } from './menu-publico-admin.js';
import { cargarAsistenciaHoy, iniciarAsistenciaHoy } from "./asistencia-hoy.js";
import { iniciarNotificaciones } from './notificaciones.js';
import { inicializarProductos } from "./admin/productos.js";
import { inicializarMesas } from "./admin/mesas.js";

import { db } from "./firebase.js";

import {
  MODOS_TRABAJO,
  obtenerRuta,
  protegerPagina,
  cerrarSesion,
  cambiarModoTrabajo
} from "./auth.js";

import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

const ZONA_HORARIA = "America/Mexico_City";

const FORMATO_MONEDA = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const FORMATO_NUMERO = new Intl.NumberFormat("es-MX");

const SECCIONES = {
  resumen: "Resumen general",
  finanzas: "Finanzas",
  pedidos: "Pedidos",
  mesas: "Mesas",
  empleados: "Empleados",
  productividad: "Productividad",
  asistencias: "Asistencias",
  productos: "Productos y precios",
  'menu-publico': 'MenÃº pÃºblico y multimedia',
  inventario: "Inventario",
  caja: "Caja y movimientos",
  reportes: "Reportes",
  historial: "Historial y auditorÃ­a",
  configuracion: "ConfiguraciÃ³n"
};

const COLECCIONES = {
  ventas: "ventas",
  gastos: "gastos",
  pedidos: "pedidos",
  empleados: "empleados",
  mesas: "mesas"
};

const ESTADOS_PEDIDO = {
  pendiente: "pendiente",
  preparacion: "en_preparacion",
  listo: "listo",
  completado: "completado",
  cancelado: "cancelado"
};

const elementos = {
  pantallaCarga: document.getElementById("pantallaCarga"),
  aplicacion: document.getElementById("adminAplicacion"),
  sidebar: document.getElementById("adminSidebar"),
  overlay: document.getElementById("sidebarOverlay"),
  abrirSidebar: document.getElementById("abrirSidebar"),
  cerrarSidebar: document.getElementById("cerrarSidebar"),
  tituloHeader: document.getElementById("tituloHeader"),
  fechaActual: document.getElementById("fechaActual"),
  anioSistema: document.getElementById("anioSistema"),
  nombreBienvenida: document.getElementById("nombreBienvenida"),
  sidebarNombre: document.getElementById("sidebarNombre"),
  sidebarAvatar: document.getElementById("sidebarAvatar"),
  headerAvatar: document.getElementById("headerAvatar"),
  botonCerrarSesion: document.getElementById("botonCerrarSesion"),
  botonActualizarResumen: document.getElementById("botonActualizarResumen"),
  alertaPrincipal: document.getElementById("alertaPrincipal"),
  periodoDescripcion: document.getElementById("periodoDescripcion"),
  filtroFechas: document.getElementById("filtroFechas"),
  fechaInicio: document.getElementById("fechaInicio"),
  fechaFin: document.getElementById("fechaFin"),
  aplicarFechas: document.getElementById("aplicarFechas"),
  metricaIngresos: document.getElementById("metricaIngresos"),
  metricaGastos: document.getElementById("metricaGastos"),
  metricaResultado: document.getElementById("metricaResultado"),
  metricaPedidos: document.getElementById("metricaPedidos"),
  detalleIngresos: document.getElementById("detalleIngresos"),
  detalleGastos: document.getElementById("detalleGastos"),
  detallePedidos: document.getElementById("detallePedidos"),
  ticketPromedio: document.getElementById("ticketPromedio"),
  mesasOcupadas: document.getElementById("mesasOcupadas"),
  pedidosPendientes: document.getElementById("pedidosPendientes"),
  entregasCurso: document.getElementById("entregasCurso"),
  operacionPendientes: document.getElementById("operacionPendientes"),
  operacionPreparacion: document.getElementById("operacionPreparacion"),
  operacionListos: document.getElementById("operacionListos"),
  operacionCancelados: document.getElementById("operacionCancelados"),
  tablaPedidosRecientes: document.getElementById("tablaPedidosRecientes"),
  resumenProductividad: document.getElementById("resumenProductividad"),
  totalEmpleados: document.getElementById("totalEmpleados"),
  empleadosActivos: document.getElementById("empleadosActivos"),
  empleadosInactivos: document.getElementById("empleadosInactivos"),
  tablaEmpleados: document.getElementById("tablaEmpleados"),
  botonNotificaciones: document.getElementById("botonNotificaciones"),
  modalNotificaciones: document.getElementById("modalNotificaciones"),
  cerrarNotificaciones: document.getElementById("cerrarNotificaciones")
};

let administrador = null;
let periodoActual = "hoy";
let rangoActual = null;
let consultaActual = 0;
let cargandoResumen = false;

function establecerTexto(elemento, texto) {
  if (elemento) {
    elemento.textContent = String(texto);
  }
}

function mostrarElemento(elemento, mostrar) {
  if (elemento) {
    elemento.hidden = !mostrar;
  }
}

function mostrarAlerta(mensaje) {
  if (!elementos.alertaPrincipal) {
    return;
  }

  elementos.alertaPrincipal.textContent = mensaje;
  elementos.alertaPrincipal.hidden = !mensaje;
}

function obtenerIniciales(nombre) {
  const palabras = String(nombre || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (!palabras.length) {
    return "AD";
  }

  return palabras
    .slice(0, 2)
    .map(palabra => palabra.charAt(0))
    .join("")
    .toLocaleUpperCase("es-MX");
}

function obtenerPrimerNombre(nombre) {
  return String(nombre || "ADMINISTRADOR")
    .trim()
    .split(/\s+/)[0];
}

function cargarIdentidad() {
  if (!administrador) {
    return;
  }

  const iniciales = obtenerIniciales(administrador.nombre);

  establecerTexto(
    elementos.nombreBienvenida,
    obtenerPrimerNombre(administrador.nombre)
  );

  establecerTexto(elementos.sidebarNombre, administrador.nombre);
  establecerTexto(elementos.sidebarAvatar, iniciales);
  establecerTexto(elementos.headerAvatar, iniciales);

  if (elementos.headerAvatar) {
    elementos.headerAvatar.title = administrador.nombre;
  }
}

function actualizarFechaEncabezado() {
  const fecha = new Date();

  const formato = new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA_HORARIA,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  establecerTexto(elementos.fechaActual, formato.format(fecha));
  establecerTexto(elementos.anioSistema, fecha.getFullYear());
}

function abrirMenu() {
  elementos.sidebar?.classList.add("abierto");
  mostrarElemento(elementos.overlay, true);
  elementos.abrirSidebar?.setAttribute("aria-expanded", "true");
  document.body.style.overflow = "hidden";
}

function cerrarMenu() {
  elementos.sidebar?.classList.remove("abierto");
  mostrarElemento(elementos.overlay, false);
  elementos.abrirSidebar?.setAttribute("aria-expanded", "false");
  document.body.style.overflow = "";
}

function navegarASeccion(seccion, actualizarHistorial = true) {
  if (!Object.hasOwn(SECCIONES, seccion)) {
    seccion = "resumen";
  }

  document.querySelectorAll(".admin-seccion").forEach(elemento => {
    const activa = elemento.id === `seccion-${seccion}`;

    elemento.hidden = !activa;
    elemento.classList.toggle("activa", activa);
  });

  document.querySelectorAll(".sidebar-enlace").forEach(enlace => {
    const activo = enlace.dataset.seccion === seccion;

    enlace.classList.toggle("activo", activo);

    if (activo) {
      enlace.setAttribute("aria-current", "page");
    } else {
      enlace.removeAttribute("aria-current");
    }
  });

  establecerTexto(elementos.tituloHeader, SECCIONES[seccion]);

  document.title = `${SECCIONES[seccion]} | Tacos Sistema`;

  if (actualizarHistorial) {
    history.replaceState(null, "", `#${seccion}`);
  }

  cerrarMenu();
  window.scrollTo({ top: 0, behavior: "instant" });

  if (seccion === "asistencias") {
    cargarAsistenciaHoy();
  }

  if (seccion === "empleados") {
    cargarEmpleados();
  }

  if (seccion === "productos") {
    inicializarProductos();
  }

  if (seccion === "mesas") {
    inicializarMesas();
  }
}

function configurarNavegacion() {
  document.querySelectorAll("[data-seccion]").forEach(enlace => {
    enlace.addEventListener("click", evento => {
      evento.preventDefault();
      navegarASeccion(enlace.dataset.seccion);
    });
  });

  document.querySelectorAll("[data-ir]").forEach(boton => {
    boton.addEventListener("click", () => {
      navegarASeccion(boton.dataset.ir);
    });
  });

  window.addEventListener("hashchange", () => {
    navegarASeccion(
      window.location.hash.replace("#", ""),
      false
    );
  });

  elementos.abrirSidebar?.addEventListener("click", abrirMenu);
  elementos.cerrarSidebar?.addEventListener("click", cerrarMenu);
  elementos.overlay?.addEventListener("click", cerrarMenu);

  window.addEventListener("keydown", evento => {
    if (evento.key === "Escape") {
      cerrarMenu();
      cerrarNotificaciones();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 1024) {
      cerrarMenu();
    }
  });
}

function obtenerPartesFecha(fecha = new Date()) {
  const formato = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });

  const partes = formato.formatToParts(fecha);
  const valores = {};

  partes.forEach(parte => {
    if (parte.type !== "literal") {
      valores[parte.type] = Number(parte.value);
    }
  });

  return {
    anio: valores.year,
    mes: valores.month,
    dia: valores.day
  };
}

function crearFechaCalendario(anio, mes, dia) {
  return new Date(Date.UTC(anio, mes - 1, dia, 12));
}

function desplazarDias(partes, cantidad) {
  const fecha = crearFechaCalendario(
    partes.anio,
    partes.mes,
    partes.dia
  );

  fecha.setUTCDate(fecha.getUTCDate() + cantidad);

  return {
    anio: fecha.getUTCFullYear(),
    mes: fecha.getUTCMonth() + 1,
    dia: fecha.getUTCDate()
  };
}

function claveFecha(partes) {
  return [
    partes.anio,
    String(partes.mes).padStart(2, "0"),
    String(partes.dia).padStart(2, "0")
  ].join("-");
}

function inicioDiaMexico(partes) {
  const referencia = new Date(
    `${claveFecha(partes)}T12:00:00Z`
  );

  const formato = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_HORARIA,
    timeZoneName: "shortOffset"
  });

  const zona = formato
    .formatToParts(referencia)
    .find(parte => parte.type === "timeZoneName")?.value || "GMT-6";

  const coincidencia = zona.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);

  let desplazamiento = -360;

  if (coincidencia) {
    const signo = coincidencia[1] === "+" ? 1 : -1;
    const horas = Number(coincidencia[2]);
    const minutos = Number(coincidencia[3] || 0);

    desplazamiento = signo * (horas * 60 + minutos);
  }

  return new Date(
    Date.UTC(
      partes.anio,
      partes.mes - 1,
      partes.dia,
      0,
      -desplazamiento
    )
  );
}

function obtenerRangoPeriodo(periodo) {
  const hoy = obtenerPartesFecha();

  let inicio = hoy;
  let finExclusivo = desplazarDias(hoy, 1);

  if (periodo === "semana") {
    const fecha = crearFechaCalendario(
      hoy.anio,
      hoy.mes,
      hoy.dia
    );

    const diaSemana = fecha.getUTCDay();
    const diasDesdeLunes = (diaSemana + 6) % 7;

    inicio = desplazarDias(hoy, -diasDesdeLunes);
    finExclusivo = desplazarDias(inicio, 7);
  }

  if (periodo === "mes") {
    inicio = {
      anio: hoy.anio,
      mes: hoy.mes,
      dia: 1
    };

    finExclusivo = {
      anio: hoy.mes === 12 ? hoy.anio + 1 : hoy.anio,
      mes: hoy.mes === 12 ? 1 : hoy.mes + 1,
      dia: 1
    };
  }

  if (periodo === "anio") {
    inicio = {
      anio: hoy.anio,
      mes: 1,
      dia: 1
    };

    finExclusivo = {
      anio: hoy.anio + 1,
      mes: 1,
      dia: 1
    };
  }

  if (periodo === "personalizado") {
    const fechaInicio = elementos.fechaInicio?.value;
    const fechaFin = elementos.fechaFin?.value;

    if (!fechaInicio || !fechaFin) {
      throw new Error("Selecciona la fecha inicial y final.");
    }

    if (fechaInicio > fechaFin) {
      throw new Error(
        "La fecha inicial no puede ser posterior a la fecha final."
      );
    }

    const [anioInicio, mesInicio, diaInicio] = fechaInicio
      .split("-")
      .map(Number);

    const [anioFin, mesFin, diaFin] = fechaFin
      .split("-")
      .map(Number);

    inicio = {
      anio: anioInicio,
      mes: mesInicio,
      dia: diaInicio
    };

    finExclusivo = desplazarDias({
      anio: anioFin,
      mes: mesFin,
      dia: diaFin
    }, 1);
  }

  return {
    inicio: inicioDiaMexico(inicio),
    fin: inicioDiaMexico(finExclusivo),
    inicioTexto: claveFecha(inicio),
    finTexto: claveFecha(desplazarDias(finExclusivo, -1))
  };
}

function actualizarDescripcionPeriodo() {
  const textos = {
    hoy: "InformaciÃ³n de hoy",
    semana: "InformaciÃ³n de esta semana",
    mes: "InformaciÃ³n de este mes",
    anio: "InformaciÃ³n de este aÃ±o",
    personalizado: "Selecciona un rango de fechas"
  };

  let descripcion = textos[periodoActual];

  if (periodoActual === "personalizado" && rangoActual) {
    descripcion = `${rangoActual.inicioTexto} al ${rangoActual.finTexto}`;
  }

  establecerTexto(elementos.periodoDescripcion, descripcion);
}

function seleccionarPeriodo(periodo) {
  periodoActual = periodo;
  rangoActual = null;

  document.querySelectorAll(".filtro-periodo").forEach(boton => {
    const activo = boton.dataset.periodo === periodo;

    boton.classList.toggle("activo", activo);
    boton.setAttribute("aria-pressed", String(activo));
  });

  mostrarElemento(
    elementos.filtroFechas,
    periodo === "personalizado"
  );

  actualizarDescripcionPeriodo();

  if (periodo !== "personalizado") {
    cargarResumen();
  }
}

function configurarFiltros() {
  document.querySelectorAll(".filtro-periodo").forEach(boton => {
    boton.addEventListener("click", () => {
      seleccionarPeriodo(boton.dataset.periodo);
    });
  });

  elementos.aplicarFechas?.addEventListener("click", () => {
    cargarResumen();
  });

  elementos.botonActualizarResumen?.addEventListener("click", () => {
    cargarResumen();
  });
}

function limpiarMetricas() {
  const campos = [
    elementos.metricaIngresos,
    elementos.metricaGastos,
    elementos.metricaResultado,
    elementos.metricaPedidos,
    elementos.ticketPromedio,
    elementos.mesasOcupadas,
    elementos.pedidosPendientes,
    elementos.entregasCurso,
    elementos.operacionPendientes,
    elementos.operacionPreparacion,
    elementos.operacionListos,
    elementos.operacionCancelados
  ];

  campos.forEach(campo => establecerTexto(campo, "â€”"));

  establecerTexto(
    elementos.detalleIngresos,
    "Sin informaciÃ³n disponible"
  );

  establecerTexto(
    elementos.detalleGastos,
    "Sin informaciÃ³n disponible"
  );

  establecerTexto(
    elementos.detallePedidos,
    "Sin informaciÃ³n disponible"
  );
}

async function consultarMovimientos(nombreColeccion, campoFecha, rango) {
  const referencia = collection(db, nombreColeccion);

  const consulta = query(
    referencia,
    where(
      campoFecha,
      ">=",
      Timestamp.fromDate(rango.inicio)
    ),
    where(
      campoFecha,
      "<",
      Timestamp.fromDate(rango.fin)
    )
  );

  const resultado = await getDocs(consulta);

  return resultado.docs.map(documento => ({
    id: documento.id,
    ...documento.data()
  }));
}

function obtenerImporte(registro, campo = "total") {
  const valor = Number(registro?.[campo]);

  if (!Number.isFinite(valor) || valor < 0) {
    return null;
  }

  return valor;
}

function calcularSuma(registros, campo) {
  let suma = 0;
  let validos = 0;

  registros.forEach(registro => {
    const importe = obtenerImporte(registro, campo);

    if (importe !== null) {
      suma += importe;
      validos++;
    }
  });

  return {
    suma,
    validos,
    total: registros.length
  };
}

function mostrarMetricaMoneda(elemento, valor) {
  establecerTexto(elemento, FORMATO_MONEDA.format(valor));
}

function mostrarMetricaNumero(elemento, valor) {
  establecerTexto(elemento, FORMATO_NUMERO.format(valor));
}

function actualizarFinanzas(ventas, gastos) {
  const ventasCobradas = ventas.filter(
    venta => venta.estado === "cobrada"
  );

  const gastosRegistrados = gastos.filter(
    gasto => gasto.estado === "registrado"
  );

  const ingresos = calcularSuma(ventasCobradas, "total");
  const egresos = calcularSuma(gastosRegistrados, "monto");

  const ingresosCompletos =
    ingresos.validos === ventasCobradas.length;

  const egresosCompletos =
    egresos.validos === gastosRegistrados.length;

  if (ingresosCompletos) {
    mostrarMetricaMoneda(
      elementos.metricaIngresos,
      ingresos.suma
    );
  }

  if (egresosCompletos) {
    mostrarMetricaMoneda(
      elementos.metricaGastos,
      egresos.suma
    );
  }

  if (ingresosCompletos && egresosCompletos) {
    mostrarMetricaMoneda(
      elementos.metricaResultado,
      ingresos.suma - egresos.suma
    );
  }

  establecerTexto(
    elementos.detalleIngresos,
    `${ventasCobradas.length} cobros registrados`
  );

  establecerTexto(
    elementos.detalleGastos,
    `${gastosRegistrados.length} gastos registrados`
  );

  if (
    ingresosCompletos &&
    ventasCobradas.length > 0
  ) {
    mostrarMetricaMoneda(
      elementos.ticketPromedio,
      ingresos.suma / ventasCobradas.length
    );
  } else if (
    ingresosCompletos &&
    ventasCobradas.length === 0
  ) {
    mostrarMetricaMoneda(elementos.ticketPromedio, 0);
  }

  return {
    ingresos: ingresos.suma,
    gastos: egresos.suma,
    completo: ingresosCompletos && egresosCompletos
  };
}

function actualizarPedidos(pedidos) {
  const completados = pedidos.filter(
    pedido => pedido.estado === ESTADOS_PEDIDO.completado
  );

  const pendientes = pedidos.filter(
    pedido => pedido.estado === ESTADOS_PEDIDO.pendiente
  );

  const preparacion = pedidos.filter(
    pedido => pedido.estado === ESTADOS_PEDIDO.preparacion
  );

  const listos = pedidos.filter(
    pedido => pedido.estado === ESTADOS_PEDIDO.listo
  );

  const cancelados = pedidos.filter(
    pedido => pedido.estado === ESTADOS_PEDIDO.cancelado
  );

  mostrarMetricaNumero(
    elementos.metricaPedidos,
    completados.length
  );

  mostrarMetricaNumero(
    elementos.operacionPendientes,
    pendientes.length
  );

  mostrarMetricaNumero(
    elementos.operacionPreparacion,
    preparacion.length
  );

  mostrarMetricaNumero(
    elementos.operacionListos,
    listos.length
  );

  mostrarMetricaNumero(
    elementos.operacionCancelados,
    cancelados.length
  );

  establecerTexto(
    elementos.detallePedidos,
    `${pedidos.length} pedidos registrados en el periodo`
  );

  mostrarMetricaNumero(
    elementos.pedidosPendientes,
    pendientes.length
  );

  mostrarPedidosRecientes(pedidos);
}

function crearCelda(texto) {
  const celda = document.createElement("td");
  celda.textContent = String(texto ?? "â€”");
  return celda;
}

function mostrarPedidosRecientes(pedidos) {
  if (!elementos.tablaPedidosRecientes) {
    return;
  }

  elementos.tablaPedidosRecientes.replaceChildren();

  const recientes = [...pedidos]
    .sort((a, b) => {
      const fechaA = a.creadoEn?.toMillis?.() || 0;
      const fechaB = b.creadoEn?.toMillis?.() || 0;

      return fechaB - fechaA;
    })
    .slice(0, 5);

  if (!recientes.length) {
    const fila = document.createElement("tr");
    const celda = crearCelda("TodavÃ­a no hay pedidos para mostrar.");

    celda.colSpan = 4;
    celda.className = "tabla-vacia";

    fila.appendChild(celda);
    elementos.tablaPedidosRecientes.appendChild(fila);
    return;
  }

  recientes.forEach(pedido => {
    const fila = document.createElement("tr");

    const responsable =
      pedido.tomadoPor?.nombre ||
      pedido.creadoPor?.nombre ||
      "â€”";

    const total = obtenerImporte(pedido, "total");

    fila.appendChild(crearCelda(pedido.folio || pedido.id));
    fila.appendChild(crearCelda(responsable));
    fila.appendChild(
      crearCelda(
        total === null ? "â€”" : FORMATO_MONEDA.format(total)
      )
    );
    fila.appendChild(crearCelda(pedido.estado || "â€”"));

    elementos.tablaPedidosRecientes.appendChild(fila);
  });
}

async function cargarResumen() {
  if (cargandoResumen) {
    return;
  }

  let rango;

  try {
    rango = obtenerRangoPeriodo(periodoActual);
  } catch (error) {
    mostrarAlerta(error.message);
    return;
  }

  rangoActual = rango;
  actualizarDescripcionPeriodo();
  mostrarAlerta("");
  limpiarMetricas();

  const identificador = ++consultaActual;
  cargandoResumen = true;

  if (elementos.botonActualizarResumen) {
    elementos.botonActualizarResumen.disabled = true;
  }

  const resultados = await Promise.allSettled([
    consultarMovimientos(
      COLECCIONES.ventas,
      "cobradoEn",
      rango
    ),
    consultarMovimientos(
      COLECCIONES.gastos,
      "fecha",
      rango
    ),
    consultarMovimientos(
      COLECCIONES.pedidos,
      "creadoEn",
      rango
    )
  ]);

  if (identificador !== consultaActual) {
    cargandoResumen = false;
    return;
  }

  const [ventas, gastos, pedidos] = resultados;

  const errores = [];

  if (
    ventas.status === "fulfilled" &&
    gastos.status === "fulfilled"
  ) {
    const finanzas = actualizarFinanzas(
      ventas.value,
      gastos.value
    );

    if (!finanzas.completo) {
      errores.push(
        "Algunos movimientos financieros tienen importes incompletos."
      );
    }
  } else {
    errores.push(
      "No fue posible consultar todos los movimientos financieros."
    );
  }

  if (pedidos.status === "fulfilled") {
    actualizarPedidos(pedidos.value);
  } else {
    errores.push(
      "No fue posible consultar los pedidos del periodo."
    );
  }

  if (errores.length) {
    mostrarAlerta(errores.join(" "));
  }

  cargandoResumen = false;

  if (elementos.botonActualizarResumen) {
    elementos.botonActualizarResumen.disabled = false;
  }
}

async function cargarEmpleados() {
  if (!elementos.tablaEmpleados) {
    return;
  }

  try {
    const resultado = await getDocs(
      collection(db, COLECCIONES.empleados)
    );

    const empleados = resultado.docs.map(documento => ({
      uid: documento.id,
      ...documento.data()
    }));

    mostrarMetricaNumero(
      elementos.totalEmpleados,
      empleados.length
    );

    mostrarMetricaNumero(
      elementos.empleadosActivos,
      empleados.filter(empleado => empleado.activo === true).length
    );

    mostrarMetricaNumero(
      elementos.empleadosInactivos,
      empleados.filter(empleado => empleado.activo !== true).length
    );

    elementos.tablaEmpleados.replaceChildren();

    if (!empleados.length) {
      const fila = document.createElement("tr");
      const celda = crearCelda("No hay empleados registrados.");

      celda.colSpan = 5;
      celda.className = "tabla-vacia";

      fila.appendChild(celda);
      elementos.tablaEmpleados.appendChild(fila);
      return;
    }

    empleados
      .sort((a, b) =>
        String(a.nombre || "").localeCompare(
          String(b.nombre || ""),
          "es"
        )
      )
      .forEach(empleado => {
        const fila = document.createElement("tr");

        fila.appendChild(crearCelda(empleado.nombre || "â€”"));
        fila.appendChild(crearCelda(empleado.correo || "â€”"));
        fila.appendChild(crearCelda(empleado.rol || "â€”"));
        fila.appendChild(
          crearCelda(empleado.activo ? "Activo" : "Inactivo")
        );
        fila.appendChild(crearCelda("PrÃ³ximamente"));

        elementos.tablaEmpleados.appendChild(fila);
      });
  } catch (error) {
    establecerTexto(elementos.totalEmpleados, "â€”");
    establecerTexto(elementos.empleadosActivos, "â€”");
    establecerTexto(elementos.empleadosInactivos, "â€”");

    elementos.tablaEmpleados.replaceChildren();

    const fila = document.createElement("tr");
    const celda = crearCelda(
      "No fue posible cargar la informaciÃ³n de empleados."
    );

    celda.colSpan = 5;
    celda.className = "tabla-vacia";

    fila.appendChild(celda);
    elementos.tablaEmpleados.appendChild(fila);
  }
}

function configurarModosTrabajo() {
  document.querySelectorAll("[data-modo]").forEach(boton => {
    boton.addEventListener("click", () => {
      const modo = boton.dataset.modo;

      const modosPermitidos = [
        MODOS_TRABAJO.MESERO,
        MODOS_TRABAJO.COCINA,
        MODOS_TRABAJO.RECEPCION,
        MODOS_TRABAJO.REPARTIDOR
      ];

      if (!modosPermitidos.includes(modo)) {
        return;
      }

      const continuar = window.confirm(
        `Â¿Deseas cambiar temporalmente al modo ${modo.toUpperCase()}?`
      );

      if (!continuar) {
        return;
      }

      try {
        cambiarModoTrabajo(modo);
      } catch (error) {
        mostrarAlerta(error.message);
      }
    });
  });
}

function abrirNotificaciones() {
  mostrarElemento(elementos.modalNotificaciones, true);
}

function cerrarNotificaciones() {
  mostrarElemento(elementos.modalNotificaciones, false);
}

function configurarNotificaciones() {
  elementos.botonNotificaciones?.addEventListener(
    "click",
    abrirNotificaciones
  );

  elementos.cerrarNotificaciones?.addEventListener(
    "click",
    cerrarNotificaciones
  );

  document.querySelectorAll("[data-cerrar-modal]").forEach(fondo => {
    fondo.addEventListener("click", cerrarNotificaciones);
  });
}

function configurarCerrarSesion() {
  elementos.botonCerrarSesion?.addEventListener(
    "click",
    async () => {
      const confirmar = window.confirm(
        "Â¿Deseas cerrar tu sesiÃ³n administrativa?"
      );

      if (!confirmar) {
        return;
      }

      elementos.botonCerrarSesion.disabled = true;

      try {
        await cerrarSesion();
      } catch (error) {
        elementos.botonCerrarSesion.disabled = false;
        mostrarAlerta(
          "No fue posible cerrar la sesiÃ³n. Intenta nuevamente."
        );
      }
    }
  );
}

function configurarEventos() {
  configurarNavegacion();
  configurarFiltros();
  configurarModosTrabajo();
  configurarNotificaciones();
  configurarCerrarSesion();
}

async function iniciarAdministracion() {
  try {
    administrador = await protegerPagina([
      MODOS_TRABAJO.ADMINISTRACION
    ]);

    if (!administrador) {
      return;
    }

    if (administrador.rol !== "admin") {
      window.location.replace(obtenerRuta("index.html"));
      return;
    }

    cargarIdentidad();
    iniciarMenuPublico().catch(error => console.warn("Menú público:", error));
    actualizarFechaEncabezado();
    configurarEventos(); iniciarNotificaciones();

    const seccionInicial = window.location.hash
      .replace("#", "")
      .trim();

    navegarASeccion(seccionInicial || "resumen", false);

    mostrarElemento(elementos.aplicacion, true);
    mostrarElemento(elementos.pantallaCarga, false);

    await cargarResumen();
  } catch (error) {
    mostrarElemento(elementos.pantallaCarga, false);
    window.location.replace(obtenerRuta("index.html"));
  }
}

iniciarAdministracion();

 iniciarAsistenciaHoy();
