import { db, auth } from "../firebase.js";
import { collection, doc, getDocs, onSnapshot, runTransaction, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

let iniciado = false;
let productos = [];
let mesas = [];
let carrito = new Map();
let guardando = false;
let busqueda = "";
let categoriaActiva = "Todas";
let pedidosActivos = new Map();
let comandasMesero = [];
let vistaOperativa = "listos";
let filtroMesa = "";
let cobrando = false;
const $ = id => document.getElementById(id);
const dinero = n => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
const escapar = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

function estilos() {
  if ($("estilosPedidosTacos")) return;
  const e = document.createElement("style");
  e.id = "estilosPedidosTacos";
  e.textContent = `
    .tp-panel{display:grid;gap:18px}.tp-barra{display:flex;gap:12px;flex-wrap:wrap;align-items:end}.tp-barra label{display:grid;gap:6px;font-weight:700;font-size:13px;flex:1;min-width:180px}.tp-barra select,.tp-panel textarea{width:100%;padding:12px;border:1px solid #cdded3;border-radius:11px;background:#fff;color:#183326}.tp-cuerpo{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start}.tp-catalogo{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.tp-producto{border:1px solid #d9e6dc;border-radius:14px;background:#fff;overflow:hidden;display:grid;align-content:start}.tp-producto img{width:100%;height:120px;object-fit:cover}.tp-sin-foto{height:120px;background:#edf5ef;display:grid;place-items:center;font-size:30px}.tp-info{padding:12px;display:grid;gap:7px}.tp-info strong{font-size:13px;overflow-wrap:anywhere}.tp-info small{color:#718174}.tp-info button,.tp-guardar{border:0;border-radius:9px;background:#087d3a;color:#fff;padding:11px;cursor:pointer;font-weight:700}.tp-carrito{border:1px solid #dce6dd;background:#fff;border-radius:14px;padding:16px;display:grid;gap:12px}.tp-linea{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;border-bottom:1px solid #e9eee9;padding-bottom:10px}.tp-cantidad{display:flex;align-items:center;gap:7px}.tp-cantidad button{border:1px solid #c9dbce;background:#f5faf6;border-radius:7px;width:30px;height:30px;cursor:pointer}.tp-total{display:flex;justify-content:space-between;font-size:19px;font-weight:800}.tp-aviso{font-size:13px;color:#63766b}.tp-aviso.error{color:#b42318}.tp-guardar:disabled{opacity:.5;cursor:wait}@media(max-width:1000px){.tp-cuerpo{grid-template-columns:minmax(0,1fr) 260px}.tp-catalogo{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:700px){.tp-cuerpo{grid-template-columns:1fr}.tp-catalogo{grid-template-columns:repeat(2,minmax(0,1fr))}.tp-carrito{position:static}}`;
  e.textContent += `
    .tp-estacion{width:100%;padding:11px;border:1px solid #cdded3;border-radius:9px;background:#fff}.tp-cuenta-abierta{display:grid;gap:9px;background:#f0f8f2;border:1px solid #cce3d2;border-radius:12px;padding:13px;font-size:13px}.tp-cuenta-abierta:empty{display:none}.tp-cuenta-abierta small{color:#52695a}.tp-cuenta-abierta .tp-linea{font-size:12px}
    .tp-busqueda-cabecera{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.tp-busqueda-cabecera h2{margin:0}.tp-buscar{width:100%;border:2px solid #b9d8c3;border-radius:12px;padding:14px 15px;font:inherit;font-size:16px;background:#f8fcf9;color:#143b24;outline:none;margin-bottom:12px}.tp-buscar:focus{border-color:#079444}.tp-categorias{display:flex;gap:8px;overflow-x:auto;padding:2px 0 13px;scrollbar-width:thin}.tp-categoria{flex:none;border:1px solid #b9d7c3;border-radius:999px;background:#fff;color:#16462b;padding:10px 15px;font-weight:750;cursor:pointer;white-space:nowrap}.tp-categoria.activa{background:#087d3a;color:#fff;border-color:#087d3a}.tp-producto-rapido{width:100%;text-align:left;color:inherit;cursor:pointer;padding:0;font:inherit;transition:transform .1s,border-color .1s}.tp-producto-rapido:active{transform:scale(.97);border-color:#087d3a}.tp-producto-foto img,.tp-producto-foto .tp-sin-foto{height:86px}.tp-producto-rapido .tp-info{gap:8px;padding:10px}.tp-producto-pie{display:flex;align-items:center;justify-content:space-between;gap:5px}.tp-mas{display:grid;place-items:center;background:#087d3a;color:white;border-radius:9px;font-size:23px;font-weight:700;width:36px;height:36px}.tp-en-carrito{color:#087d3a!important;font-weight:750}.tp-carrito{position:sticky;top:14px}.tp-catalogo{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:1150px){.tp-catalogo{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:850px){.tp-catalogo{grid-template-columns:repeat(2,minmax(0,1fr))}.tp-cuerpo{grid-template-columns:minmax(0,1fr) 250px;gap:12px}}@media(max-width:650px){.tp-cuerpo{grid-template-columns:1fr}.tp-carrito{position:static}.tp-producto-foto img,.tp-producto-foto .tp-sin-foto{height:90px}.tp-producto-rapido .tp-info strong{font-size:12px}}`;
  document.head.appendChild(e);
}

function aviso(mensaje, error = false) {
  const e = $("tpAviso");
  if (e) { e.textContent = mensaje; e.classList.toggle("error", error); }
}

function pintarMesas() {
  const select = $("tpMesa");
  if (!select) return;
  const anterior = select.value;
  const disponibles = mesas.filter(m => m.activa !== false && (m.estado === "disponible" || (m.estado === "ocupada" && m.pedidoActivoId)));
  select.innerHTML = `<option value="">Selecciona una mesa</option>` + disponibles.map(m => `<option value="${escapar(m.id)}">${escapar(m.nombre)}${m.estado === "ocupada" ? " · Cuenta abierta" : " · Libre"}</option>`).join("");
  if (disponibles.some(m => m.id === anterior)) select.value = anterior;
  mostrarCuenta();
}

function mostrarCuenta() {
  const mesa = mesas.find(m => m.id === $("tpMesa")?.value);
  const caja = $("tpCuentaAbierta");
  if (!caja) return;
  if (!mesa || mesa.estado !== "ocupada") {
    caja.innerHTML = mesa ? `<strong>Mesa libre</strong><span>Se abrirá una cuenta nueva al guardar.</span>` : "";
    $("tpGuardar").textContent = "Abrir cuenta y guardar";
    return;
  }
  const pedido = pedidosActivos.get(mesa.pedidoActivoId);
  if (!pedido) {
    caja.innerHTML = `<strong>Cuenta abierta</strong><span>Consultando el pedido activo de ${escapar(mesa.nombre)}...</span>`;
    $("tpGuardar").textContent = "Agregar a la cuenta";
    return;
  }
  const lineas = (pedido.items || []).map(p => `<div class="tp-linea"><span>${Number(p.cantidad)||0} × ${escapar(p.nombre)}</span><b>${dinero(Number(p.subtotal)||0)}</b></div>`).join("");
  caja.innerHTML = `<strong>Cuenta abierta · ${escapar(pedido.folio || mesa.pedidoActivoId.slice(0,8).toUpperCase())}</strong><div>${lineas}</div><div class="tp-total"><span>Acumulado</span><span>${dinero(Number(pedido.total)||0)}</span></div><small>Los artículos del carrito se agregarán a esta misma cuenta.</small>`;
  $("tpGuardar").textContent = "Agregar a la cuenta";
}

function pintarCategorias() {
  const contenedor = $("tpCategorias");
  if (!contenedor) return;
  const categorias = ["Todas", ...new Set(productos.filter(p => p.disponible !== false).map(p => String(p.categoria || "Otros")))].sort((a, b) => a === "Todas" ? -1 : b === "Todas" ? 1 : a.localeCompare(b, "es"));
  contenedor.replaceChildren();
  for (const categoria of categorias) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "tp-categoria" + (categoria === categoriaActiva ? " activa" : "");
    boton.textContent = categoria;
    boton.addEventListener("click", () => {
      categoriaActiva = categoria;
      pintarCategorias();
      pintarProductos();
    });
    contenedor.appendChild(boton);
  }
}

