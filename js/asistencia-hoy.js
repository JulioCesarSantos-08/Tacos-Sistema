import { db } from "./firebase.js";
import { collection, getDocs, query, where } from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";
const $ = id => document.getElementById(id);
const zona = "America/Mexico_City";
const fechaHoy = () => new Intl.DateTimeFormat("sv-SE", {timeZone:zona,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const fechaHora = valor => {if (!valor) return "—"; const d = typeof valor.toDate === "function" ? valor.toDate() : new Date(valor); return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("es-MX",{timeZone:zona,hour:"2-digit",minute:"2-digit"}).format(d);};
const nombre = e => e.nombreCompleto || e.nombre || e.email || e.correo || "Empleado";
function tarjeta(etiqueta, valor, color) {const el=document.createElement("div");el.style.cssText="border-radius:14px;padding:16px;background:#13251b;color:white;border:1px solid #2b4b36";const t=document.createElement("div");t.textContent=etiqueta;t.style.cssText="font-size:13px;opacity:.8";const n=document.createElement("strong");n.textContent=String(valor);n.style.cssText=`display:block;font-size:28px;margin-top:6px;color:${color}`;el.append(t,n);return el;}
let cargando=false;
export async function cargarAsistenciaHoy(){
 if (!$('asistenciaFilasHoy') || cargando) return;
 cargando=true;
 const estado=$('asistenciaEstadoHoy'), cuerpo=$('asistenciaFilasHoy'), tarjetas=$('asistenciaTarjetasHoy');
 const hoy=fechaHoy();$('asistenciaFechaHoy').textContent=`Asistencias · ${hoy}`;estado.textContent="Consultando Firebase...";
 try {
  const [empSnap,asSnap]=await Promise.all([getDocs(collection(db,"empleados")),getDocs(query(collection(db,"asistencias"),where("fechaTurno","==",hoy)))]);
  const empleados=empSnap.docs.map(d=>({id:d.id,...d.data()})).filter(e=>e.activo===true);
  const presentes=new Map();
  asSnap.docs.forEach(d=>{const r=d.data();const id=r.empleadoUid || r.empleadoId;if(!id || !r.entrada) return; const anterior=presentes.get(id);if(!anterior || (r.entrada?.seconds||0)<(anterior.entrada?.seconds||0)) presentes.set(id,r);});
  const filas=empleados.sort((a,b)=>nombre(a).localeCompare(nombre(b),"es"));
  const asistieron=filas.filter(e=>presentes.has(e.id)).length;
  tarjetas.replaceChildren(tarjeta("Empleados activos",filas.length,"#facc15"),tarjeta("Con entrada hoy",asistieron,"#4ade80"),tarjeta("Sin registro",filas.length-asistieron,"#fca5a5"));
  cuerpo.replaceChildren();
  for(const e of filas){const r=presentes.get(e.id),tr=document.createElement("tr");for(const valor of [nombre(e),e.rol||"—",r?fechaHora(r.entrada):"—",r?"Entrada registrada":"Sin registro"]){const td=document.createElement("td");td.textContent=valor;td.style.cssText="padding:12px;border-bottom:1px solid #d1d5db";tr.append(td);}cuerpo.append(tr);}
  if(!filas.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.textContent="No hay empleados activos registrados.";td.style.padding="16px";tr.append(td);cuerpo.append(tr);}
  estado.textContent=`Actualizado ${new Intl.DateTimeFormat("es-MX",{timeZone:zona,hour:"2-digit",minute:"2-digit"}).format(new Date())} · ${asSnap.size} registros de jornada consultados.`;
 } catch(error){console.error("Asistencia de hoy:",error);estado.textContent="No se pudo consultar asistencias. Comprueba conexión, permisos y el índice de Firebase.";}
 finally{cargando=false;}
}
export function iniciarAsistenciaHoy(){$('actualizarAsistenciaHoy')?.addEventListener('click',cargarAsistenciaHoy);}
