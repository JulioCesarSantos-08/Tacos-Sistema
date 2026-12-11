
import { db, auth } from "../firebase.js";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

const CLOUD_NAME = "qukvqqpy";
const UPLOAD_PRESET = "tacos_orientales_productos";
const CARPETA = "tacos-orientales/productos";
const TAMANO_MAXIMO = 5 * 1024 * 1024;

const $ = id => document.getElementById(id);
const moneda = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN"
});

let productos = [];
let iniciado = false;
let editando = null;
let guardando = false;

function escapar(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caracter]);
}

function notificar(mensaje, error = false) {
  const aviso = $("avisoProductos");

  if (!aviso) return;

  aviso.textContent = mensaje;
  aviso.style.color = error ? "#b42318" : "#08783a";
  aviso.hidden = false;
}

function prepararInterfaz() {
  const contenedor = $("contenidoProductos");

  if (!contenedor) return;

  contenedor.innerHTML = `
    <div style="display:grid;gap:18px">
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <input id="buscarProducto" type="search"
          placeholder="Buscar producto o categoría"
          style="flex:1;min-width:200px;padding:13px;border:1px solid #d6e1d8;border-radius:10px">
        <select id="filtroProducto"
          style="padding:13px;border:1px solid #d6e1d8;border-radius:10px">
          <option value="todos">Todos</option>
          <option value="disponibles">Disponibles</option>
          <option value="agotados">Agotados</option>
        </select>
      </div>
      <p id="avisoProductos" hidden></p>
      <div id="listaProductos">Cargando productos...</div>
    </div>
    <div id="modalProductoCatalogo" hidden
      style="position:fixed;inset:0;background:#0009;z-index:9999;overflow:auto;padding:16px">
      <div style="background:#fff;max-width:480px;margin:3vh auto;padding:24px;border-radius:18px">
        <h2 id="tituloFormularioProducto">Nuevo producto</h2>
        <form id="formProductoCatalogo" style="display:grid;gap:14px;margin-top:18px">
          <label>Nombre del producto
            <input id="nombreProducto" required maxlength="100"
              style="display:block;width:100%;padding:12px;margin-top:6px">
          </label>
          <label>Categoría
            <input id="categoriaProducto" required maxlength="60"
              list="categoriasProductos"
              style="display:block;width:100%;padding:12px;margin-top:6px">
            <datalist id="categoriasProductos">
              <option value="Tacos">
              <option value="Gringas">
              <option value="Tortas">
              <option value="Quesadillas">
              <option value="Bebidas">
              <option value="Extras">
              <option value="Otros">
            </datalist>
          </label>
          <label>Precio en pesos
            <input id="precioProducto" type="number" min="0" max="999999"
              step="0.01" required
              style="display:block;width:100%;padding:12px;margin-top:6px">
          </label>
          <label>Descripción u observaciones
            <textarea id="descripcionProducto" maxlength="300" rows="3"
              style="display:block;width:100%;padding:12px;margin-top:6px"></textarea>
          </label>
          <label>Fotografía del producto
            <input id="imagenProducto" type="file" accept="image/jpeg,image/png,image/webp"
              style="display:block;width:100%;margin-top:8px">
          </label>
          <div id="contenedorVistaPrevia" hidden
            style="border:1px solid #dce5dd;border-radius:12px;padding:10px;text-align:center">
            <img id="vistaPreviaProducto" alt="Vista previa del producto"
              style="width:100%;max-height:220px;object-fit:contain;border-radius:9px">
          </div>
          <label style="display:flex;align-items:center;gap:8px">
            <input id="disponibleProducto" type="checkbox" checked>
            Disponible para pedidos
          </label>
          <p id="estadoCargaImagen" role="status"
            style="font-size:13px;color:#08783a" hidden></p>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button type="button" id="cancelarProducto"
              style="padding:12px;border-radius:9px">Cancelar</button>
            <button type="submit" id="guardarProductoCatalogo"
              style="padding:12px;border-radius:9px;background:#087c39;color:white;border:0">
              Guardar producto
            </button>
          </div>
        </form>
      </div>
    </div>
  `;

  document.body.appendChild($("modalProductoCatalogo"));
  $("buscarProducto").addEventListener("input", renderizar);
  $("filtroProducto").addEventListener("change", renderizar);
  $("formProductoCatalogo").addEventListener("submit", guardar);
  $("cancelarProducto").addEventListener("click", cerrarFormulario);
  $("imagenProducto").addEventListener("change", mostrarVistaPrevia);

  $("modalProductoCatalogo").addEventListener("click", evento => {
    if (evento.target.id === "modalProductoCatalogo") cerrarFormulario();
  });

  $("botonNuevoProducto").disabled = false;
  $("botonNuevoProducto").addEventListener("click", () => abrirFormulario());

  $("listaProductos").addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-producto]");
    if (!boton) return;

    const producto = productos.find(item => item.id === boton.dataset.producto);
    if (!producto) return;

    if (boton.dataset.accion === "editar") {
      abrirFormulario(producto);
    }

    if (boton.dataset.accion === "estado") {
      await cambiarDisponibilidad(producto);
    }
  });
}