function pintarProductos() {
  const e = $("tpCatalogo");
  if (!e) return;
  const termino = busqueda.toLocaleLowerCase("es-MX").trim();
  const disponibles = productos.filter(p => p.disponible !== false && Number.isFinite(Number(p.precio)) && Number(p.precio) >= 0 && (categoriaActiva === "Todas" || String(p.categoria || "Otros") === categoriaActiva) && (!termino || `${p.nombre || ""} ${p.categoria || ""} ${p.descripcion || ""}`.toLocaleLowerCase("es-MX").includes(termino)));
  e.innerHTML = disponibles.length ? disponibles.map(p => `<button type="button" class="tp-producto tp-producto-rapido" data-agregar="${escapar(p.id)}" aria-label="Agregar ${escapar(p.nombre)}"><div class="tp-producto-foto">${p.imagenUrl ? `<img src="${escapar(p.imagenUrl)}" alt="" loading="lazy">` : `<div class="tp-sin-foto">🌮</div>`}</div><div class="tp-info"><strong>${escapar(p.nombre)}</strong><span class="tp-producto-pie"><b>${dinero(Number(p.precio))}</b><span class="tp-mas">+</span></span>${carrito.has(p.id) ? `<small class="tp-en-carrito">${carrito.get(p.id).cantidad} en pedido</small>` : ""}</div></button>`).join("") : `<p class="tp-aviso">No hay productos que coincidan con la búsqueda.</p>`;
  const contador = $("tpResultados");
  if (contador) contador.textContent = `${disponibles.length} productos`;
}

function pintarCarrito() {
  const e = $("tpCarritoLineas");
  if (!e) return;
  let total = 0;
  e.innerHTML = [...carrito.values()].map(p => {
    total += p.precio * p.cantidad;
    return `<div class="tp-linea"><div><strong>${escapar(p.nombre)}</strong><div class="tp-aviso">${dinero(p.precio * p.cantidad)}</div></div><div class="tp-cantidad"><button type="button" data-cantidad="${escapar(p.id)}" data-cambio="-1">−</button><b>${p.cantidad}</b><button type="button" data-cantidad="${escapar(p.id)}" data-cambio="1">+</button></div></div>`;
  }).join("") || `<p class="tp-aviso">Agrega productos para comenzar.</p>`;
  $("tpTotal").textContent = dinero(total);
  $("tpGuardar").disabled = guardando || carrito.size === 0;
  const contador = $("tpConteo");
  if (contador) contador.textContent = `${[...carrito.values()].reduce((n, p) => n + p.cantidad, 0)} artículos`;
  pintarProductos();
}

