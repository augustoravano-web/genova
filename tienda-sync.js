// Conecta la app con la tienda online (proyecto genova-tienda).
// Junta el stock de todas las cuentas de la app.
// A la tienda solo viajan nombre, categoría, talle, color, precio y cantidad.
import { catalogoDesdeExport, datosVariante } from './tienda-comun.js';
const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
const CONFIG = {
  apiKey: 'AIzaSyCQ6oaqbQKUX0i7oKwqZmHTL4qyLWxxk4Y',
  authDomain: 'genova-tienda.firebaseapp.com',
  projectId: 'genova-tienda',
  appId: '1:211393404841:web:18e88a35e364e54d8daeb8'
};
const DUENO = 'augustoravano@gmail.com';

const [A, Au, F] = await Promise.all(['app', 'auth', 'firestore'].map(m => import(`${V}firebase-${m}.js`)));
const app = A.initializeApp(CONFIG, 'tienda');
const auth = Au.getAuth(app);
const db = F.getFirestore(app);

let prods = null, pagados = null, reloj = null, corriendo = false, otraVez = false, bajas = [];

const boton = document.createElement('button');
boton.type = 'button';
boton.id = 'btienda';
boton.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:34;padding:10px 14px;border-radius:999px;border:0;background:#2D6A4F;color:#fff;font:600 13px system-ui;box-shadow:0 4px 14px #0005;cursor:pointer';
boton.hidden = true;
document.body.appendChild(boton);
const estado = (texto, mal) => { boton.textContent = texto; boton.style.background = mal ? '#9B2C2C' : '#2D6A4F'; };

boton.onclick = async () => {
  if (auth.currentUser) return programar(0);
  const correo = prompt('Tu correo para la tienda:', window.GenovaApp?.esDueno() ? DUENO : '');
  if (!correo) return;
  const clave = prompt('Tu contraseña de la tienda:');
  if (!clave) return;
  try { await Au.signInWithEmailAndPassword(auth, correo.trim().toLowerCase(), clave); }
  catch (e) { alert('No pude entrar a la tienda. Revisá la contraseña y la conexión.'); }
};

Au.onAuthStateChanged(auth, u => {
  bajas.forEach(b => b()); bajas = []; prods = pagados = null;
  if (!u) { estado('Conectar tienda'); mostrar(); return; }
  estado('Tienda: actualizando…');
  const error = e => { console.error(e); estado('Tienda: error, tocá para reintentar', true); };
  bajas.push(F.onSnapshot(F.collection(db, 'productos'), r => { prods = new Map(r.docs.map(d => [d.id, d.data()])); programar(); }, error));
  bajas.push(F.onSnapshot(F.query(F.collection(db, 'pedidos'), F.where('estado', '==', 'pagado')), r => { pagados = r.docs.map(d => ({ ...d.data(), ref: d.ref })); programar(); }, error));
});

// El botón aparece cuando ya se cargaron todas las cuentas.
function mostrar() { boton.hidden = !window.GenovaApp?.listo(); }
function programar(ms = 1500) { mostrar(); clearTimeout(reloj); reloj = setTimeout(sincronizar, ms); }
window.addEventListener('genova:cambio', () => programar());
programar();

const firma = l => (l || []).filter(v => v.cant > 0).map(v => [v.talle, v.color, v.precio, v.cant].join('|')).sort().join(';');

