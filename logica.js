/* Lógica de "Ahora toca": sin pantalla, para poder probarla aparte.
 * Todo vive en un objeto "estado" que se guarda en el celular (y opcionalmente en Google).
 */
(function (global) {
  'use strict';

  var VERSION = 1;

  function nuevoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function estadoVacio() {
    return { version: VERSION, listas: [], listaActual: null, respaldo: { url: '', clave: '', ultimo: null } };
  }

  function nuevaLista(estado, nombre) {
    var lista = { id: nuevoId(), nombre: nombre, categorias: [], items: [], historial: [], seq: 0 };
    estado.listas.push(lista);
    estado.listaActual = lista.id;
    return lista;
  }

  function nuevaCategoria(lista, datos) {
    var cat = {
      id: nuevoId(),
      nombre: datos.nombre,
      activos: Math.max(1, Number(datos.activos) || 1),
      modo: datos.modo === 'prioridad' ? 'prioridad' : 'aleatorio',
      rotarTipos: !!datos.rotarTipos,
      tipos: (datos.tipos || []).filter(Boolean)
    };
    lista.categorias.push(cat);
    return cat;
  }

  function nuevoItem(lista, datos) {
    lista.seq += 1;
    var item = {
      id: nuevoId(),
      nombre: String(datos.nombre || '').trim(),
      categoria: datos.categoria,
      estado: datos.estado || 'pendiente',
      prioridad: datos.prioridad === '' || datos.prioridad == null ? null : Number(datos.prioridad),
      tipo: datos.tipo || '',
      cantidad: datos.cantidad === '' || datos.cantidad == null ? null : Number(datos.cantidad),
      hechas: datos.hechas === '' || datos.hechas == null ? null : Number(datos.hechas),
      notas: datos.notas || '',
      orden: lista.seq,
      terminadoEl: null
    };
    if (item.cantidad != null && item.hechas == null) item.hechas = 0;
    lista.items.push(item);
    return item;
  }

  function buscar(lista, id) {
    for (var i = 0; i < lista.items.length; i++) if (lista.items[i].id === id) return lista.items[i];
    return null;
  }

  function cat(lista, id) {
    for (var i = 0; i < lista.categorias.length; i++) if (lista.categorias[i].id === id) return lista.categorias[i];
    return null;
  }

  function de(lista, catId, est) {
    return lista.items.filter(function (it) { return it.categoria === catId && it.estado === est; });
  }

  /** Con rotación: el tipo con menos terminados que todavía tenga pendientes (empate: el orden de la lista de tipos). */
  function turno(lista, c) {
    if (!c.rotarTipos || !c.tipos.length) return null;
    var mejor = null, menor = Infinity;
    c.tipos.forEach(function (t) {
      var quedan = de(lista, c.id, 'pendiente').some(function (it) { return it.tipo === t; });
      if (!quedan) return;
      var hechos = de(lista, c.id, 'terminado').filter(function (it) { return it.tipo === t; }).length;
      if (hechos < menor) { menor = hechos; mejor = t; }
    });
    return mejor;
  }

  /** Elige el siguiente de una categoría. "azar" es una función que da un número entre 0 y 1. */
  function elegir(lista, c, excluir, azar) {
    var t = turno(lista, c);
    var cand = de(lista, c.id, 'pendiente').filter(function (it) {
      return (!excluir || excluir.indexOf(it.id) < 0) && (!t || it.tipo === t);
    });
    if (!cand.length && t) {
      // Si lo único que quedaba de ese tipo era lo excluido, se toma cualquiera.
      cand = de(lista, c.id, 'pendiente').filter(function (it) { return !excluir || excluir.indexOf(it.id) < 0; });
    }
    if (!cand.length) return null;
    if (c.modo === 'aleatorio') return cand[Math.floor((azar || Math.random)() * cand.length)];
    cand.sort(function (a, b) {
      var pa = a.prioridad == null ? Infinity : a.prioridad;
      var pb = b.prioridad == null ? Infinity : b.prioridad;
      return pa - pb || a.orden - b.orden;
    });
    return cand[0];
  }

  /** Llena los puestos libres de todas las categorías. Devuelve los que pasaron a activos. */
  function llenar(lista, azar, excluir) {
    var nuevos = [];
    lista.categorias.forEach(function (c) {
      while (de(lista, c.id, 'activo').length < c.activos) {
        var it = elegir(lista, c, excluir, azar);
        if (!it) break;
        it.estado = 'activo';
        nuevos.push(it);
      }
    });
    return nuevos;
  }

  function anotar(lista, tipo, item, extra) {
    lista.historial.unshift(Object.assign({ fecha: new Date().toISOString(), tipo: tipo, item: item.nombre }, extra || {}));
    if (lista.historial.length > 500) lista.historial.length = 500;
  }

  /** Terminar. Si "aCategoria" viene, pasa a esa categoría como pendiente (al final de la cola). */
  function terminar(lista, id, aCategoria, azar) {
    var it = buscar(lista, id);
    if (!it) throw new Error('No encontré ese proyecto.');
    if (aCategoria && aCategoria !== it.categoria) {
      var desde = cat(lista, it.categoria), hasta = cat(lista, aCategoria);
      if (!hasta) throw new Error('Esa categoría no existe.');
      it.categoria = aCategoria;
      it.estado = 'pendiente';
      if (it.cantidad != null) it.hechas = 0;
      if (hasta.rotarTipos && hasta.tipos.length && hasta.tipos.indexOf(it.tipo) < 0) it.tipo = hasta.tipos[0];
      lista.seq += 1;
      it.orden = lista.seq;
      anotar(lista, 'movido', it, { de: desde ? desde.nombre : '', a: hasta.nombre });
    } else {
      it.estado = 'terminado';
      it.terminadoEl = new Date().toISOString();
      if (it.cantidad != null) it.hechas = it.cantidad;
      anotar(lista, 'terminado', it);
    }
    return llenar(lista, azar);
  }

  /** Cambiar un activo: exige motivo y lo deja en el historial. */
  function cambiar(lista, id, motivo, azar) {
    motivo = String(motivo || '').trim();
    if (motivo.length < 5) throw new Error('Escribe el motivo (al menos unas palabras).');
    var it = buscar(lista, id);
    if (!it || it.estado !== 'activo') throw new Error('Ese proyecto no está activo.');
    it.estado = 'pendiente';
    anotar(lista, 'cambio', it, { motivo: motivo });
    return llenar(lista, azar, [it.id]);
  }

  function sumarHecha(lista, id) {
    var it = buscar(lista, id);
    if (!it || it.cantidad == null) return;
    it.hechas = Math.min(it.cantidad, (it.hechas || 0) + 1);
  }

  function cambiosDelMes(lista) {
    var ahora = new Date();
    return lista.historial.filter(function (h) {
      var f = new Date(h.fecha);
      return h.tipo === 'cambio' && f.getMonth() === ahora.getMonth() && f.getFullYear() === ahora.getFullYear();
    }).length;
  }

  /* ---------- Importar CSV (la planilla de proyectos) ---------- */

  function leerCSV(texto) {
    var filas = [], fila = [], campo = '', comillas = false;
    texto = texto.replace(/^\uFEFF/, '');
    var primera = texto.split('\n')[0];
    var sep = primera.indexOf(';') >= 0 && primera.indexOf(',') < 0 ? ';' : ',';
    for (var i = 0; i < texto.length; i++) {
      var ch = texto[i];
      if (comillas) {
        if (ch === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
        else campo += ch;
      } else if (ch === '"') comillas = true;
      else if (ch === sep) { fila.push(campo); campo = ''; }
      else if (ch === '\n') { fila.push(campo); filas.push(fila); fila = []; campo = ''; }
      else if (ch !== '\r') campo += ch;
    }
    if (campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
    return filas.filter(function (f) { return f.some(function (c) { return c.trim() !== ''; }); });
  }

  var ESTADOS = { activo: 'activo', pendiente: 'pendiente', terminado: 'terminado', 'en pausa': 'pausa', pausa: 'pausa' };

  /** Crea una lista nueva desde un CSV con columnas Proyecto, Estado, Puesto/Categoría, Prioridad, Tipo, Cantidad, Hechas, Notas. */
  function importarCSV(estado, texto, nombreLista) {
    var filas = leerCSV(texto);
    if (filas.length < 2) throw new Error('El archivo no tiene filas.');
    var enc = filas[0].map(function (h) { return repararTexto(h.trim()).toLowerCase(); });
    function col() {
      for (var i = 0; i < arguments.length; i++) { var k = enc.indexOf(arguments[i]); if (k >= 0) return k; }
      return -1;
    }
    var cN = col('proyecto', 'nombre'), cE = col('estado'), cC = col('puesto', 'categoría', 'categoria'),
        cP = col('prioridad'), cT = col('tipo'), cQ = col('cantidad'), cH = col('hechas'), cNo = col('notas');
    if (cN < 0 || cC < 0) throw new Error('Faltan las columnas Proyecto y Puesto (o Categoría).');

    var lista = nuevaLista(estado, nombreLista || 'Mi lista');
    var porNombre = {}, saltadas = 0;
    filas.slice(1).forEach(function (f) {
      var v = function (k) { return k < 0 ? '' : repararTexto(String(f[k] || '').trim()); };
      var nombre = v(cN), catNombre = v(cC);
      if (!nombre) return;
      if (!catNombre) { saltadas++; return; }
      if (!porNombre[catNombre]) porNombre[catNombre] = nuevaCategoria(lista, { nombre: catNombre, activos: 1, modo: 'aleatorio' });
      var c = porNombre[catNombre];
      var tipo = v(cT);
      if (tipo && c.tipos.indexOf(tipo) < 0) c.tipos.push(tipo);
      nuevoItem(lista, {
        nombre: nombre, categoria: c.id,
        estado: ESTADOS[v(cE).toLowerCase()] || 'pendiente',
        prioridad: v(cP), tipo: tipo, cantidad: v(cQ), hechas: v(cH), notas: v(cNo)
      });
    });
    // Orden de rotación conocido para tus tipos; los demás quedan en el orden en que aparecieron.
    var preferido = ['Juego', 'Vitrina', 'Por gusto'];
    lista.categorias.forEach(function (c) {
      c.tipos.sort(function (a, b) {
        var ia = preferido.indexOf(a), ib = preferido.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      c.rotarTipos = c.tipos.length > 1;
    });
    return { lista: lista, saltadas: saltadas };
  }

  /* ---------- Arreglar acentos rotos (UTF-8 leído como Windows-1252, p. ej. "TermÃ­nalo") ---------- */

  var CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
    0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
    0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A,
    0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };

  function repararTexto(s) {
    if (typeof s !== 'string' || !/[ÃÂ]/.test(s)) return s;
    var bytes = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 256) bytes.push(c);
      else if (CP1252[c]) bytes.push(CP1252[c]);
      else return s; // no es el error típico: se deja tal cual
    }
    try {
      var bueno = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
      return bueno;
    } catch (e) { return s; }
  }

  function repararTodo(obj) {
    if (Array.isArray(obj)) { for (var i = 0; i < obj.length; i++) obj[i] = repararTodo(obj[i]); return obj; }
    if (obj && typeof obj === 'object') { Object.keys(obj).forEach(function (k) { obj[k] = repararTodo(obj[k]); }); return obj; }
    return repararTexto(obj);
  }

  /** Revisa un respaldo antes de aceptarlo. */
  function validar(obj) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.listas)) throw new Error('Ese archivo no es un respaldo de esta app.');
    obj.listas.forEach(function (l) {
      if (!Array.isArray(l.categorias) || !Array.isArray(l.items)) throw new Error('Respaldo dañado.');
      if (!Array.isArray(l.historial)) l.historial = [];
      if (typeof l.seq !== 'number') l.seq = l.items.length;
    });
    obj.respaldo = obj.respaldo || { url: '', clave: '', ultimo: null };
    var clave = obj.respaldo.clave;
    repararTodo(obj);
    obj.respaldo.clave = clave;
    return obj;
  }

  global.Logica = {
    estadoVacio: estadoVacio, nuevaLista: nuevaLista, nuevaCategoria: nuevaCategoria, nuevoItem: nuevoItem,
    buscar: buscar, cat: cat, de: de, turno: turno, elegir: elegir, llenar: llenar, terminar: terminar,
    cambiar: cambiar, sumarHecha: sumarHecha, cambiosDelMes: cambiosDelMes, leerCSV: leerCSV,
    importarCSV: importarCSV, validar: validar, nuevoId: nuevoId, repararTexto: repararTexto
  };
})(typeof window !== 'undefined' ? window : globalThis);