async function guardarPedido() {
  if (guardando || !carrito.size) return;
  const mesaId = $("tpMesa").value;
  const mesa = mesas.find(m => m.id === mesaId);
  if (!mesa) return aviso("Selecciona una mesa.", true);
  if (!auth.currentUser) return aviso("Inicia sesión nuevamente.", true);
  const observaciones = $("tpObservaciones").value.trim();
  const estacion = $("tpEstacion").value;
  if (observaciones.length > 500) return aviso("Las observaciones no deben superar 500 caracteres.", true);
  const nuevos = [...carrito.values()].map(p => ({ productoId: p.id, nombre: p.nombre, categoria: p.categoria || "", precio: p.precio, cantidad: p.cantidad, subtotal: Math.round(p.precio * p.cantidad * 100) / 100 }));
  const importe = Math.round(nuevos.reduce((s, p) => s + p.subtotal, 0) * 100) / 100;
  const pedidoNuevoRef = doc(collection(db, "pedidos"));
  const movimientoRef = doc(collection(db, "pedidos"));
  const comandaRef = doc(collection(db, "comandas"));
  guardando = true;
  pintarCarrito();
  try {
    const resultado = await runTransaction(db, async transaccion => {
      const mesaRef = doc(db, "mesas", mesaId);
      const actual = await transaccion.get(mesaRef);
      if (!actual.exists() || actual.data().activa === false) throw new Error("La mesa ya no está activa.");
      const datosMesa = actual.data();
      const usuario = { uid: auth.currentUser.uid, nombre: auth.currentUser.displayName || auth.currentUser.email || "Empleado" };
      if (datosMesa.estado === "disponible") {
        transaccion.set(comandaRef, { pedidoId: pedidoNuevoRef.id, folio: pedidoNuevoRef.id.slice(0, 8).toUpperCase(), mesaId, mesaNombre: datosMesa.nombre, estacion, estado: "pendiente", items: nuevos, observaciones, creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp(), creadoPor: auth.currentUser.uid, tipo: "inicial" });
        transaccion.set(pedidoNuevoRef, { folio: pedidoNuevoRef.id.slice(0, 8).toUpperCase(), mesaId, mesaNombre: datosMesa.nombre, tipo: "mesa", estado: "pendiente", items: nuevos, total: importe, observaciones, creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp(), tomadoPor: usuario });
        transaccion.update(mesaRef, { estado: "ocupada", pedidoActivoId: pedidoNuevoRef.id, actualizadoEn: serverTimestamp(), actualizadoPor: auth.currentUser.uid });
        return { folio: pedidoNuevoRef.id.slice(0, 8).toUpperCase(), adicion: false };
      }
      if (datosMesa.estado !== "ocupada" || !datosMesa.pedidoActivoId) throw new Error("La mesa no tiene una cuenta abierta válida.");
      const pedidoRef = doc(db, "pedidos", datosMesa.pedidoActivoId);
      const existente = await transaccion.get(pedidoRef);
      if (!existente.exists()) throw new Error("No se encontró la cuenta activa. No se guardó ningún cambio.");
      const pedido = existente.data();
      if (pedido.mesaId !== mesaId || ["cancelado", "cobrado", "completado"].includes(pedido.estado)) throw new Error("La cuenta ya no permite agregar artículos.");
      const acumulados = [...(Array.isArray(pedido.items) ? pedido.items : [])];
      for (const item of nuevos) {
        const indice = acumulados.findIndex(p => p.productoId === item.productoId && Number(p.precio) === Number(item.precio));
        if (indice < 0) acumulados.push(item);
        else {
          const previo = acumulados[indice];
          const cantidad = Number(previo.cantidad) + item.cantidad;
          acumulados[indice] = { ...previo, cantidad, subtotal: Math.round((Number(previo.subtotal) + item.subtotal) * 100) / 100 };
        }
      }
      const historial = Array.isArray(pedido.adiciones) ? [...pedido.adiciones] : [];
      historial.push({ id: movimientoRef.id, items: nuevos, importe, observaciones, creadoEn: Timestamp.now(), tomadoPor: usuario, estadoComanda: "pendiente" });
      transaccion.set(comandaRef, { pedidoId: pedidoRef.id, folio: pedido.folio || pedidoRef.id.slice(0, 8).toUpperCase(), mesaId, mesaNombre: datosMesa.nombre, estacion, estado: "pendiente", items: nuevos, observaciones, creadoEn: serverTimestamp(), actualizadoEn: serverTimestamp(), creadoPor: auth.currentUser.uid, tipo: "adicion" });
      transaccion.update(pedidoRef, { items: acumulados, total: Math.round((Number(pedido.total) + importe) * 100) / 100, adiciones: historial, actualizadoEn: serverTimestamp() });
      return { folio: pedido.folio || pedidoRef.id.slice(0, 8).toUpperCase(), adicion: true };
    });
    carrito.clear();
    $("tpObservaciones").value = "";
    pintarCarrito();
    aviso(resultado.adicion ? `Artículos agregados a la cuenta ${resultado.folio}.` : `Pedido ${resultado.folio} guardado correctamente.`);
  } catch (error) {
    console.error("Error al guardar pedido:", error);
    aviso(`No se pudo guardar: ${error.message}`, true);
  } finally {
    guardando = false;
    pintarCarrito();
  }
}