// 1) Anota en la app las ventas pagadas en la tienda. Es seguro repetirlo.
// Solo desde el dueño, que puede escribir en todas las cuentas. Descuenta primero de la cuenta principal.
function anotarVentas(datos) {
  const hechas = [], faltantes = [], cambiadas = new Set();
  for (const ped of pagados.filter(p => !p.cargado)) {
    const codigo = String(ped.codigo);
    if (!datos.items.some(i => i.pedido === codigo)) {
      const hoy = new Date(), fecha = [hoy.getFullYear(), hoy.getMonth() + 1, hoy.getDate()].map(n => String(n).padStart(2, '0')).join('-');
      let n = 0;
      const porCuenta = new Map();
      for (const l of ped.items || []) {
        let pide = Math.max(0, Math.floor(+l.cant || 0));
        for (const c of datos.cuentas) {
          const libres = c.items.filter(i => coincide(i, l))
            .sort((a, b) => String(a.fechaIngreso || '').localeCompare(String(b.fechaIngreso || '')) || a.id - b.id);
          for (const it of libres.slice(0, pide)) {
            Object.assign(it, { vendido: true, fechaVenta: fecha, cliente: ped.nombre || null, pagado: true, venta: +l.precio || 0, ganancia: (+l.precio || 0) - (+it.costo || 0), ventaTs: Date.now() + n++, pedido: codigo });
            cambiadas.add(c.id);
            if (!porCuenta.has(c)) porCuenta.set(c, []);
            porCuenta.get(c).push(l.nombre);
          }
          pide -= Math.min(pide, libres.length);
        }
        if (pide) faltantes.push(`${l.nombre} (${codigo})`);
      }
      for (const [c, nombres] of porCuenta) c.history.unshift({ ts: new Date().toLocaleString('es-AR'), accion: 'Venta de la tienda', detalle: `${codigo} · ${ped.nombre} (${nombres.join(', ').slice(0, 110)})` });
    }
    hechas.push(ped.ref);
  }
  return { hechas, faltantes, cambiadas: [...cambiadas] };
}
function coincide(i, l) {
  if (i.vendido !== false) return false;
  const v = datosVariante(i);
  return v.id === l.id && v.talle === l.talle && v.color === l.color;
}
// Lo pagado en la tienda que todavía no se anotó en la app no se vuelve a ofrecer.
function descontarPendientes(catalogo, datos) {
  for (const ped of pagados.filter(p => !p.cargado && !datos.items.some(i => i.pedido === String(p.codigo)))) {
    for (const l of ped.items || []) {
      let pide = Math.max(0, Math.floor(+l.cant || 0));
      for (const v of catalogo.find(p => p.id === l.id)?.variantes || []) {
        if (v.talle !== l.talle || v.color !== l.color) continue;
        const saca = Math.min(pide, v.cant);
        v.cant -= saca; pide -= saca;
      }
    }
  }
  return catalogo;
}

// 2) Copia a la tienda el stock actual de la app.
async function subirStock(datos) {
  const nuevos = descontarPendientes(catalogoDesdeExport(datos), datos);
  const viejos = new Map(prods);
  // Lo de la cuenta principal va como hombre, lo de Bianca como mujer; si está en las dos, unisex.
  const generos = new Map();
  for (const c of datos.cuentas) for (const i of c.items) {
    if (i.vendido !== false) continue;
    const id = datosVariante(i).id, g = c.id === 'main' ? 'hombre' : c.id === 'sis' ? 'mujer' : 'unisex';
    generos.set(id, generos.has(id) && generos.get(id) !== g ? 'unisex' : g);
  }
  const lote = F.writeBatch(db);
  let cambios = 0;
  for (const p of nuevos) {
    const antes = viejos.get(p.id);
    viejos.delete(p.id);
    const ref = F.doc(db, 'productos', p.id);
    if (!antes) { lote.set(ref, { nombre: p.nombre, categoria: p.categoria, categoriaApp: p.categoriaApp, generoAuto: generos.get(p.id), variantes: p.variantes, fotos: [], mini: '', descripcion: '', precioFijo: 0, oculto: false }); cambios++; }
    else {
      const c = {};
      if (firma(antes.variantes) !== firma(p.variantes)) c.variantes = p.variantes;
      if (generos.get(p.id) !== antes.generoAuto) c.generoAuto = generos.get(p.id);
      // La categoría elegida en la app se copia cuando cambia allá.
      if (p.categoriaApp && p.categoriaApp !== antes.categoriaApp) Object.assign(c, { categoria: p.categoria, categoriaApp: p.categoriaApp });
      if (Object.keys(c).length) { lote.update(ref, c); cambios++; }
    }
  }
  for (const [id, antes] of viejos) if (firma(antes.variantes)) { lote.update(F.doc(db, 'productos', id), { variantes: [] }); cambios++; }
  if (cambios) await lote.commit();
}

async function sincronizar() {
  mostrar();
  const ga = window.GenovaApp;
  if (!ga?.listo() || !auth.currentUser || !prods || !pagados) return;
  if (corriendo) { otraVez = true; return; }
  const datos = ga.datos();
  if (!datos.items.length) return; // nunca vaciar la tienda por datos sin cargar
  corriendo = true;
  try {
    const { hechas, faltantes, cambiadas } = ga.esDueno() ? anotarVentas(datos) : { hechas: [], faltantes: [], cambiadas: [] };
    if (cambiadas.length) await ga.guardar(cambiadas); // recién después se marca el pedido como anotado
    await subirStock(ga.datos());
    for (const ref of hechas) await F.updateDoc(ref, { cargado: true });
    if (hechas.length) ga.avisar(`${hechas.length} venta(s) de la tienda anotada(s)`);
    if (faltantes.length) alert('Se vendió en la tienda algo que no tiene stock en la app:\n' + faltantes.join('\n'));
    estado('Tienda al día ✓');
  } catch (e) {
    console.error(e);
    estado('Tienda: error, tocá para reintentar', true);
  } finally {
    corriendo = false;
    if (otraVez) { otraVez = false; programar(); }
  }
}
