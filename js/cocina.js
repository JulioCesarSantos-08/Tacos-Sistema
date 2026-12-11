import { actualizarEstacionAvisos } from './notificaciones.js';
import { db, auth } from "./firebase.js";
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

const escapar = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let estacion = localStorage.getItem("toEstacionAvisos") === "cocina2" ? "cocina2" : "cocina1";
let comandas = [];
let actualizando = new Set();
let iniciado = false;

function abrirVistaImpresion(comanda) {
  if (!comanda) return;
  const ventana = window.open("", "_blank", "width=440,height=700");
  if (!ventana) {
    document.getElementById("coMensaje").textContent = "Permite las ventanas emergentes para ver la comanda imprimible.";
    return;
  }
  const items = Array.isArray(comanda.items) ? comanda.items : [];
  const fecha = comanda.creadoEn?.toDate?.();
  const hora = fecha ? fecha.toLocaleString("es-MX") : "Sin fecha";
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Comanda ${escapar(comanda.folio)}</title><style>@page{size:80mm auto;margin:4mm}body{font:14px monospace;color:#000;max-width:72mm;margin:12px auto}h1{text-align:center;font-size:18px}h2{font-size:16px}.linea{border-top:1px dashed #000;margin:12px 0}.item{padding:7px 0;font-size:16px}.nota{border:2px solid #000;padding:8px;white-space:pre-wrap}.acciones{margin:18px 0;text-align:center}button{padding:12px;font:inherit}@media print{.acciones{display:none}body{margin:0}}</style></head><body><h1>TACOS ORIENTALES</h1><p><b>${escapar(comanda.mesaNombre || "Pedido")}</b></p><p>Folio: ${escapar(comanda.folio || "")}</p><p>${escapar(hora)}</p><p>${escapar(comanda.estacion === "cocina2" ? "COCINA 2" : "COCINA 1")} · ${comanda.tipo === "adicion" ? "ADICIÓN" : "PEDIDO NUEVO"}</p><div class="linea"></div>${items.map(x => `<div class="item"><b>${Number(x.cantidad) || 0} ×</b> ${escapar(x.nombre)}</div>`).join("")}<div class="linea"></div>${comanda.observaciones ? `<h2>OBSERVACIONES</h2><div class="nota">${escapar(comanda.observaciones)}</div>` : ""}<div class="acciones"><button onclick="window.print()">Imprimir comanda</button></div></body></html>`;
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
}


function pintar() {
  const lista = document.getElementById("coLista");
  if (!lista) return;
  const visibles = comandas.filter(c => c.estacion === estacion && ["pendiente", "preparacion"].includes(c.estado)).sort((a,b) => (a.creadoEn?.seconds || 0) - (b.creadoEn?.seconds || 0));
  const pendientes = visibles.filter(c => c.estado === "pendiente").length;
  const preparando = visibles.filter(c => c.estado === "preparacion").length;
  const listos = visibles.filter(c => c.estado === "listo").length;
  document.getElementById("coContadores").textContent = `${pendientes} pendientes · ${preparando} preparando · ${listos} listos`;
  lista.innerHTML = visibles.length ? visibles.map(c => {
    const fecha = c.creadoEn?.toDate?.();
    const hora = fecha ? fecha.toLocaleTimeString("es-MX", { hour:"2-digit",minute:"2-digit" }) : "Sin hora";
    const estado = c.estado === "listo" ? "Listo" : c.estado === "preparacion" ? "Preparando" : "Pendiente";
    const items = Array.isArray(c.items) ? c.items : [];
    return `<article class="co-comanda"><header><div><strong>${escapar(c.mesaNombre || "Pedido")}</strong><small>Folio ${escapar(c.folio || "")} · ${escapar(hora)} · ${c.tipo === "adicion" ? "ADICIÓN" : "PEDIDO NUEVO"}</small></div><span class="co-estado co-${escapar(c.estado)}">${estado}</span></header><div class="co-articulos">${items.map(p=>`<div><b>${Number(p.cantidad)||0} ×</b> ${escapar(p.nombre)}</div>`).join("")}</div>${c.observaciones ? `<p class="co-nota">Observaciones: ${escapar(c.observaciones)}</p>` : ""}<footer><button data-id="${escapar(c.id)}" data-estado="preparacion" ${c.estado !== "pendiente" || actualizando.has(c.id) ? "disabled" : ""}>Iniciar preparación</button><button data-id="${escapar(c.id)}" data-estado="listo" ${c.estado !== "preparacion" || actualizando.has(c.id) ? "disabled" : ""}>Marcar listo</button><button type="button" class="co-imprimir" data-imprimir="${escapar(c.id)}">Vista previa / Imprimir</button></footer></article>`;
  }).join("") : '<p class="co-vacio">No hay comandas para esta estación.</p>';
}

async function cambiarEstado(id, nuevoEstado) {
  if (actualizando.has(id)) return;
  actualizando.add(id);
  pintar();
  try {
    await runTransaction(db, async tx => {
      const ref = doc(db, "comandas", id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error("La comanda ya no existe.");
      const c = snap.data();
      if (c.estacion !== estacion) throw new Error("La comanda cambió de estación.");
      if (!(c.estado === "pendiente" && nuevoEstado === "preparacion") && !(c.estado === "preparacion" && nuevoEstado === "listo")) throw new Error("Esta transición ya no está disponible.");
      tx.update(ref, { estado: nuevoEstado, actualizadoEn: serverTimestamp(), actualizadoPor: auth.currentUser.uid });
    });
    document.getElementById("coMensaje").textContent = "Estado actualizado correctamente.";
  } catch (error) {
    document.getElementById("coMensaje").textContent = `No se pudo actualizar: ${error.message}`;
  } finally {
    actualizando.delete(id);
    pintar();
  }
}

export function inicializarCocina() {
  if (iniciado) return;
  iniciado = true;
  const contenedor = document.getElementById("contenidoOperativo");
  if (!contenedor) return;
  const css = document.createElement("style");
  css.textContent = `.co-panel{display:grid;gap:18px}.co-cabecera{display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap}.co-estaciones{display:flex;gap:8px}.co-estaciones button{padding:12px 18px;border:1px solid #a5c9b0;border-radius:10px;background:white;color:#123f25;font-weight:750}.co-estaciones button.activo{background:#087d3a;color:white}.co-lista{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}.co-comanda{border:1px solid #d4e4d7;border-radius:14px;padding:16px;display:grid;gap:15px;background:#fff}.co-comanda header{display:flex;justify-content:space-between;gap:10px}.co-comanda header strong{font-size:20px}.co-comanda small{display:block;color:#61796a;margin-top:4px}.co-estado{font-size:12px;font-weight:800;border-radius:20px;background:#f2e6bb;padding:7px 10px;height:max-content}.co-preparacion{background:#dbeafe}.co-listo{background:#c8f3d5}.co-articulos{display:grid;gap:9px;font-size:17px}.co-nota{padding:10px;border-radius:9px;background:#fff5df}.co-comanda footer{display:flex;gap:8px;flex-wrap:wrap}.co-comanda footer button{flex:1;border:0;border-radius:9px;padding:13px;background:#087d3a;color:#fff;font-weight:750}.co-comanda footer button:disabled{opacity:.35}.co-comanda footer .co-imprimir{background:#173e2b}.co-vacio{color:#63776b}.co-mensaje{min-height:18px;color:#476c53}`;
  document.head.appendChild(css);
  contenedor.innerHTML = `<div class="co-panel"><div class="co-cabecera"><div class="co-estaciones"><button type="button" data-estacion="cocina1" class="${estacion === 'cocina1' ? 'activo' : ''}">Cocina 1</button><button type="button" data-estacion="cocina2" class="${estacion === 'cocina2' ? 'activo' : ''}">Cocina 2</button></div><strong id="coContadores">Cargando...</strong></div><p class="co-mensaje" id="coMensaje" role="status"></p><div class="co-lista" id="coLista"><p>Cargando comandas...</p></div></div>`;
  contenedor.addEventListener("click", ev => {
    const estacionBoton = ev.target.closest("[data-estacion]");
    if (estacionBoton) {
      estacion = estacionBoton.dataset.estacion;
      actualizarEstacionAvisos(estacion);
      contenedor.querySelectorAll("[data-estacion]").forEach(b=>b.classList.toggle("activo", b.dataset.estacion === estacion));
      pintar();
      return;
    }
    const imprimir = ev.target.closest("[data-imprimir]");
    if (imprimir) { abrirVistaImpresion(comandas.find(c => c.id === imprimir.dataset.imprimir)); return; }
    const boton = ev.target.closest("[data-id][data-estado]");
    if (boton) cambiarEstado(boton.dataset.id, boton.dataset.estado);
  });
  onSnapshot(collection(db, "comandas"), snap => {
    comandas = snap.docs.map(d=>({id:d.id,...d.data()}));
    pintar();
  }, error => {
    document.getElementById("coMensaje").textContent = `No fue posible consultar las comandas: ${error.message}`;
  });
}