function pintarAvisosCocina() {
  const contenedor = $("tpAvisosCocina");
  if (!contenedor) return;
  const mesaId = $("tpMesa")?.value;
  const visibles = comandasMesero.filter(c => c.mesaId === mesaId && c.estado !== "cancelado")
    .sort((a, b) => (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0));
  if (!mesaId) {
    contenedor.innerHTML = '<span>Selecciona una mesa para consultar sus comandas.</span>';
    return;
  }
  if (!visibles.length) {
    contenedor.innerHTML = '<span>Esta mesa todavía no tiene comandas.</span>';
    return;
  }
  const pendientes = visibles.filter(c => c.estado === "pendiente").length;
  const preparando = visibles.filter(c => c.estado === "preparacion").length;
  const listas = visibles.filter(c => c.estado === "listo").length;
  contenedor.innerHTML = `<strong>Estado de cocina · ${pendientes} pendientes · ${preparando} preparando · ${listas} listas</strong><div class="tp-avisos-lista">${visibles.slice(0, 12).map(c => `<div class="tp-aviso-comanda"><span>${escapar(c.estacion === "cocina2" ? "Cocina 2" : "Cocina 1")} · ${Array.isArray(c.items) ? c.items.reduce((n, x) => n + (Number(x.cantidad) || 0), 0) : 0} artículos</span><b class="tp-estado-${escapar(c.estado)}">${c.estado === "listo" ? "✓ LISTO PARA SERVIR" : c.estado === "preparacion" ? "Preparando" : "Pendiente"}</b></div>`).join("")}</div>`;
}


function mesasConCuenta() {
  return mesas.filter(m => m.activa !== false && m.estado === "ocupada" && m.pedidoActivoId && pedidosActivos.has(m.pedidoActivoId));
}

function fechaComanda(c) {
  return c.creadoEn?.toDate?.() || new Date(0);
}

function pintarTablero() {
  const el = $("tpTableroLista");
  if (!el) return;
  const mesasAbiertas = mesasConCuenta();
  const visibles = comandasMesero.filter(c => {
    const mesa = mesasAbiertas.find(m => m.id === c.mesaId && m.pedidoActivoId === c.pedidoId);
    if (!mesa) return false;
    if (filtroMesa && !`${mesa.nombre} ${c.folio || ""}`.toLowerCase().includes(filtroMesa)) return false;
    if (vistaOperativa === "listos") return c.estado === "listo";
    if (vistaOperativa === "preparacion") return ["pendiente", "preparacion"].includes(c.estado);
    return false;
  }).sort((a,b) => fechaComanda(b) - fechaComanda(a));
  const cuentas = mesasAbiertas.filter(m => !filtroMesa || `${m.nombre} ${pedidosActivos.get(m.pedidoActivoId)?.folio || ""}`.toLowerCase().includes(filtroMesa));
  const listos = comandasMesero.filter(c => c.estado === "listo" && mesasAbiertas.some(m=>m.id === c.mesaId && m.pedidoActivoId === c.pedidoId)).length;
  $("tpTableroContadores").textContent = `${listos} listos · ${cuentas.length} cuentas abiertas`;
  if (vistaOperativa === "cuentas") {
    el.innerHTML = cuentas.map(m => {
      const p = pedidosActivos.get(m.pedidoActivoId);
      return `<article class="tp-servicio-card"><div><strong>${escapar(m.nombre)}</strong><small>Folio ${escapar(p.folio || p.id.slice(0,8))} · Cuenta compartida</small></div><b>${dinero(Number(p.total)||0)}</b><div class="tp-servicio-acciones"><button type="button" data-abrir-mesa="${escapar(m.id)}">Ver cuenta</button><button type="button" data-imprimir-cuenta="${escapar(m.id)}">Imprimir precuenta</button><button type="button" data-cobrar-mesa="${escapar(m.id)}">Cobrar y cerrar</button></div></article>`;
    }).join("") || '<p>No hay cuentas abiertas.</p>';
    return;
  }
  el.innerHTML = visibles.map(c => {
    const items = (Array.isArray(c.items)?c.items:[]).map(i=>`${Number(i.cantidad)||0} × ${escapar(i.nombre)}`).join(" · ");
    return `<article class="tp-servicio-card"><div><strong>${escapar(c.mesaNombre || "Mesa")}</strong><small>${escapar(c.folio || "")} · ${escapar(c.estacion === "cocina2"?"Cocina 2":"Cocina 1")} · ${fechaComanda(c).toLocaleTimeString("es-MX",{hour:"2-digit",minute:"2-digit"})}</small></div><p>${items}</p><span class="tp-servicio-estado">${c.estado==="listo"?"Listo para entregar":c.estado==="preparacion"?"Preparando":"Pendiente"}</span><div class="tp-servicio-acciones">${c.estado==="listo"?`<button type="button" data-entregar="${escapar(c.id)}">✓ Entregado</button>`:""}<button type="button" data-abrir-mesa="${escapar(c.mesaId)}">Ver mesa</button></div></article>`;
  }).join("") || '<p>No hay comandas en esta sección.</p>';
}

async function entregarComanda(id) {
  if (!auth.currentUser) return aviso("Inicia sesión nuevamente.", true);
  const boton = document.querySelector(`[data-entregar="${CSS.escape(id)}"]`);
  if (boton) boton.disabled = true;
  try {
    await runTransaction(db, async tx => {
      const ref = doc(db,"comandas",id);
      const snap = await tx.get(ref);
      if (!snap.exists() || snap.data().estado !== "listo") throw new Error("Esta comanda ya fue atendida o cambió de estado.");
      const pedidoRef = doc(db,"pedidos",snap.data().pedidoId);
      const pedidoSnap = await tx.get(pedidoRef);
      if (!pedidoSnap.exists() || ["cobrado","cancelado","completado"].includes(pedidoSnap.data().estado)) throw new Error("La cuenta ya no está abierta.");
      tx.update(ref,{estado:"entregado",entregadoEn:serverTimestamp(),entregadoPor:auth.currentUser.uid,actualizadoEn:serverTimestamp(),actualizadoPor:auth.currentUser.uid});
    });
    aviso("Entrega confirmada. La comanda salió de la lista activa.");
  } catch(e) {
    aviso(`No se pudo confirmar la entrega: ${e.message}`,true);
  } finally {
    if (boton) boton.disabled = false;
  }
}