function actualizarVistaPrevia(url) {
  const contenedor = $("contenedorVistaPrevia");
  const imagen = $("vistaPreviaProducto");

  if (!contenedor || !imagen) return;

  if (!url) {
    imagen.removeAttribute("src");
    contenedor.hidden = true;
    return;
  }

  imagen.src = url;
  contenedor.hidden = false;
}

function mostrarVistaPrevia() {
  const archivo = $("imagenProducto").files[0];

  if (!archivo) {
    const producto = productos.find(item => item.id === editando);
    actualizarVistaPrevia(producto?.imagenUrl || "");
    return;
  }

  if (!validarImagen(archivo)) {
    $("imagenProducto").value = "";
    return;
  }

  const lector = new FileReader();

  lector.onload = () => {
    actualizarVistaPrevia(lector.result);
  };

  lector.readAsDataURL(archivo);
}

function validarImagen(archivo) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type)) {
    notificar("La fotografía debe ser JPG, PNG o WEBP.", true);
    return false;
  }

  if (archivo.size > TAMANO_MAXIMO) {
    notificar("La fotografía no puede superar los 5 MB.", true);
    return false;
  }

  return true;
}

function abrirFormulario(producto = null) {
  editando = producto?.id || null;

  $("formProductoCatalogo").reset();
  $("tituloFormularioProducto").textContent =
    producto ? "Editar producto" : "Nuevo producto";

  $("nombreProducto").value = producto?.nombre || "";
  $("categoriaProducto").value = producto?.categoria || "";
  $("precioProducto").value = producto?.precio ?? "";
  $("descripcionProducto").value = producto?.descripcion || "";
  $("disponibleProducto").checked = producto?.disponible !== false;
  $("estadoCargaImagen").hidden = true;

  actualizarVistaPrevia(producto?.imagenUrl || "");

  $("modalProductoCatalogo").hidden = false;
  $("nombreProducto").focus();
}

function cerrarFormulario() {
  if (guardando) return;

  $("modalProductoCatalogo").hidden = true;
  editando = null;
}

