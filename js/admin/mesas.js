
import { db, auth } from "../firebase.js";

import {
  collection,
  addDoc,
  doc,
  updateDoc,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.2.1/firebase-firestore.js";

const $ = id => document.getElementById(id);

let iniciado = false;
let cancelarEscucha = null;
let mesas = [];
let procesando = false;

function escapar(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[caracter]);
}

function instalarEstilos() {
  if ($("estilosModuloMesas")) return;

  const estilo = document.createElement("style");
  estilo.id = "estilosModuloMesas";

  estilo.textContent = `
    .mesas-panel {
      display: grid;
      gap: 22px;
    }

    .mesas-barra {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 14px;
    }

    .mesas-estadisticas {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }

    .mesas-estadistica {
      background: #f7faf8;
      border: 1px solid #e0e9e2;
      border-radius: 15px;
      padding: 16px;
    }

    .mesas-estadistica span {
      display: block;
      color: #718176;
      font-size: 12px;
      margin-bottom: 7px;
    }

    .mesas-estadistica strong {
      color: #102b1d;
      font-size: 27px;
      font-weight: 800;
    }

    .mesas-cuadricula {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 15px;
    }

    .mesa-tarjeta {
      min-width: 0;
      border: 1px solid #dce7df;
      border-radius: 17px;
      padding: 18px;
      background: #fff;
      display: flex;
      flex-direction: column;
      gap: 14px;
      transition: border-color .2s, transform .2s;
    }

    .mesa-tarjeta:hover {
      border-color: #8dbda0;
      transform: translateY(-2px);
    }

    .mesa-cabecera {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .mesa-icono {
      width: 42px;
      height: 42px;
      display: grid;
      place-items: center;
      background: #edf7f0;
      color: #168344;
      border-radius: 12px;
      font-size: 23px;
    }

    .mesa-nombre {
      font-size: 18px;
      font-weight: 800;
      color: #11291b;
      overflow-wrap: anywhere;
    }

    .mesa-capacidad {
      font-size: 12px;
      color: #748478;
    }

    .mesa-estado {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      font-weight: 700;
    }

    .mesa-estado::before {
      content: "";
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
    }

    .mesa-disponible .mesa-estado {
      color: #128547;
    }

    .mesa-ocupada .mesa-estado {
      color: #bd7510;
    }

    .mesa-ocupada .mesa-icono {
      background: #fff3dc;
      color: #bc7510;
    }

    .mesa-acciones {
      margin-top: auto;
    }

    .mesa-boton {
      width: 100%;
      border: 0;
      border-radius: 10px;
      background: #008e3c;
      color: white;
      padding: 12px 10px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }

    .mesa-ocupada .mesa-boton {
      background: #173b27;
    }

    .mesa-boton:disabled {
      opacity: .55;
      cursor: wait;
    }

    .mesas-nueva {
      border: 0;
      border-radius: 11px;
      background: #009e42;
      color: white;
      padding: 13px 19px;
      font-weight: 750;
      cursor: pointer;
    }

    .mesas-vacio {
      text-align: center;
      padding: 45px 18px;
      color: #758479;
      border: 1px dashed #cddbd1;
      border-radius: 15px;
    }

    .mesas-aviso {
      font-size: 13px;
      color: #637669;
    }

    .mesas-aviso.error {
      color: #b42318;
    }

    @media (min-width: 1250px) {
      .mesas-cuadricula {
        grid-template-columns: repeat(6, minmax(0, 1fr));
      }
    }

    @media (max-width: 900px) {
      .mesas-cuadricula {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }

    @media (max-width: 600px) {
      .mesas-cuadricula {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }

      .mesa-tarjeta {
        padding: 13px;
        gap: 11px;
      }

      .mesa-nombre {
        font-size: 15px;
      }

      .mesa-icono {
        width: 36px;
        height: 36px;
      }

      .mesas-estadistica {
        padding: 12px;
      }

      .mesas-estadistica strong {
        font-size: 22px;
      }

      .mesas-estadistica span {
        font-size: 10px;
      }
    }
  `;

  document.head.appendChild(estilo);
}

function notificar(mensaje, error = false) {
  const aviso = $("mesasAviso");
  if (!aviso) return;

  aviso.textContent = mensaje;
  aviso.classList.toggle("error", error);
}

function prepararInterfaz() {
  const contenedor = $("contenidoMesas");
  if (!contenedor) return;

  contenedor.innerHTML = `
    <div class="mesas-panel">
      <div class="mesas-barra">
        <div>
          <h2>Distribución del salón</h2>
          <p class="mesas-aviso">
            Control de disponibilidad en tiempo real
          </p>
        </div>

        <button
          type="button"
          class="mesas-nueva"
          id="botonAgregarMesa"
        >
          + Nueva mesa
        </button>
      </div>

      <div class="mesas-estadisticas">
        <div class="mesas-estadistica">
          <span>Total de mesas</span>
          <strong id="mesasTotal">0</strong>
        </div>

        <div class="mesas-estadistica">
          <span>Disponibles</span>
          <strong id="mesasDisponibles">0</strong>
        </div>

        <div class="mesas-estadistica">
          <span>Ocupadas</span>
          <strong id="mesasOcupadasModulo">0</strong>
        </div>
      </div>

      <p class="mesas-aviso" id="mesasAviso" role="status"></p>

      <div class="mesas-cuadricula" id="listaMesas">
        <div class="mesas-vacio">Consultando mesas...</div>
      </div>
    </div>
  `;

  $("botonAgregarMesa").addEventListener("click", agregarMesa);

  $("listaMesas").addEventListener("click", async evento => {
    const boton = evento.target.closest("[data-mesa-estado]");
    if (!boton || procesando) return;

    await cambiarEstadoMesa(boton.dataset.mesaEstado);
  });
}