function modalCobro(mesaId) {
  const mesa = mesasConCuenta().find(m => m.id === mesaId);
  const pedido = mesa && pedidosActivos.get(mesa.pedidoActivoId);
  if (!pedido) return aviso("La cuenta ya no está abierta.", true);
  const total = Number(pedido.total);
  if (!Number.isFinite(total) || total <= 0) return aviso("El total de la cuenta no es válido.", true);
  if (document.getElementById("tpModalCobro")) return;
  const modal = document.createElement("dialog");
  modal.id = "tpModalCobro";
  modal.innerHTML = `<form id="tpFormularioCobro" style="display:grid;gap:12px;min-width:min(82vw,330px);color:#143923"><h2 style="margin:0">Cobrar ${escapar(mesa.nombre)}</h2><p>Folio ${escapar(pedido.folio || pedido.id)} · <strong>${dinero(total)}</strong></p><label>Método de pago<select id="tpMetodoCobro" required><option value="efectivo">Efectivo</option><option value="tarjeta">Tarjeta</option><option value="transferencia">Transferencia</option></select></label><label id="tpFilaRecibido">Efectivo recibido<input id="tpRecibidoCobro" type="number" inputmode="decimal" min="0" step="0.01" value="${total.toFixed(2)}" required></label><p id="tpCambioCobro" style="font-weight:800">Cambio: $0.00</p><p id="tpErrorCobro" style="color:#b42318" role="alert"></p><button id="tpConfirmarCobro" type="submit" style="padding:13px;background:#087d3a;color:#fff;border:0;border-radius:9px;font-weight:800">Confirmar pago y liberar mesa</button><button type="button" id="tpCancelarCobro" style="padding:12px;border:1px solid #aaa;border-radius:9px">Cancelar</button></form>`;
  modal.style.cssText="border:1px solid #c7dccd;border-radius:18px;padding:24px;max-width:94vw;box-shadow:0 12px 45px #0005";
  document.body.appendChild(modal);
  const metodo = modal.querySelector("#tpMetodoCobro");
  const recibido = modal.querySelector("#tpRecibidoCobro");
  const cambio = modal.querySelector("#tpCambioCobro");
  const fila = modal.querySelector("#tpFilaRecibido");
  const error = modal.querySelector("#tpErrorCobro");
  function actualizar() {
    const efectivo = metodo.value === "efectivo";
    fila.hidden = !efectivo;
    recibido.required = efectivo;
    const monto = efectivo ? Number(recibido.value) : total;
    cambio.textContent = efectivo ? `Cambio: ${dinero(Math.max(0,monto-total))}` : "Pago exacto";
  }
  metodo.addEventListener("change", actualizar);
  recibido.addEventListener("input", actualizar);
  modal.querySelector("#tpCancelarCobro").addEventListener("click",()=>modal.close());
  modal.addEventListener("close",()=>modal.remove());
  modal.querySelector("form").addEventListener("submit", async ev => {
    ev.preventDefault();
    if (cobrando) return;
    const forma = metodo.value;
    const monto = forma === "efectivo" ? Number(recibido.value) : total;
    if (!Number.isFinite(monto) || monto < total || monto > 10000000) {error.textContent="El importe recibido debe cubrir el total.";return;}
    const boton = modal.querySelector("#tpConfirmarCobro");
    cobrando=true;boton.disabled=true;error.textContent="";
    try {
      const recibo = await runTransaction(db, async tx => {
        const mesaRef=doc(db,"mesas",mesaId), pedidoRef=doc(db,"pedidos",pedido.id), ventaRef=doc(db,"ventas",pedido.id);
        const [mesaSnap,pedidoSnap,ventaSnap]=await Promise.all([tx.get(mesaRef),tx.get(pedidoRef),tx.get(ventaRef)]);
        if (!mesaSnap.exists() || mesaSnap.data().pedidoActivoId !== pedido.id || mesaSnap.data().estado !== "ocupada") throw new Error("Esta mesa ya fue liberada o cambió de cuenta.");
        if (!pedidoSnap.exists() || ["cobrado","completado","cancelado"].includes(pedidoSnap.data().estado)) throw new Error("La cuenta ya está cerrada.");
        if (ventaSnap.exists()) throw new Error("Ya existe una venta registrada para este pedido.");
        const actual=pedidoSnap.data();
        const totalActual=Math.round(Number(actual.total)*100);
        if (!Number.isSafeInteger(totalActual) || totalActual<=0 || totalActual!==Math.round(total*100)) throw new Error("El total cambió. Abre de nuevo el cobro.");
        const cambioCentavos=Math.round(monto*100)-totalActual;
        if (cambioCentavos<0) throw new Error("El pago es insuficiente.");
        const base={pedidoId:pedido.id,folio:actual.folio||pedido.id.slice(0,8).toUpperCase(),mesaId,mesaNombre:mesaSnap.data().nombre||mesa.nombre,items:actual.items||[],total:totalActual/100,metodoPago:forma,formaPago:forma,recibido:Math.round(monto*100)/100,cambio:cambioCentavos/100,cobradoPor:auth.currentUser.uid,cobradoEn:serverTimestamp(),estado:"cobrada",tipo:"mesa"};
        tx.set(ventaRef,base);
        tx.update(pedidoRef,{estado:"cobrado",metodoPago:forma,ventaId:ventaRef.id,cobradoPor:auth.currentUser.uid,cobradoEn:serverTimestamp(),actualizadoEn:serverTimestamp()});
        tx.update(mesaRef,{estado:"disponible",pedidoActivoId:null,actualizadoEn:serverTimestamp(),actualizadoPor:auth.currentUser.uid});
        return base;
      });
      modal.close();
      aviso(`Cobro confirmado: ${recibo.folio} · ${dinero(recibo.total)}. Mesa liberada.`);
      imprimirTicketPagado(recibo);
    } catch(e) {error.textContent=e.message;aviso(`No se pudo cobrar: ${e.message}`,true);}
    finally {cobrando=false;boton.disabled=false;}
  });
  actualizar();modal.showModal();
}

