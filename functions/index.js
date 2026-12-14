const {onDocumentCreated,onDocumentUpdated}=require('firebase-functions/v2/firestore');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {getMessaging}=require('firebase-admin/messaging');
initializeApp();
const db=getFirestore();
const REGION='us-central1';
const BASE=(process.env.PUBLIC_BASE_URL||'https://tacossistema.vercel.app').trim().replace(/\/+$/,'');
const activos=d=>d.activo!==false;
async function destinatarios(roles){const snap=await db.collection('empleados').get();return snap.docs.filter(d=>activos(d.data())&&roles.includes(d.data().rol)).map(d=>d.id)}
async function enviar(ids,titulo,cuerpo,ruta,estacion){const unicos=[...new Set(ids.filter(Boolean))];if(!unicos.length)return;const registros=[];for(let i=0;i<unicos.length;i+=30){const snap=await db.collection('tokensNotificaciones').where('uid','in',unicos.slice(i,i+30)).get();for(const d of snap.docs){const x=d.data();if(!x.token)continue;if(estacion&&x.estacion!==estacion)continue;registros.push({ref:d.ref,token:x.token})}}const vistos=new Set();const elegidos=registros.filter(x=>!vistos.has(x.token)&&vistos.add(x.token));for(let i=0;i<elegidos.length;i+=500){const lote=elegidos.slice(i,i+500);const msg={tokens:lote.map(x=>x.token),notification:{title:titulo,body:cuerpo}};if(BASE&&BASE.startsWith('https://'))msg.webpush={fcmOptions:{link:BASE+'/'+ruta}};const resultado=await getMessaging().sendEachForMulticast(msg);await Promise.all(resultado.responses.map((r,j)=>{if(r.success)return Promise.resolve();const codigo=r.error?.code;if(['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(codigo))return lote[j].ref.delete();console.error('FCM',codigo,r.error?.message);return Promise.resolve()}))}}
async function avisarRoles(roles,titulo,cuerpo,ruta,estacion){await enviar(await destinatarios(roles),titulo,cuerpo,ruta,estacion)}
exports.comandaNueva=onDocumentCreated({document:'comandas/{id}',region:REGION},async e=>{const c=e.data?.data();if(!c)return;const estacion=['cocina1','cocina2'].includes(c.estacion)?c.estacion:null;const etiqueta=estacion==='cocina1'?'Cocina 1':estacion==='cocina2'?'Cocina 2':'Cocina';const detalle=`${c.mesaNombre||'Pedido'} · ${c.folio||''}`;await Promise.all([estacion?avisarRoles(['cocina'],`Nueva comanda · ${etiqueta}`,detalle,'cocina/index.html',estacion):Promise.resolve(),avisarRoles(['admin'],`Nueva comanda · ${etiqueta}`,detalle,'admin/admin.html')])});
exports.comandaLista=onDocumentUpdated({document:'comandas/{id}',region:REGION},async e=>{
  const antes=e.data.before.data(),c=e.data.after.data();
  if(antes.estado===c.estado||c.estado!=='listo')return;
  const recepcion=c.origen==='recepcion';
  const detalle=`${c.mesaNombre||'Pedido'} · ${c.folio||''}`;
  const trabajos=[
    avisarRoles(recepcion?['recepcion']:['mesero'],'Pedido listo',detalle,recepcion?'recepcion/index.html':'meseros/index.html'),
    avisarRoles(['admin'],'Pedido listo',detalle,'admin/admin.html')
  ];
  if(recepcion&&c.pedidoId){
    const pedidoRef=db.doc('pedidosDomicilio/'+c.pedidoId);
    const [pedido,comandas]=await Promise.all([
      pedidoRef.get(),
      db.collection('comandas').where('pedidoId','==',c.pedidoId).get()
    ]);
    const p=pedido.data();
    const todas=comandas.docs.map(d=>d.data());
    if(p?.tipo==='domicilio'&&p.repartidorId&&todas.length>0&&todas.every(x=>['listo','entregado'].includes(x.estado))){
      const reservado=await db.runTransaction(async tx=>{
        const actual=await tx.get(pedidoRef);
        if(!actual.exists||actual.data().avisoListoEnviado===true||actual.data().repartidorId!==p.repartidorId)return false;
        tx.update(pedidoRef,{avisoListoEnviado:true,avisoListoEnviadoEn:require('firebase-admin/firestore').FieldValue.serverTimestamp()});
        return true;
      });
      if(reservado)trabajos.push(enviar([p.repartidorId],'Pedido listo para recoger',`${p.folio||c.folio||''} · Todas las comandas están listas. Pasa a Cocina.`,'repartidores/index.html'));
    }
  }
  await Promise.all(trabajos);
});
exports.pedidoDomicilioNuevo=onDocumentCreated({document:'pedidosDomicilio/{id}',region:REGION},async e=>{const p=e.data?.data();if(p?.tipo!=='domicilio'||!p.repartidorId)return;await enviar([p.repartidorId],'Pedido asignado',`${p.folio||''}: se está preparando. Recógelo en Cocina cuando esté listo.`,'repartidores/index.html')});
exports.pedidoDomicilioAsignado=onDocumentUpdated({document:'pedidosDomicilio/{id}',region:REGION},async e=>{const antes=e.data.before.data(),p=e.data.after.data();if(p.tipo!=='domicilio'||!p.repartidorId||p.repartidorId===antes.repartidorId)return;await enviar([p.repartidorId],'Nuevo pedido asignado',`${p.folio||''}: se está preparando. Recógelo cuando Cocina lo termine.`,'repartidores/index.html')});