function renderizarMesas() {
  const contenedor = $("listaMesas");
  if (!contenedor) return;

  const disponibles = mesas.filter(mesa =>
    mesa.estado === "disponible"
  ).length;

  const ocupadas = mesas.filter(mesa =>
    mesa.estado === "ocupada"
  ).length;

  $("mesasTotal").textContent = mesas.length;
  $("mesasDisponibles").textContent = disponibles;
  $("mesasOcupadasModulo").textContent = ocupadas;

  if (!mesas.length) {
    contenedor.innerHTML = `
      <div class="mesas-vacio">
        Todavía no hay mesas registradas.
        Utiliza el botón Nueva mesa para comenzar.
      </div>
    `;
    return;
  }

  contenedor.innerHTML = mesas.map(mesa => {
    const ocupada = mesa.estado === "ocupada";

    return `
      <article class="mesa-tarjeta ${ocupada ? "mesa-ocupada" : "mesa-disponible"}">
        <div class="mesa-cabecera">
          <div class="mesa-icono">▦</div>
          <span class="mesa-estado">
            ${ocupada ? "Ocupada" : "Disponible"}
          </span>
        </div>

        <div>
          <div class="mesa-nombre">${escapar(mesa.nombre)}</div>
          <div class="mesa-capacidad">
            ${Number(mesa.capacidad) || 4} personas
          </div>
        </div>

        <div class="mesa-acciones">
          <button
            type="button"
            class="mesa-boton"
            data-mesa-estado="${escapar(mesa.id)}"
          >
            ${ocupada ? "Liberar mesa" : "Ocupar mesa"}
          </button>
        </div>
      </article>
    `;
  }).join("");
}

async function agregarMesa() {
  if (procesando) return;

  const nombreIngresado = window.prompt(
    "Nombre o número de la nueva mesa:",
    `Mesa ${mesas.length + 1}`
  );

  if (nombreIngresado === null) return;

  const nombre = nombreIngresado.trim();

  if (!nombre || nombre.length > 50) {
    notificar("Ingresa un nombre válido de hasta 50 caracteres.", true);
    return;
  }

  if (mesas.some(mesa =>
    mesa.nombre.toLowerCase() === nombre.toLowerCase()
  )) {
    notificar("Ya existe una mesa con ese nombre.", true);
    return;
  }

  const capacidadIngresada = window.prompt(
    "¿Para cuántas personas es la mesa?",
    "4"
  );

  if (capacidadIngresada === null) return;

  const capacidad = Number(capacidadIngresada);

  if (
    !Number.isInteger(capacidad) ||
    capacidad < 1 ||
    capacidad > 30
  ) {
    notificar("La capacidad debe ser de 1 a 30 personas.", true);
    return;
  }

  procesando = true;

  try {
    if (!auth.currentUser) {
      throw new Error("La sesión ha expirado.");
    }

    await addDoc(collection(db, "mesas"), {
      nombre,
      capacidad,
      estado: "disponible",
      activa: true,
      creadoEn: serverTimestamp(),
      creadoPor: auth.currentUser.uid,
      actualizadoEn: serverTimestamp(),
      actualizadoPor: auth.currentUser.uid
    });

    notificar(`${nombre} registrada correctamente.`);
  } catch (error) {
    console.error("Error al crear mesa:", error);
    notificar(`No se pudo registrar la mesa: ${error.message}`, true);
  } finally {
    procesando = false;
  }
}

async function cambiarEstadoMesa(id) {
  const mesa = mesas.find(item => item.id === id);
  if (!mesa) return;

  const nuevoEstado = mesa.estado === "ocupada"
    ? "disponible"
    : "ocupada";

  if (nuevoEstado === "disponible") {
    const confirmar = window.confirm(
      `¿Confirmas que deseas liberar ${mesa.nombre}?`
    );

    if (!confirmar) return;
  }

  procesando = true;

  try {
    if (!auth.currentUser) {
      throw new Error("La sesión ha expirado.");
    }

    await updateDoc(doc(db, "mesas", id), {
      estado: nuevoEstado,
      actualizadoEn: serverTimestamp(),
      actualizadoPor: auth.currentUser.uid
    });

    notificar(
      `${mesa.nombre} ahora está ${nuevoEstado === "ocupada" ? "ocupada" : "disponible"}.`
    );
  } catch (error) {
    console.error("Error al actualizar mesa:", error);
    notificar(`No se pudo actualizar: ${error.message}`, true);
  } finally {
    procesando = false;
  }
}

function inicializarMesas() {
  if (iniciado) return;

  iniciado = true;

  instalarEstilos();
  prepararInterfaz();

  cancelarEscucha = onSnapshot(
    collection(db, "mesas"),
    resultado => {
      mesas = resultado.docs
        .map(documento => ({
          id: documento.id,
          ...documento.data()
        }))
        .filter(mesa => mesa.activa !== false)
        .sort((a, b) =>
          String(a.nombre || "").localeCompare(
            String(b.nombre || ""),
            "es-MX",
            { numeric: true }
          )
        );

      renderizarMesas();
    },
    error => {
      console.error("Error al escuchar mesas:", error);
      notificar(
        `No fue posible consultar las mesas: ${error.message}`,
        true
      );
    }
  );
}

export {
  inicializarMesas
};