function imprimirTicketPagado(venta) {
  const ventana=window.open("","_blank","width=460,height=800");
  if (!ventana) return aviso("Pago registrado. Permite ventanas emergentes para ver el ticket.");
  const logo=new URL("../../imagenes/logo.png",import.meta.url).href;
  const filas=(venta.items||[]).map(i=>`<tr><td>${escapar(i.cantidad)} × ${escapar(i.nombre)}</td><td style="text-align:right">${dinero(Number(i.subtotal)||0)}</td></tr>`).join("");
  const texto=`TACOS ORIENTALES%0ARecibo ${encodeURIComponent(venta.folio)}%0AMesa ${encodeURIComponent(venta.mesaNombre)}%0ATotal ${encodeURIComponent(dinero(venta.total))}%0APago: ${encodeURIComponent(venta.metodoPago)}%0A¡Gracias por su visita!`;
  ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recibo ${escapar(venta.folio)}</title><style>body{font:13px Arial;background:#eaf1eb;padding:18px;color:#122b1d}.ticket{background:white;max-width:330px;margin:auto;padding:24px;box-shadow:0 4px 22px #0002}.logo{display:block;width:80px;margin:auto}h2,p{text-align:center}table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px dashed #aaa}.total{font-size:20px;font-weight:900;display:flex;justify-content:space-between;margin:18px 0}.acciones{display:flex;justify-content:center;gap:12px;margin:20px}.acciones a,.acciones button{background:#087d3a;color:white;padding:12px;border:0;border-radius:8px;text-decoration:none;font-weight:700}@media print{body{background:white;padding:0}.ticket{box-shadow:none;width:72mm;padding:3mm}.acciones{display:none}@page{size:80mm auto;margin:3mm}}</style></head><body><div class="ticket"><img class="logo" src="${escapar(logo)}"><h2>TACOS ORIENTALES</h2><p>Frente a las Canchas Gemelas<br>Río Grande, Oaxaca<br>954 204 5949 · 954 203 9949</p><hr><p><strong>RECIBO PAGADO</strong><br>Folio ${escapar(venta.folio)}<br>${escapar(venta.mesaNombre)}<br>${new Date().toLocaleString("es-MX")}</p><table>${filas}</table><div class="total"><span>TOTAL</span><span>${dinero(venta.total)}</span></div><p>Pago: ${escapar(venta.metodoPago)}<br>Recibido: ${dinero(venta.recibido)}<br>Cambio: ${dinero(venta.cambio)}</p><p>¡Gracias por tu visita!</p></div><div class="acciones"><button onclick="window.print()">Imprimir</button><a target="_blank" rel="noopener" href="https://wa.me/?text=${texto}">Compartir datos por WhatsApp</a></div></body></html>`);
  ventana.document.close();
}

function imprimirPrecuenta(mesaId) {
  const mesa = mesasConCuenta().find(m => m.id === mesaId);
  if (!mesa) return aviso("La mesa no tiene cuenta abierta.", true);
  const pedido = pedidosActivos.get(mesa.pedidoActivoId);
  if (!pedido) return aviso("No se pudo consultar la cuenta.", true);
  const ventana = window.open("", "_blank", "width=460,height=760");
  if (!ventana) return aviso("Permite las ventanas emergentes para imprimir.", true);
  const fecha = new Date().toLocaleString("es-MX", {dateStyle:"medium",timeStyle:"short"});
  const logo = new URL("../../imagenes/logo.png", import.meta.url).href;
  const lineas = (Array.isArray(pedido.items) ? pedido.items : []).map(p => {
    const cantidad = Number(p.cantidad) || 0;
    const subtotal = Number(p.subtotal) || 0;
    const precio = cantidad > 0 ? subtotal / cantidad : 0;
    return `<tr><td><strong>${escapar(p.nombre)}</strong><small>${cantidad} × ${dinero(precio)}</small></td><td class="importe">${dinero(subtotal)}</td></tr>`;
  }).join("");
  ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Precuenta - ${escapar(mesa.nombre)}</title><style>
    *{box-sizing:border-box}body{background:#f0f1f0;color:#111;font-family:Arial,Helvetica,sans-serif;margin:0;padding:22px 8px}.ticket{width:72mm;max-width:100%;background:#fff;margin:auto;padding:5mm 3mm 7mm;box-shadow:0 4px 24px #0002}.encabezado{text-align:center}.logo{display:block;width:29mm;height:29mm;object-fit:contain;margin:0 auto 5px;filter:grayscale(1) contrast(1.5)}h1{font-size:17px;line-height:1.1;letter-spacing:.5px;margin:0 0 5px;font-weight:900}.lema{font-size:10px;margin:3px 0}.datos{font-size:10px;line-height:1.55;margin:10px 0}.separador{border:0;border-top:1px dashed #555;margin:12px 0}.tipo{text-align:center;font-size:13px;font-weight:900;letter-spacing:1px;margin:9px 0}.meta{font-size:11px;line-height:1.6}.meta strong{font-weight:800}table{border-collapse:collapse;width:100%;font-size:11px;table-layout:fixed}td{padding:7px 0;vertical-align:top;overflow-wrap:anywhere}td:first-child{padding-right:6px}td small{display:block;font-size:10px;margin-top:4px;color:#444}.importe{text-align:right;white-space:nowrap;width:31%;font-weight:700}.total{display:flex;justify-content:space-between;gap:6px;align-items:baseline;font-size:19px;font-weight:900;margin:12px 0}.nota{text-align:center;font-size:10px;font-weight:700;line-height:1.4;border:1px solid #555;padding:7px 4px}.gracias{text-align:center;font-size:12px;font-weight:800;margin:16px 0 4px}.pie{text-align:center;font-size:10px;line-height:1.5}.acciones{display:flex;justify-content:center;margin:20px auto;gap:10px}.acciones button{padding:12px 20px;background:#087d3a;color:white;border:0;border-radius:8px;font-weight:700;cursor:pointer}@page{size:80mm auto;margin:3mm}@media print{html,body{width:74mm;background:#fff;margin:0;padding:0}.ticket{width:74mm;max-width:none;box-shadow:none;margin:0;padding:2mm 1mm 4mm}.acciones{display:none}.logo{filter:grayscale(1) contrast(1.7)}}
  </style></head><body><main class="ticket"><header class="encabezado"><img class="logo" src="${escapar(logo)}" alt="Logo de Tacos Orientales"><h1>TACOS ORIENTALES</h1><p class="lema">Donde el sabor y la calidad nos distinguen</p><div class="datos">Frente a las Canchas Gemelas<br>Río Grande, Oaxaca<br>954 204 5949 · 954 203 9949</div></header><hr class="separador"><div class="tipo">PRECUENTA</div><div class="meta"><div><strong>Mesa:</strong> ${escapar(mesa.nombre)}</div><div><strong>Folio:</strong> ${escapar(pedido.folio || pedido.id || "")}</div><div><strong>Fecha:</strong> ${escapar(fecha)}</div></div><hr class="separador"><table><tbody>${lineas}</tbody></table><hr class="separador"><div class="total"><span>TOTAL</span><span>${dinero(Number(pedido.total)||0)}</span></div><p class="nota">PRECUENTA · NO ES COMPROBANTE DE PAGO</p><p class="gracias">¡Gracias por tu visita!</p><p class="pie">Esperamos verte pronto.<br>Tacos Orientales · Río Grande, Oaxaca</p></main><div class="acciones"><button type="button" onclick="window.print()">Imprimir precuenta</button></div></body></html>`);
  ventana.document.close();
}

function inicializarTablero() {
  const destino = $("contenidoPedidos");
  if (!destino || $("tpTablero")) return;
  const tablero = document.createElement("section");
  tablero.id = "tpTablero";
  tablero.className = "tp-tablero";
  tablero.innerHTML = `<div class="tp-tablero-cabecera"><div><h2>Atención compartida</h2><p>Todos los meseros pueden consultar y atender cualquier mesa.</p></div><strong id="tpTableroContadores"></strong></div><div class="tp-tablero-filtros"><button type="button" data-vista="listos" class="activo">Listos para entregar</button><button type="button" data-vista="cuentas">Cuentas abiertas</button><button type="button" data-vista="preparacion">En cocina</button><input id="tpFiltroMesa" type="search" placeholder="Buscar mesa o folio" aria-label="Buscar mesa o folio"></div><div class="tp-tablero-lista" id="tpTableroLista"></div>`;
  destino.prepend(tablero);
  const css = document.createElement("style");
  css.textContent = `.tp-tablero{border:1px solid #d5e4d8;background:#fff;border-radius:15px;padding:16px;margin-bottom:18px}.tp-tablero-cabecera{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.tp-tablero-cabecera h2{margin:0;font-size:20px}.tp-tablero-cabecera p{margin:5px 0;color:#61766a;font-size:13px}.tp-tablero-filtros{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}.tp-tablero-filtros button,.tp-servicio-acciones button{border:1px solid #b6d5bf;background:#f6faf7;color:#14502b;padding:11px 13px;border-radius:9px;font-weight:700;cursor:pointer}.tp-tablero-filtros button.activo,.tp-servicio-acciones button:first-child{background:#087d3a;color:#fff}.tp-tablero-filtros input{flex:1;min-width:140px;padding:11px;border:1px solid #b6d5bf;border-radius:9px}.tp-tablero-lista{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}.tp-servicio-card{border:1px solid #d5e4d8;border-radius:12px;padding:13px;display:grid;gap:10px}.tp-servicio-card strong{font-size:17px}.tp-servicio-card small{display:block;color:#66796c;margin-top:4px}.tp-servicio-card p{margin:0}.tp-servicio-acciones{display:flex;gap:8px;flex-wrap:wrap}.tp-servicio-acciones button{flex:1}.tp-servicio-estado{color:#087d3a;font-weight:700;font-size:12px}`;
  document.head.appendChild(css);
  tablero.addEventListener("click",ev=>{
    const v=ev.target.closest("[data-vista]");
    if(v){vistaOperativa=v.dataset.vista;tablero.querySelectorAll("[data-vista]").forEach(b=>b.classList.toggle("activo",b.dataset.vista===vistaOperativa));pintarTablero();return;}
    const a=ev.target.closest("[data-abrir-mesa]");
    if(a){$("tpMesa").value=a.dataset.abrirMesa;mostrarCuenta();pintarAvisosCocina();$("tpMesa").scrollIntoView({behavior:"smooth",block:"center"});return;}
    const i=ev.target.closest("[data-imprimir-cuenta]");
    if(i){imprimirPrecuenta(i.dataset.imprimirCuenta);return;}
    const cobro=ev.target.closest("[data-cobrar-mesa]");
    if(cobro){modalCobro(cobro.dataset.cobrarMesa);return;}
    const e=ev.target.closest("[data-entregar]");
    if(e) entregarComanda(e.dataset.entregar);
  });
  $("tpFiltroMesa").addEventListener("input",ev=>{filtroMesa=ev.target.value.trim().toLowerCase();pintarTablero();});
  pintarTablero();
}

export function inicializarPedidos() {
  if (iniciado) return;
  const contenedor = $("contenidoPedidos");
  if (!contenedor) return;
  iniciado = true;
  estilos();
  contenedor.innerHTML = `<div class="tp-panel"><div class="tp-barra"><label>Mesa<select id="tpMesa"><option value="">Cargando mesas...</option></select></label></div><p class="tp-aviso" id="tpAviso" role="status"></p><section id="tpAvisosCocina" class="tp-avisos-cocina" aria-live="polite"></section><div class="tp-cuerpo"><div class="tp-seleccion"><div class="tp-busqueda-cabecera"><h2>Selecciona productos</h2><span id="tpResultados" class="tp-aviso"></span></div><input id="tpBuscar" class="tp-buscar" type="search" placeholder="Buscar tacos, ballena, coca..." autocomplete="off" aria-label="Buscar productos"><div id="tpCategorias" class="tp-categorias"></div><div class="tp-catalogo" id="tpCatalogo"><p>Cargando catálogo...</p></div></div><aside class="tp-carrito"><div class="tp-busqueda-cabecera"><h2>Pedido actual</h2><span id="tpConteo" class="tp-aviso">0 artículos</span></div><div id="tpCuentaAbierta" class="tp-cuenta-abierta"></div><div id="tpCarritoLineas"></div><label for="tpEstacion">Destino de esta comanda</label><select id="tpEstacion" class="tp-estacion"><option value="cocina1">Cocina 1</option><option value="cocina2">Cocina 2</option></select><label for="tpObservaciones">Observaciones para cocina</label><textarea id="tpObservaciones" rows="3" maxlength="500" placeholder="Sin cebolla, salsa aparte..."></textarea><div class="tp-total"><span>Total</span><span id="tpTotal">$0.00</span></div><button type="button" class="tp-guardar" id="tpGuardar">Guardar pedido</button></aside></div></div>`;
  inicializarTablero();
  $("tpBuscar").addEventListener("input", ev => {
    busqueda = ev.target.value;
    pintarProductos();
  });
  $("tpCatalogo").addEventListener("click", ev => {
    const boton = ev.target.closest("[data-agregar]");
    if (!boton) return;
    const p = productos.find(x => x.id === boton.dataset.agregar);
    if (!p) return;
    const actual = carrito.get(p.id);
    carrito.set(p.id, { id: p.id, nombre: p.nombre, categoria: p.categoria, precio: Number(p.precio), cantidad: (actual?.cantidad || 0) + 1 });
    pintarCarrito();
  });
  $("tpCarritoLineas").addEventListener("click", ev => {
    const boton = ev.target.closest("[data-cantidad]");
    if (!boton) return;
    const p = carrito.get(boton.dataset.cantidad);
    if (!p) return;
    p.cantidad += Number(boton.dataset.cambio);
    if (p.cantidad <= 0) carrito.delete(p.id);
    pintarCarrito();
  });
  $("tpGuardar").addEventListener("click", guardarPedido);
  $("tpMesa").addEventListener("change", () => { mostrarCuenta(); pintarAvisosCocina(); });
  pintarCarrito();
  onSnapshot(collection(db, "mesas"), resultado => { mesas = resultado.docs.map(d => ({ id: d.id, ...d.data() })); pintarMesas(); pintarTablero(); }, error => aviso(`Error al consultar mesas: ${error.message}`, true));
  onSnapshot(collection(db, "pedidos"), resultado => { pedidosActivos = new Map(resultado.docs.map(d => [d.id, { id: d.id, ...d.data() }])); mostrarCuenta(); pintarTablero(); }, error => aviso(`Error al consultar cuentas: ${error.message}`, true));
  onSnapshot(collection(db, "comandas"), resultado => { comandasMesero = resultado.docs.map(d => ({ id: d.id, ...d.data() })); pintarAvisosCocina(); pintarTablero(); }, error => aviso(`Error al consultar comandas: ${error.message}`, true));
  pintarAvisosCocina();
  getDocs(collection(db, "productos")).then(resultado => { productos = resultado.docs.map(d => ({ id: d.id, ...d.data() })); pintarCategorias(); pintarProductos(); }).catch(error => aviso(`Error al consultar productos: ${error.message}`, true));
}

if (typeof document !== "undefined" && document.body?.dataset.modo === "mesero") {
  const estiloAvisos = document.createElement("style");
  estiloAvisos.textContent = `.tp-avisos-cocina{border:1px solid #d2e6d7;border-radius:12px;background:#f4faf5;padding:12px 14px;margin:12px 0 20px;color:#284735;font-size:13px}.tp-avisos-lista{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.tp-aviso-comanda{display:flex;align-items:center;gap:9px;border:1px solid #dce9df;border-radius:9px;background:white;padding:9px 11px}.tp-aviso-comanda b{font-size:11px}.tp-estado-listo{color:#087a35}.tp-estado-preparacion{color:#1b5ca7}.tp-estado-pendiente{color:#946000}`;
  document.head.appendChild(estiloAvisos);
}
