// Lógica compartida entre la tienda y el panel.
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const plata = n => '$ ' + Math.round(+n || 0).toLocaleString('es-AR');
export const plano = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const TALLES = ['XS','S','M','L','XL','XXL','XXXL'];
export const ordenTalle = (a, b) => {
  const i = TALLES.indexOf(a), j = TALLES.indexOf(b);
  if (i >= 0 && j >= 0) return i - j;
  return String(a).localeCompare(String(b), 'es', { numeric: true });
};
const titulo = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const limpiaTalle = t => { const s = String(t ?? '').trim(); if (!s || s === '-') return ''; return /^(xs|s|m|l|xl|xxl|xxxl)$/i.test(s) ? s.toUpperCase() : titulo(s.toLowerCase()); };
const limpiaColor = c => { const s = String(c ?? '').trim(); return !s || s === '-' ? '' : titulo(s.toLowerCase()); };
function nombreLindo(p) {
  let s = p.trim().replace(/\s+/g, ' ').replace(/^zapa /i, 'Zapatillas ').replace(/^reme /i, 'Remera ').replace(/^doc\. media$/i, 'Medias (docena)');
  return titulo(s);
}
function categoria(clave, cat) {
  if (cat) return cat === 'Zapatilas' ? 'Zapatillas' : cat;
  if (/bermuda/.test(clave)) return 'Bermudas';
  if (/remera/.test(clave)) return 'Remeras';
  if (/vans|zapa/.test(clave)) return 'Zapatillas';
  return 'Otros';
}
export const idDe = clave => plano(clave).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function datosVariante(i) {
  const modelo = String(i.modelo ?? '').trim().replace(/\s+/g, ' ');
  // Cada modelo / diseño es un producto aparte en la tienda, con sus fotos.
  const id = idDe(plano(i.producto)) + (idDe(modelo) ? '--' + idDe(modelo) : '');
  let talle = limpiaTalle(i.talle), color = limpiaColor(i.color);
  // Algunas filas tienen talle y color cruzados (ej. talle "negro", color "L").
  if (/^[a-záéíóú -]{3,}$/i.test(talle) && /^(XS|S|M|L|XL|XXL|XXXL|\d{1,2})$/i.test(color)) [talle, color] = [color.toUpperCase(), talle];
  return { id, talle, color, modelo };
}
// Convierte el archivo exportado de la app en productos públicos (sin costos ni clientes).
export function catalogoDesdeExport(d) {
  if (!Array.isArray(d.items)) throw new Error('El archivo no tiene productos');
  const g = {};
  for (const i of d.items) {
    if (i.vendido !== false) continue;
    const clave = plano(i.producto), { id, talle, color, modelo } = datosVariante(i);
    const p = g[id] ||= { id, nombre: nombreLindo(i.producto) + (idDe(modelo) ? ' – ' + titulo(modelo) : ''), categoria: categoria(clave, d.catMap?.[clave]), categoriaApp: d.catMap?.[clave] ? categoria(clave, d.catMap[clave]) : '', variantes: [] };
    const precio = +i.venta || 0;
    const v = p.variantes.find(x => x.talle === talle && x.color === color && x.precio === precio);
    if (v) v.cant++; else p.variantes.push({ talle, color, precio, cant: 1 });
  }
  return Object.values(g);
}
export const disponibles = p => (p.variantes || []).filter(v => v.cant > 0);
export const precioNormal = (p, v) => +p.precioFijo || +v?.precio || 0;
export const precioDe = (p, v) => +p.oferta || precioNormal(p, v);
export const enOferta = p => +p.oferta > 0 && disponibles(p).some(v => precioNormal(p, v) > +p.oferta);
export const seccionesDe = p => [...(enOferta(p) ? ['Ofertas'] : []), ...String(p.secciones || '').split(',').map(x => x.trim()).filter(x => x && plano(x) !== 'ofertas')];
export const precioDesde = p => { const l = disponibles(p).map(v => precioDe(p, v)).filter(Boolean); return l.length ? Math.min(...l) : 0; };
export const enTienda = p => !p.oculto && disponibles(p).some(v => precioDe(p, v) > 0);

// Hombre, mujer o unisex. Manda lo elegido en el panel; si no, el calzado es unisex
// y el resto sale según la cuenta de la app que tiene el stock.
export const generoDe = p => p.genero || generoAutomatico(p);
export const generoAutomatico = p => /zapa|calzad|ojota|crocs|unisex/i.test(`${p.categoria} ${p.nombre}`) ? 'unisex' : p.generoAuto || 'unisex';
