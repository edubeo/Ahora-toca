/* Pantallas de "Ahora toca". La lógica está en logica.js. */
(function () {
  'use strict';
  var L = window.Logica;
  var CLAVE_LOCAL = 'ahoraToca.v1';
  var estado = cargar();
  var vistaActual = 'ahora';
  var temporizadorRespaldo = null;

  /* ---------- Guardar ---------- */

  function cargar() {
    try {
      var txt = localStorage.getItem(CLAVE_LOCAL);
      if (txt) return L.validar(JSON.parse(txt));
    } catch (e) { console.error(e); }
    return L.estadoVacio();
  }

  function guardar() {
    localStorage.setItem(CLAVE_LOCAL, JSON.stringify(estado));
    programarRespaldo();
  }

  function lista() {
    for (var i = 0; i < estado.listas.length; i++) if (estado.listas[i].id === estado.listaActual) return estado.listas[i];
    return estado.listas[0] || null;
  }

  /* ---------- Ayudas de pantalla ---------- */

  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === 'texto') el.textContent = props[k];
      else if (k === 'clase') el.className = props[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), props[k]);
      else el.setAttribute(k, props[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return el;
  }

  function aviso(txt) {
    var a = document.getElementById('aviso');
    a.textContent = txt;
    a.style.display = 'block';
    clearTimeout(aviso.t);
    aviso.t = setTimeout(function () { a.style.display = 'none'; }, 3500);
  }

  function dialogo(contenido) {
    var d = document.getElementById('dialogo');
    d.innerHTML = '';
    d.appendChild(contenido);
    if (!d.open) d.showModal();
    return d;
  }

  function cerrarDialogo() { var d = document.getElementById('dialogo'); if (d.open) d.close(); }

  function hacer(fn) {
    try { fn(); guardar(); pintar(); }
    catch (e) { aviso(e.message); }
  }

  var COLORES = ['#cce3fd', '#fbd6e5', '#caecc8', '#f9dca4', '#e4deff', '#bfeee5'];
  function chipTipo(c, tipo) {
    if (!tipo) return null;
    var i = c ? c.tipos.indexOf(tipo) : -1;
    var chip = h('span', { clase: 'chip', texto: tipo });
    chip.style.background = COLORES[(i < 0 ? 0 : i) % COLORES.length];
    return chip;
  }

  /* ---------- Vista: Ahora toca ---------- */

  function vistaAhora(cont) {
    var l = lista();
    if (!l) return bienvenida(cont);
    var nuevos = L.llenar(l);
    if (nuevos.length) guardar();

    cont.appendChild(h('p', { clase: 'sub', texto: 'Esto es lo que toca. Elige entre estos según el día.' }));
    if (!l.categorias.length) {
      cont.appendChild(h('div', { clase: 'vacio', texto: 'Esta lista no tiene categorías. Créalas en Gestionar.' }));
      return;
    }
    l.categorias.forEach(function (c) {
      var activos = L.de(l, c.id, 'activo');
      if (!activos.length) {
        cont.appendChild(h('div', { clase: 'card' },
          h('div', { clase: 'cat', texto: c.nombre }),
          h('div', { clase: 'meta', texto: 'Nada pendiente en esta categoría.' })));
        return;
      }
      activos.forEach(function (it) {
        var avance = it.cantidad != null ? (it.hechas || 0) + ' de ' + it.cantidad + ' hechas' : '';
        var botones = h('div', { clase: 'botones' });
        if (it.cantidad > 1 && (it.hechas || 0) < it.cantidad) {
          botones.appendChild(h('button', { texto: '+1 hecha', onclick: function () { hacer(function () { L.sumarHecha(l, it.id); }); } }));
        }
        botones.appendChild(h('button', { clase: 'principal', texto: 'Terminado', onclick: function () { preguntarTerminado(l, it); } }));
        botones.appendChild(h('button', { clase: 'link', texto: 'Cambiar', onclick: function () { pedirMotivo(l, it); } }));
        cont.appendChild(h('div', { clase: 'card' },
          h('div', { clase: 'cat', texto: c.nombre }),
          h('div', { clase: 'nombre' }, it.nombre, chipTipo(c, it.tipo)),
          avance ? h('div', { clase: 'meta', texto: avance }) : null,
          it.notas ? h('div', { clase: 'notas', texto: it.notas }) : null,
          botones));
      });
    });
    var n = L.cambiosDelMes(l);
    cont.appendChild(h('p', { clase: 'sub', texto: n === 0 ? 'Este mes no has cambiado ningún activo.' : 'Cambios de activo este mes: ' + n + '.' }));
  }

  function preguntarTerminado(l, it) {
    var botones = h('div', { clase: 'botones' },
      h('button', { clase: 'principal', texto: 'Terminado del todo', onclick: function () {
        cerrarDialogo(); hacer(function () { L.terminar(l, it.id, null); aviso('¡Bien! Ya salió el siguiente.'); });
      } }));
    l.categorias.forEach(function (c) {
      if (c.id === it.categoria) return;
      botones.appendChild(h('button', { texto: 'Pasa a ' + c.nombre, onclick: function () {
        cerrarDialogo(); hacer(function () { L.terminar(l, it.id, c.id); aviso('Pasó a la cola de ' + c.nombre + '.'); });
      } }));
    });
    botones.appendChild(h('button', { texto: 'Cancelar', onclick: cerrarDialogo }));
    dialogo(h('div', null, h('h2', { texto: '¿Qué pasa con «' + it.nombre + '»?' }), botones));
  }

  function pedirMotivo(l, it) {
    var txt = h('textarea', { rows: '3', placeholder: '¿Por qué lo quieres cambiar?' });
    dialogo(h('div', null,
      h('h2', { texto: 'Cambiar «' + it.nombre + '»' }),
      h('p', { clase: 'sub', texto: 'Vuelve a la cola y sale otro. El motivo queda en el historial, para que veas cuánto picoteas.' }),
      txt,
      h('div', { clase: 'botones' },
        h('button', { clase: 'peligro', texto: 'Cambiar igual', onclick: function () {
          try { L.cambiar(l, it.id, txt.value); cerrarDialogo(); guardar(); pintar(); }
          catch (e) { aviso(e.message); }
        } }),
        h('button', { texto: 'Mejor no', onclick: cerrarDialogo }))));
  }

  function bienvenida(cont) {
    cont.appendChild(h('div', { clase: 'card' },
      h('div', { clase: 'nombre', texto: 'Bienvenido' }),
      h('p', { clase: 'sub', texto: 'Crea una lista (por ejemplo Manualidades, Libros o Cosas por hacer), con sus categorías. La app te muestra solo lo que toca en cada una.' }),
      h('div', { clase: 'botones' },
        h('button', { clase: 'principal', texto: 'Crear una lista', onclick: crearLista }),
        h('button', { texto: 'Importar CSV', onclick: function () { elegirArchivo('.csv,text/csv', importarCSV); } }),
        h('button', { texto: 'Restaurar respaldo', onclick: function () { irA('ajustes'); } }))));
  }

  /* ---------- Vista: Gestionar ---------- */

  function vistaGestionar(cont) {
    var l = lista();
    if (!l) return bienvenida(cont);

    cont.appendChild(h('h2', { texto: 'Lo que hay en cada categoría' }));
    cont.appendChild(h('p', { clase: 'sub', texto: 'Mirar esto da ganas de elegir. Entra solo a ordenar.' }));
    l.categorias.forEach(function (c) {
      var act = L.de(l, c.id, 'activo'), pend = L.de(l, c.id, 'pendiente'), term = L.de(l, c.id, 'terminado');
      var det = h('details', null, h('summary', { texto: c.nombre + ': ' + pend.length + ' pendientes, ' + term.length + ' terminados' }));
      act.concat(pend).forEach(function (it) {
        det.appendChild(h('div', { clase: 'fila' },
          h('span', null, it.estado === 'activo' ? '▶ ' : '', it.nombre, it.prioridad != null ? ' (P' + it.prioridad + ')' : '', chipTipo(c, it.tipo)),
          h('button', { texto: 'Editar', onclick: function () { editarItem(l, it); } })));
      });
      cont.appendChild(det);
    });

    cont.appendChild(h('h2', { texto: 'Configurar categorías' }));
    l.categorias.forEach(function (c) { cont.appendChild(editorCategoria(l, c)); });
    cont.appendChild(h('button', { texto: '+ Categoría', onclick: function () {
      hacer(function () { L.nuevaCategoria(l, { nombre: 'Nueva categoría', activos: 1, modo: 'aleatorio' }); });
    } }));


    cont.appendChild(h('h2', { texto: 'Listas' }));
    cont.appendChild(h('div', { clase: 'botones' },
      h('button', { texto: 'Nueva lista', onclick: crearLista }),
      h('button', { texto: 'Importar CSV como lista nueva', onclick: function () { elegirArchivo('.csv,text/csv', importarCSV); } }),
      h('button', { texto: 'Renombrar esta lista', onclick: function () {
        var n = prompt('Nuevo nombre:', l.nombre); if (n && n.trim()) hacer(function () { l.nombre = n.trim(); });
      } }),
      h('button', { clase: 'peligro', texto: 'Borrar esta lista', onclick: function () {
        var n = prompt('Esto borra la lista «' + l.nombre + '» con todo su contenido. Escribe BORRAR para confirmar.');
        if (n === 'BORRAR') hacer(function () {
          estado.listas.splice(estado.listas.indexOf(l), 1);
          estado.listaActual = estado.listas[0] ? estado.listas[0].id : null;
        });
      } })));
  }

  function editorCategoria(l, c) {
    var nombre = h('input', { value: c.nombre });
    var activos = h('input', { type: 'number', min: '1', value: String(c.activos) });
    var modo = h('select', null, h('option', { value: 'aleatorio', texto: 'Al azar' }), h('option', { value: 'prioridad', texto: 'Por prioridad (1 primero)' }));
    modo.value = c.modo;
    var rotar = h('input', { type: 'checkbox' }); rotar.checked = c.rotarTipos;
    var tipos = h('input', { value: c.tipos.join(', '), placeholder: 'Ej: Juego, Vitrina, Por gusto' });
    return h('details', null,
      h('summary', { texto: c.nombre + ' · ' + c.activos + ' activo' + (c.activos > 1 ? 's' : '') + ' · ' + (c.modo === 'aleatorio' ? 'al azar' : 'por prioridad') + (c.rotarTipos ? ' · rota tipos' : '') }),
      h('label', null, 'Nombre', nombre),
      h('label', null, 'Cuántos activos a la vez', activos),
      h('label', null, 'Cómo elige el siguiente', modo),
      h('label', null, rotar, ' Rotar por tipo (uno de cada tipo, por turnos)'),
      h('label', null, 'Tipos, en el orden en que rotan', tipos),
      h('div', { clase: 'botones' },
        h('button', { clase: 'principal', texto: 'Guardar', onclick: function () {
          hacer(function () {
            if (!nombre.value.trim()) throw new Error('Ponle nombre a la categoría.');
            c.nombre = nombre.value.trim();
            c.activos = Math.max(1, parseInt(activos.value, 10) || 1);
            c.modo = modo.value;
            c.tipos = tipos.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
            c.rotarTipos = rotar.checked && c.tipos.length > 0;
            aviso('Categoría guardada.');
          });
        } }),
        h('button', { clase: 'peligro', texto: 'Borrar', onclick: function () {
          var quedan = l.items.filter(function (it) { return it.categoria === c.id && it.estado !== 'terminado'; }).length;
          if (quedan) { aviso('Tiene ' + quedan + ' proyectos sin terminar. Quítalos o muévelos primero.'); return; }
          if (confirm('¿Borrar la categoría «' + c.nombre + '»?')) hacer(function () {
            l.categorias.splice(l.categorias.indexOf(c), 1);
            l.items = l.items.filter(function (it) { return it.categoria !== c.id; });
          });
        } })));
  }

  function editarItem(l, it) {
    var nombre = h('input', { value: it.nombre });
    var tipo = h('select');
    var c = L.cat(l, it.categoria);
    tipo.appendChild(h('option', { value: '', texto: '(sin tipo)' }));
    (c ? c.tipos : []).forEach(function (t) { tipo.appendChild(h('option', { value: t, texto: t })); });
    if (it.tipo && (!c || c.tipos.indexOf(it.tipo) < 0)) tipo.appendChild(h('option', { value: it.tipo, texto: it.tipo }));
    tipo.value = it.tipo || '';
    var prioridad = h('input', { type: 'number', min: '1', value: it.prioridad == null ? '' : String(it.prioridad) });
    var cantidad = h('input', { type: 'number', min: '1', value: it.cantidad == null ? '' : String(it.cantidad) });
    var hechas = h('input', { type: 'number', min: '0', value: it.hechas == null ? '' : String(it.hechas) });
    var notas = h('input', { value: it.notas || '' });
    dialogo(h('div', null,
      h('h2', { texto: 'Editar' }),
      h('label', null, 'Nombre', nombre),
      h('label', null, 'Tipo', tipo),
      h('label', null, 'Prioridad', prioridad),
      h('label', null, 'Cantidad', cantidad),
      h('label', null, 'Hechas', hechas),
      h('label', null, 'Notas', notas),
      h('div', { clase: 'botones' },
        h('button', { clase: 'principal', texto: 'Guardar', onclick: function () {
          if (!nombre.value.trim()) { aviso('Ponle un nombre.'); return; }
          cerrarDialogo();
          hacer(function () {
            it.nombre = nombre.value.trim();
            it.tipo = tipo.value;
            it.prioridad = prioridad.value === '' ? null : Number(prioridad.value);
            it.cantidad = cantidad.value === '' ? null : Number(cantidad.value);
            it.hechas = hechas.value === '' ? (it.cantidad == null ? null : 0) : Number(hechas.value);
            it.notas = notas.value;
            aviso('Guardado.');
          });
        } }),
        h('button', { clase: 'peligro', texto: 'Quitar de la lista', onclick: function () {
          if (!confirm('¿Quitar «' + it.nombre + '» de la lista?')) return;
          cerrarDialogo();
          hacer(function () { l.items.splice(l.items.indexOf(it), 1); });
        } }),
        h('button', { texto: 'Cancelar', onclick: cerrarDialogo }))));
  }

  function formNuevo(l) {
    var nombre = h('input', { placeholder: 'Nombre' });
    var categoria = h('select');
    l.categorias.forEach(function (c) { categoria.appendChild(h('option', { value: c.id, texto: c.nombre })); });
    var tipo = h('select');
    function actualizarTipos() {
      tipo.innerHTML = '';
      tipo.appendChild(h('option', { value: '', texto: '(sin tipo)' }));
      var c = L.cat(l, categoria.value);
      (c ? c.tipos : []).forEach(function (t) { tipo.appendChild(h('option', { value: t, texto: t })); });
    }
    categoria.addEventListener('change', actualizarTipos);
    actualizarTipos();
    var prioridad = h('input', { type: 'number', min: '1', placeholder: 'Vacío = sin prioridad' });
    var cantidad = h('input', { type: 'number', min: '1', placeholder: 'Opcional' });
    var notas = h('input', { placeholder: 'Opcional' });
    return h('div', { clase: 'card' },
      h('label', null, 'Nombre', nombre),
      h('label', null, 'Categoría', categoria),
      h('label', null, 'Tipo', tipo),
      h('label', null, 'Prioridad (solo cuenta en modo por prioridad)', prioridad),
      h('label', null, 'Cantidad (para lotes)', cantidad),
      h('label', null, 'Notas', notas),
      h('p', { clase: 'sub', texto: 'Entra como pendiente, al final de la cola. No se salta a nadie.' }),
      h('div', { clase: 'botones' }, h('button', { clase: 'principal', texto: 'Agregar', onclick: function () {
        hacer(function () {
          if (!nombre.value.trim()) throw new Error('Ponle un nombre.');
          L.nuevoItem(l, { nombre: nombre.value, categoria: categoria.value, tipo: tipo.value, prioridad: prioridad.value, cantidad: cantidad.value, notas: notas.value });
          aviso('Agregado a la cola.');
        });
      } })));
  }

  function crearLista() {
    var n = prompt('Nombre de la lista (por ejemplo: Manualidades, Libros, Casa):');
    if (!n || !n.trim()) return;
    hacer(function () {
      var l = L.nuevaLista(estado, n.trim());
      L.nuevaCategoria(l, { nombre: 'General', activos: 1, modo: 'aleatorio' });
    });
    irA('gestionar');
  }

  /* ---------- Vista: Agregar ---------- */

  function vistaAgregar(cont) {
    var l = lista();
    if (!l) return bienvenida(cont);
    if (!l.categorias.length) {
      cont.appendChild(h('div', { clase: 'vacio', texto: 'Primero crea una categoría en Gestionar.' }));
      return;
    }
    cont.appendChild(h('h2', { texto: 'Agregar proyecto a «' + l.nombre + '»' }));
    cont.appendChild(formNuevo(l));
  }

  /* ---------- Vista: Ajustes ---------- */

  function vistaAjustes(cont) {
    cont.appendChild(h('h2', { texto: 'Respaldo en archivo' }));
    cont.appendChild(h('p', { clase: 'sub', texto: 'Guarda una copia de todo (todas las listas) en un archivo, o recupera una.' }));
    cont.appendChild(h('div', { clase: 'botones' },
      h('button', { texto: 'Exportar respaldo', onclick: exportar }),
      h('button', { texto: 'Importar respaldo', onclick: function () { elegirArchivo('.json,application/json', importarRespaldo); } })));

    var r = estado.respaldo;
    var url = h('input', { value: r.url || '', placeholder: 'https://script.google.com/macros/s/.../exec' });
    var clave = h('input', { type: 'password', value: r.clave || '', placeholder: 'La misma clave que pusiste en el script' });
    cont.appendChild(h('h2', { texto: 'Respaldo en Google (opcional)' }));
    cont.appendChild(h('p', { clase: 'sub', texto: 'Si lo conectas, cada cambio se copia a tu planilla de Google. Si pierdes el celular, lo recuperas desde ahí. Los pasos están en LEEME.' }));
    cont.appendChild(h('div', { clase: 'card' },
      h('label', null, 'URL del script', url),
      h('label', null, 'Clave', clave),
      h('p', { clase: 'sub', texto: r.ultimo ? 'Última copia: ' + new Date(r.ultimo).toLocaleString('es-CL') : 'Todavía no hay copias en Google.' }),
      h('div', { clase: 'botones' },
        h('button', { clase: 'principal', texto: 'Guardar y copiar ahora', onclick: function () {
          estado.respaldo.url = url.value.trim();
          estado.respaldo.clave = clave.value;
          localStorage.setItem(CLAVE_LOCAL, JSON.stringify(estado));
          subirRespaldo(true);
        } }),
        h('button', { texto: 'Recuperar desde Google', onclick: function () {
          estado.respaldo.url = url.value.trim();
          estado.respaldo.clave = clave.value;
          recuperarRespaldo();
        } }))));

    var l = lista();
    if (l) {
      cont.appendChild(h('h2', { texto: 'Historial de «' + l.nombre + '»' }));
      if (!l.historial.length) cont.appendChild(h('p', { clase: 'sub', texto: 'Todavía no hay movimientos.' }));
      var caja = h('div', { clase: 'card' });
      l.historial.slice(0, 60).forEach(function (m) {
        var f = new Date(m.fecha).toLocaleDateString('es-CL');
        var txt = m.tipo === 'terminado' ? 'Terminado: ' + m.item
          : m.tipo === 'movido' ? m.item + ' pasó de ' + m.de + ' a ' + m.a
          : 'Cambiaste ' + m.item + ' (' + m.motivo + ')';
        caja.appendChild(h('div', { clase: 'fila' }, h('span', { texto: txt }), h('span', { clase: 'meta', texto: f })));
      });
      if (l.historial.length) cont.appendChild(caja);
    }
  }

  /* ---------- Archivos ---------- */

  function elegirArchivo(acepta, fn) {
    var inp = h('input', { type: 'file', accept: acepta });
    inp.addEventListener('change', function () {
      var f = inp.files[0]; if (!f) return;
      var lector = new FileReader();
      lector.onload = function () {
        // Primero se intenta como UTF-8; si el archivo viene de Excel en Windows, como Windows-1252.
        var texto;
        try { texto = new TextDecoder('utf-8', { fatal: true }).decode(lector.result); }
        catch (e) { texto = new TextDecoder('windows-1252').decode(lector.result); }
        fn(L.repararTexto(texto), f.name);
      };
      lector.readAsArrayBuffer(f);
    });
    inp.click();
  }

  function importarCSV(texto, nombreArchivo) {
    var n = prompt('¿Cómo se llama esta lista?', (nombreArchivo || 'Mi lista').replace(/\.csv$/i, ''));
    if (!n) return;
    hacer(function () {
      var r = L.importarCSV(estado, texto, n.trim());
      aviso('Importados ' + r.lista.items.length + ' proyectos' + (r.saltadas ? ' (' + r.saltadas + ' sin categoría quedaron fuera)' : '') + '.');
    });
    irA('ahora');
  }

  function exportar() {
    var copia = JSON.parse(JSON.stringify(estado));
    copia.respaldo = { url: copia.respaldo.url, clave: '', ultimo: copia.respaldo.ultimo };
    var blob = new Blob([JSON.stringify(copia, null, 1)], { type: 'application/json' });
    var a = h('a', { href: URL.createObjectURL(blob), download: 'ahora-toca-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.appendChild(a); a.click(); a.remove();
  }

  function reemplazarTodo(datos) {
    var nuevo = L.validar(datos);
    nuevo.respaldo = estado.respaldo;
    estado = nuevo;
    if (!lista()) estado.listaActual = estado.listas[0] ? estado.listas[0].id : null;
    localStorage.setItem(CLAVE_LOCAL, JSON.stringify(estado));
    pintar();
  }

  function importarRespaldo(texto) {
    try {
      var datos = JSON.parse(texto);
      L.validar(datos);
      if (!confirm('Esto reemplaza TODO lo que hay en la app por el respaldo. ¿Seguir?')) return;
      reemplazarTodo(datos);
      aviso('Respaldo recuperado.');
    } catch (e) { aviso(e.message || 'No pude leer el archivo.'); }
  }

  /* ---------- Respaldo en Google ---------- */

  function programarRespaldo() {
    if (!estado.respaldo.url || !estado.respaldo.clave) return;
    clearTimeout(temporizadorRespaldo);
    temporizadorRespaldo = setTimeout(function () { subirRespaldo(false); }, 3000);
  }

  function llamarScript(cuerpo) {
    // Se manda como texto plano para que el navegador no haga una consulta previa que Apps Script no acepta.
    return fetch(estado.respaldo.url, { method: 'POST', body: JSON.stringify(cuerpo) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'El script respondió con error.'); return j; });
  }

  function subirRespaldo(avisar) {
    var r = estado.respaldo;
    if (!r.url || !r.clave) { if (avisar) aviso('Falta la URL o la clave.'); return; }
    if (!navigator.onLine) { if (avisar) aviso('Sin internet. Se copia cuando vuelvas a tener.'); return; }
    var datos = JSON.parse(JSON.stringify(estado));
    delete datos.respaldo;
    llamarScript({ clave: r.clave, accion: 'guardar', datos: datos })
      .then(function () {
        estado.respaldo.ultimo = new Date().toISOString();
        localStorage.setItem(CLAVE_LOCAL, JSON.stringify(estado));
        if (avisar) { aviso('Copia guardada en Google.'); pintar(); }
      })
      .catch(function (e) { aviso('No se pudo copiar a Google: ' + e.message); });
  }

  function recuperarRespaldo() {
    var r = estado.respaldo;
    if (!r.url || !r.clave) { aviso('Falta la URL o la clave.'); return; }
    llamarScript({ clave: r.clave, accion: 'leer' })
      .then(function (j) {
        if (!j.datos) { aviso('Todavía no hay copias en Google.'); return; }
        if (!confirm('Esto reemplaza TODO lo que hay en la app por la copia de Google del ' + new Date(j.fecha).toLocaleString('es-CL') + '. ¿Seguir?')) return;
        reemplazarTodo(j.datos);
        aviso('Recuperado desde Google.');
      })
      .catch(function (e) { aviso('No se pudo leer de Google: ' + e.message); });
  }

  window.addEventListener('online', function () { programarRespaldo(); });

  /* ---------- Navegación ---------- */

  function irA(v) { vistaActual = v; pintar(); window.scrollTo(0, 0); }

  function pintarSelector() {
    var cont = document.getElementById('selector-lista');
    cont.innerHTML = '';
    if (estado.listas.length < 2) {
      document.getElementById('titulo').textContent = lista() ? lista().nombre : 'Ahora toca';
      return;
    }
    document.getElementById('titulo').textContent = 'Ahora toca';
    var sel = h('select');
    estado.listas.forEach(function (l) { sel.appendChild(h('option', { value: l.id, texto: l.nombre })); });
    sel.value = lista().id;
    sel.addEventListener('change', function () { estado.listaActual = sel.value; guardar(); pintar(); });
    cont.appendChild(sel);
  }

  function pintar() {
    pintarSelector();
    var cont = document.getElementById('vista');
    cont.innerHTML = '';
    if (vistaActual === 'gestionar') vistaGestionar(cont);
    else if (vistaActual === 'agregar') vistaAgregar(cont);
    else if (vistaActual === 'ajustes') vistaAjustes(cont);
    else vistaAhora(cont);
    document.querySelectorAll('nav button').forEach(function (b) { b.classList.toggle('activo', b.dataset.vista === vistaActual); });
  }

  document.querySelectorAll('nav button').forEach(function (b) {
    b.addEventListener('click', function () { irA(b.dataset.vista); });
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }

  pintar();
})();