function renderizar() {
  const lista = $("listaProductos");
  if (!lista) return;

  const busqueda = $("buscarProducto").value.trim().toLowerCase();
  const filtro = $("filtroProducto").value;

  const resultados = productos.filter(producto => {
    const coincide = `${producto.nombre} ${producto.categoria}`
      .toLowerCase().includes(busqueda);

    const estado = filtro === "todos" ||
      (filtro === "disponibles" && producto.disponible !== false) ||
      (filtro === "agotados" && producto.disponible === false);

    return coincide && estado;
  });

  if (!resultados.length) {
    lista.innerHTML = `
      <div style="padding:35px;text-align:center;border:1px solid #dce5dd;border-radius:14px">
        No hay productos que coincidan con la búsqueda.
      </div>
    `;
    return;
  }

  lista.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px">
      ${resultados.map(producto => `
        <article style="background:white;border:1px solid #dce5dd;border-radius:14px;overflow:hidden;display:grid;align-content:start">
          ${producto.imagenUrl ? `
            <img src="${escapar(producto.imagenUrl)}"
              alt="${escapar(producto.nombre)}"
              loading="lazy"
              style="width:100%;height:180px;object-fit:cover">
          ` : `
            <div style="height:140px;background:#f0f5f0;display:grid;place-items:center;color:#64806d">
              Sin fotografía
            </div>
          `}
          <div style="padding:18px;display:grid;gap:12px">
            <div>
              <small style="color:#62806b">${escapar(producto.categoria)}</small>
              <h3 style="margin:6px 0">${escapar(producto.nombre)}</h3>
              <p style="font-size:13px;color:#64736a">${escapar(producto.descripcion)}</p>
            </div>
            <strong style="font-size:23px;color:#123d25">${moneda.format(producto.precio)}</strong>
            <span style="font-size:12px;color:${producto.disponible === false ? "#b42318" : "#08783a"}">
              ${producto.disponible === false ? "Agotado" : "Disponible"}
            </span>
            <div style="display:flex;gap:8px">
              <button type="button" data-accion="editar" data-producto="${escapar(producto.id)}"
                style="flex:1;padding:10px;border:1px solid #ccd9cf;border-radius:8px">
                Editar
              </button>
              <button type="button" data-accion="estado" data-producto="${escapar(producto.id)}"
                style="flex:1;padding:10px;border:1px solid #ccd9cf;border-radius:8px">
                ${producto.disponible === false ? "Activar" : "Agotar"}
              </button>
            </div>
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

async function cargarProductos() {
  const lista = $("listaProductos");
  if (lista) lista.textContent = "Consultando catálogo...";

  try {
    const resultado = await getDocs(collection(db, "productos"));

    productos = resultado.docs.map(documento => ({
      ...documento.data(),
      id: documento.id
    }));

    productos.sort((a, b) =>
      `${a.categoria} ${a.nombre}`.localeCompare(
        `${b.categoria} ${b.nombre}`, "es-MX"
      )
    );

    renderizar();
  } catch (error) {
    console.error("Error al consultar productos:", error);
    if (lista) lista.textContent = "No fue posible cargar el catálogo.";
    notificar(`Error al cargar: ${error.message}`, true);
  }
}

async function subirImagenCloudinary(archivo) {
  const formulario = new FormData();

  formulario.append("file", archivo);
  formulario.append("upload_preset", UPLOAD_PRESET);

  const respuesta = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    {
      method: "POST",
      body: formulario
    }
  );

  const resultado = await respuesta.json();

  if (!respuesta.ok || !resultado.secure_url) {
    throw new Error(
      resultado.error?.message ||
      "Cloudinary no pudo guardar la fotografía."
    );
  }

  return {
    imagenUrl: resultado.secure_url,
    imagenPublicId: resultado.public_id
  };
}

async function guardar(evento) {
  evento.preventDefault();

  if (guardando) return;

  const nombre = $("nombreProducto").value.trim();
  const categoria = $("categoriaProducto").value.trim();
  const precio = Number($("precioProducto").value);
  const descripcion = $("descripcionProducto").value.trim();
  const disponible = $("disponibleProducto").checked;
  const archivo = $("imagenProducto").files[0];

  if (!nombre || !categoria || !Number.isFinite(precio) || precio < 0) {
    notificar("Revisa el nombre, categoría y precio.", true);
    return;
  }

  if (archivo && !validarImagen(archivo)) return;

  if (!auth.currentUser) {
    notificar("Tu sesión ha expirado. Inicia sesión nuevamente.", true);
    return;
  }

  const boton = $("guardarProductoCatalogo");
  const estado = $("estadoCargaImagen");

  guardando = true;
  boton.disabled = true;
  $("cancelarProducto").disabled = true;
  boton.textContent = "Guardando...";

  try {
    const productoAnterior = productos.find(item => item.id === editando);

    let imagenUrl = productoAnterior?.imagenUrl || "";
    let imagenPublicId = productoAnterior?.imagenPublicId || "";

    if (archivo) {
      estado.textContent = "Subiendo fotografía a Cloudinary...";
      estado.hidden = false;

      const imagen = await subirImagenCloudinary(archivo);
      imagenUrl = imagen.imagenUrl;
      imagenPublicId = imagen.imagenPublicId;
    }

    estado.textContent = "Guardando información del producto...";
    estado.hidden = false;

    const datos = {
      nombre,
      categoria,
      precio,
      descripcion,
      disponible,
      imagenUrl,
      imagenPublicId,
      actualizadoEn: serverTimestamp(),
      actualizadoPor: auth.currentUser.uid
    };

    if (editando) {
      await updateDoc(doc(db, "productos", editando), datos);
    } else {
      await addDoc(collection(db, "productos"), {
        ...datos,
        creadoEn: serverTimestamp(),
        creadoPor: auth.currentUser.uid
      });
    }

    $("modalProductoCatalogo").hidden = true;
    editando = null;

    await cargarProductos();
    notificar("Producto y fotografía guardados correctamente.");
  } catch (error) {
    console.error("Error al guardar producto:", error);
    notificar(`No se pudo guardar: ${error.message}`, true);
  } finally {
    guardando = false;
    boton.disabled = false;
    $("cancelarProducto").disabled = false;
    boton.textContent = "Guardar producto";
    estado.hidden = true;
  }
}

async function cambiarDisponibilidad(producto) {
  try {
    if (!auth.currentUser) {
      throw new Error("Debes iniciar sesión nuevamente.");
    }

    await updateDoc(doc(db, "productos", producto.id), {
      disponible: producto.disponible === false,
      actualizadoEn: serverTimestamp(),
      actualizadoPor: auth.currentUser.uid
    });

    await cargarProductos();
    notificar("Disponibilidad actualizada.");
  } catch (error) {
    console.error(error);
    notificar(`No se pudo actualizar: ${error.message}`, true);
  }
}

function inicializarProductos() {
  if (iniciado) return;
  if (!$("contenidoProductos")) return;

  iniciado = true;
  prepararInterfaz();
  cargarProductos();
}

export { inicializarProductos, cargarProductos };
