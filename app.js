/* CONFI2026 · Parroquia Santiago Apóstol
   App de catequesis de Confirmación con dos departamentos:
   - Joven (alumno): código del grupo.
   - Catequista: código propio. Su material nunca se envía al móvil del joven.
   Sin dependencias: HTML + JS + Supabase (RPC). Ver docs/ARQUITECTURA.md */
(function () {
  "use strict";
  var C = window.CONFI;
  var app = document.getElementById("app");
  var btnSalir = document.getElementById("salir");
  var DATOS = null;   // departamento del joven
  var CAT = null;     // departamento del catequista
  var videosCache = {};

  /* ---------- utilidades ---------- */
  function guardar(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function leer(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function borrar(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function guardarS(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function leerS(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function borrarS(k) { try { sessionStorage.removeItem(k); } catch (e) {} }
  function el(tag, attrs, hijos) {
    var n = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (attrs[k] == null) continue;
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    (hijos || []).forEach(function (h) { if (h != null) n.appendChild(typeof h === "string" ? document.createTextNode(h) : h); });
    return n;
  }
  var barra = document.getElementById("barra");
  function limpiar() { app.innerHTML = ""; barra.hidden = true; barra.innerHTML = ""; var pf = document.getElementById("pestanas-fijas"); if (pf) { pf.hidden = true; pf.innerHTML = ""; } document.body.classList.remove("con-pestanas"); window.scrollTo(0, 0); }
  /* Título corto: lo que va antes de los dos puntos, o el título entero si es breve */
  function tituloCorto(s) {
    var t = (s.contenido && s.contenido.titulo_corto) || String(s.titulo).split(":")[0].trim();
    return t.length > 26 ? t.slice(0, 25).trim() + "…" : t;
  }
  /* Barra fija de sesiones: un toque para cambiar de sesión */
  function barraSesiones(lista, actual, href) {
    barra.innerHTML = "";
    lista.slice().sort(function (a, b) { return a.numero - b.numero; }).forEach(function (s) {
      var activa = String(s.numero) === String(actual);
      barra.appendChild(el("a", { href: href(s), class: activa ? "activa" : null, "aria-current": activa ? "page" : null, "data-titulo": s.titulo }, [el("b", { text: String(s.numero) }), " · " + tituloCorto(s)]));
    });
    barra.hidden = false;
    var a = barra.querySelector(".activa");
    if (a) barra.scrollLeft = a.offsetLeft - (barra.clientWidth - a.offsetWidth) / 2;
  }
  /* Móvil del joven: selector «Sesión N ▾» en la cabecera, panel de sesiones y barra que se esconde al bajar */
  (function(){
    var cab=document.querySelector('.cabecera'), barra=document.getElementById('barra'), btn=null;
    function sync(){
      var cat=document.body.classList.contains('modo-cat'), act=barra.querySelector('a.activa');
      if(cat||barra.hidden||!act){ if(btn){btn.remove();btn=null;} document.body.classList.remove('con-selector'); return; }
      if(!btn){ btn=document.createElement('button'); btn.type='button'; btn.className='sel-sesion'; cab.insertBefore(btn, document.getElementById('salir')); btn.addEventListener('click',abrir); }
      btn.innerHTML=''; var s=document.createElement('span'); s.textContent='Sesión '+act.textContent.replace(/\s+/g,' ').trim(); btn.appendChild(s); btn.appendChild(document.createTextNode(' ▾'));
      document.body.classList.add('con-selector');
    }
    function abrir(){
      var f=document.createElement('div'); f.className='hoja-fondo';
      var h=document.createElement('div'); h.className='hoja'; h.innerHTML='<div class="asa"></div><h3>Sesiones</h3>';
      barra.querySelectorAll('a').forEach(function(a){ var c=a.cloneNode(true); var n=c.querySelector('b'); var t=a.getAttribute('data-titulo')||c.textContent.replace(/^\s*\d+\s*·\s*/,''); c.innerHTML=''; var bb=document.createElement('b'); bb.textContent=n?n.textContent:''; c.appendChild(bb); c.appendChild(document.createTextNode(t)); c.addEventListener('click',function(){f.remove();}); h.appendChild(c); });
      f.appendChild(h); f.addEventListener('click',function(e){ if(e.target===f) f.remove(); }); document.body.appendChild(f);
      window.addEventListener('hashchange',function q(){f.remove();window.removeEventListener('hashchange',q);});
    }
    new MutationObserver(sync).observe(barra,{childList:true,attributes:true,subtree:true}); sync();
    var y0=window.scrollY;
    window.addEventListener('scroll',function(){ if(document.body.classList.contains('modo-cat')){document.body.classList.remove('oculta-arriba');return;} var y=window.scrollY; if(y>y0+8&&y>70) document.body.classList.add('oculta-arriba'); else if(y<y0-8||y<40) document.body.classList.remove('oculta-arriba'); if(Math.abs(y-y0)>8) y0=y; },{passive:true});
  })();
  function pon(padre, n) { if (n) padre.appendChild(n); }
  /* Botones al final: sesión anterior y siguiente */
  function anteriorSiguiente(lista, actual, href) {
    var orden = lista.slice().sort(function (a, b) { return a.numero - b.numero; });
    var i = orden.map(function (s) { return String(s.numero); }).indexOf(String(actual));
    var ant = orden[i - 1], sig = orden[i + 1];
    if (!ant && !sig) return null;
    return el("nav", { class: "antsig" }, [
      ant ? el("a", { class: "boton", href: href(ant), text: "← Sesión " + ant.numero }) : el("span"),
      sig ? el("a", { class: "boton", href: href(sig), text: "Sesión " + sig.numero + " →" }) : el("span")
    ]);
  }
  function fechaBonita(f) {
    if (!f) return "";
    var d = new Date(f + "T12:00:00");
    return d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  }
  function rpc(nombre, cuerpo) {
    return fetch(C.supabaseUrl + "/rest/v1/rpc/" + nombre, {
      method: "POST",
      headers: { "apikey": C.supabaseKey, "Authorization": "Bearer " + C.supabaseKey, "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo)
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) { var e = new Error((j && j.message) || ("Error " + r.status)); throw e; }
        return j;
      });
    });
  }
  function migas(href, texto) { return el("p", { class: "migas" }, [el("a", { href: href, text: texto })]); }
  function cabecera(rol) {
    btnSalir.hidden = !rol;
    document.body.classList.toggle("modo-cat", rol === "cat");
    /* Nombre según la parte de la app: CONFI2026.catequista / CONFI2026.confirmando */
    var nombre = rol === "cat" ? "CONFI2026.catequista" : rol === "joven" ? "CONFI2026.confirmando" : "CONFI2026";
    var b = document.querySelector(".marca b"); if (b) b.textContent = nombre;
    document.title = nombre + " · Parroquia Santiago Apóstol";
  }

  /* ---------- entrada: elegir departamento ---------- */
  function pantallaEntrada() {
    cabecera(null); limpiar();
    app.appendChild(el("div", { class: "acceso" }, [
      el("div", { class: "logo", text: "✝" }),
      el("h1", { text: "Catequesis de Confirmación" }),
      el("p", { class: "lema", text: "Parroquia Santiago Apóstol · La Pobla de Vallbona" }),
      el("a", { class: "boton oro grande", href: "#/joven/entrar" }, [el("span", { class: "icono", text: "🎒" }), "Soy joven"]),
      el("div", { style: "height:12px" }),
      el("a", { class: "boton grande", href: "#/catequista/entrar" }, [el("span", { class: "icono", text: "📋" }), "Soy catequista"])
    ]));
  }
  function pantallaCodigo(rol, error) {
    cabecera(null); limpiar();
    var esCat = rol === "cat";
    var input = el("input", { type: esCat ? "password" : "text", autocomplete: "off", autocapitalize: "characters", placeholder: esCat ? "Código del catequista" : "Código del grupo", "aria-label": esCat ? "Código del catequista" : "Código del grupo" });
    var msg = el("p", { class: "error", text: error || "" });
    var boton = el("button", { class: "boton " + (esCat ? "" : "oro"), type: "submit", text: "Entrar" });
    var form = el("form", { class: "acceso" }, [
      el("div", { class: "logo", text: esCat ? "📋" : "🎒" }),
      el("h1", { text: esCat ? "Departamento del catequista" : "Departamento del joven" }),
      el("p", { class: "fecha", text: esCat ? "Escribe tu código personal de catequista." : "Escribe el código de tu grupo." }),
      input, msg, boton, el("p", null, [el("a", { href: "#/", class: "migas", text: "← Volver" })])
    ]);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var cod = input.value.trim().toUpperCase();
      if (!cod) return;
      boton.disabled = true; boton.textContent = "Entrando…"; msg.textContent = "";
      (esCat ? cargarCat(cod) : cargarJoven(cod)).then(function () {
        if (esCat) { guardarS("confi_cat", cod); location.hash = "#/catequista"; }
        else { guardar("confi_codigo", cod); location.hash = "#/joven"; }
        router();
      }).catch(function (e) {
        boton.disabled = false; boton.textContent = "Entrar";
        msg.textContent = /codigo_incorrecto/.test(e.message) ? "Código incorrecto." : "No se ha podido conectar. Revisa tu conexión e inténtalo de nuevo.";
      });
    });
    app.appendChild(form);
    input.focus();
  }
  function cargarJoven(cod) { return rpc("app_datos", { p_codigo: cod }).then(function (d) { DATOS = d; vigilar(); return d; }); }
  function cargarCat(cod) { return rpc("catequista_datos", { p_codigo: cod }).then(function (d) { CAT = d; return d; }); }
  btnSalir.addEventListener("click", function () {
    borrar("confi_codigo"); borrarS("confi_cat"); DATOS = null; CAT = null;
    /* al salir, el móvil olvida también las respuestas guardadas para mostrarlas («Tu respuesta») */
    try { Object.keys(localStorage).forEach(function (k) { if (/^confi_(r|envio|enviado)_/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
    location.hash = "#/";
  });

  /* ---------- vídeo cifrado ---------- */
  function b64aBytes(b64) { var s = atob(b64), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function bloqueVideo(v, clave) {
    var caja = el("div", { class: "video" });
    if (videosCache[v.carpeta]) { mostrarVideo(caja, videosCache[v.carpeta]); return caja; }
    var barra = el("div", { class: "barra" }, [el("i")]);
    var estado = el("div", { style: "font-size:14px;margin-top:8px;opacity:.85" });
    var play = el("button", { class: "play", text: "▶  Ver el vídeo" + (v.duracion ? " (" + v.duracion + ")" : "") });
    var dentro = el("div", null, [play, estado]);
    caja.appendChild(dentro);
    play.addEventListener("click", function () {
      play.disabled = true; play.textContent = "Preparando el vídeo…"; dentro.appendChild(barra);
      descargarVideo(v, clave, function (p) { barra.firstChild.style.width = Math.round(p * 100) + "%"; })
        .then(function (url) { videosCache[v.carpeta] = url; caja.innerHTML = ""; mostrarVideo(caja, url, true); })
        .catch(function () { play.disabled = false; play.textContent = "Reintentar"; estado.textContent = "No se ha podido cargar el vídeo. Revisa tu conexión."; });
    });
    return caja;
  }
  function mostrarVideo(caja, url, auto) {
    var vid = el("video", { controls: "", playsinline: "", src: url, preload: "metadata" });
    caja.appendChild(vid);
    if (auto) vid.play().catch(function () {});
  }
  function descargarVideo(v, claveB64, progreso) {
    return Promise.all([
      crypto.subtle.importKey("raw", b64aBytes(claveB64), "AES-GCM", false, ["decrypt"]),
      fetch(v.carpeta + "/info.json").then(function (r) { if (!r.ok) throw new Error("info"); return r.json(); })
    ]).then(function (res) {
      var clave = res[0], meta = res[1], partes = [], hechas = 0, tareas = [];
      for (var i = 0; i < meta.partes; i++) (function (i) {
        tareas.push(fetch(v.carpeta + "/" + String(i).padStart(3, "0") + ".bin")
          .then(function (r) { if (!r.ok) throw new Error("parte"); return r.arrayBuffer(); })
          .then(function (buf) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(buf, 0, 12) }, clave, new Uint8Array(buf, 12)); })
          .then(function (plano) { partes[i] = plano; hechas++; progreso(hechas / meta.partes); }));
      })(i);
      return Promise.all(tareas).then(function () { return URL.createObjectURL(new Blob(partes, { type: meta.tipo || "video/mp4" })); });
    });
  }

  /* ---------- bloques de contenido ---------- */
  function barraFila(texto, valor, total) {
    return el("div", { class: "fila" }, [el("div", { class: "txt" }, [el("span", { text: texto }), el("b", { text: valor + " de " + total })]), el("div", { class: "pista" }, [el("i", { style: "width:" + (total ? Math.round(valor / total * 100) : 0) + "%" })])]);
  }
  /* ---------- Corona de Adviento: velas que se encienden cada domingo y cuenta atrás a Navidad ---------- */
  function hoyISO() {
    var d = new Date(); /* fecha local del dispositivo (España) */
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function diasEntre(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function coronaAdviento(c, compacta) {
    var hoy = hoyISO(), nav = c.navidad, colores = ["#6b3fa0", "#6b3fa0", "#e08bb0", "#6b3fa0"];
    var encendidas = c.domingos.map(function (d) { return hoy >= d.fecha; });
    var esNavidad = hoy >= nav;
    var W = 320, H = 190, xs = [70, 130, 190, 250];
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Corona de Adviento: ' + encendidas.filter(Boolean).length + ' de 4 velas encendidas">';
    svg += '<ellipse cx="160" cy="160" rx="140" ry="24" fill="#2f6b3a"/><ellipse cx="160" cy="156" rx="118" ry="14" fill="#3f8a4b"/>';
    [40, 90, 150, 210, 270].forEach(function (x, i) { svg += '<circle cx="' + x + '" cy="' + (162 + (i % 2) * 6) + '" r="5" fill="#c0392b"/>'; });
    xs.forEach(function (x, i) {
      svg += '<rect x="' + (x - 11) + '" y="70" width="22" height="84" rx="4" fill="' + colores[i] + '"/>';
      svg += '<rect x="' + (x - 1) + '" y="62" width="2" height="9" fill="#333"/>';
      if (encendidas[i]) svg += '<g class="llama"><ellipse cx="' + x + '" cy="50" rx="7" ry="14" fill="#ffb300"/><ellipse cx="' + x + '" cy="54" rx="3.5" ry="7" fill="#fff3c4"/></g>';
    });
    if (esNavidad) svg += '<rect x="148" y="40" width="24" height="114" rx="4" fill="#fffaf0" stroke="#e9b949"/><g class="llama"><ellipse cx="160" cy="22" rx="8" ry="15" fill="#ffb300"/><ellipse cx="160" cy="26" rx="4" ry="8" fill="#fff3c4"/></g>';
    svg += '</svg>';
    var faltan0 = diasEntre(hoy, nav);
    if (compacta === "franja") {
      var nEnc = encendidas.filter(Boolean).length, ult = nEnc ? c.domingos[nEnc - 1] : null;
      var mini = el("div", { class: "corona-mini" }); mini.innerHTML = svg;
      return el("div", { class: "franja-corona" }, [mini, el("div", { class: "franja-txt" }, [
        el("b", { text: esNavidad ? "✨ ¡Feliz Navidad!" : (faltan0 === 1 ? "Falta 1 día para Navidad" : "Faltan " + faltan0 + " días para Navidad") }),
        el("span", { text: esNavidad ? "Jesús, la luz del mundo, ha nacido." : ult ? "🕯 " + nEnc + (nEnc === 1 ? " vela encendida" : " velas encendidas") + " · " + ult.palabra : "Corona de Adviento" })])]);
    }
    var caja = el("section", { class: "tarjeta corona" }, [el("span", { class: "etiqueta", text: "🕯 Nuestra corona de Adviento" })]);
    var dib = el("div", { class: "corona-dibujo" }); dib.innerHTML = svg; caja.appendChild(dib);
    var faltan = diasEntre(hoy, nav);
    caja.appendChild(el("p", { class: "cuenta-atras", text: esNavidad ? "✨ ¡Feliz Navidad! Jesús, la luz del mundo, ha nacido." : (faltan === 1 ? "Falta 1 día para Navidad" : "Faltan " + faltan + " días para Navidad") }));
    if (!compacta) caja.appendChild(el("ol", { class: "velas" }, c.domingos.map(function (d, i) {
      return el("li", { class: encendidas[i] ? "encendida" : null }, [el("b", { text: (encendidas[i] ? "🔥 " : "🕯 ") + d.palabra }), el("span", { text: " · " + d.nombre + (d.cita ? " · " + d.cita : "") })]);
    })));
    return caja;
  }
  function coronaDeLasSesiones(material) {
    var c = null;
    (material || []).forEach(function (s) { ((s.contenido && s.contenido.bloques) || []).forEach(function (b) { if (b.tipo === "corona") c = b; }); });
    if (!c) return null;
    var hoy = hoyISO();
    if (hoy < c.domingos[0].fecha || diasEntre(c.navidad, hoy) > 12) return null; /* solo de Adviento a Reyes */
    return c;
  }
  function bloque(b) {
    var t = b.titulo ? el("h2", { text: b.titulo }) : null;
    switch (b.tipo) {
      case "texto": return el("section", null, [t, el("p", { text: b.texto })]);
      case "aviso": return el("section", { class: "tarjeta aviso" }, [el("b", { text: b.titulo }), el("p", { text: b.texto, style: "margin:6px 0 0" })]);
      case "cita": return el("section", { class: "tarjeta cita" }, [el("b", { text: b.titulo }), el("blockquote", { text: b.texto }), el("cite", { text: b.referencia })]);
      case "cifras": return el("section", null, [t, el("div", { class: "cifras" }, b.items.map(function (i) { return el("div", { class: "cifra" }, [el("b", { text: i.valor }), el("span", { text: i.texto })]); }))]);
      case "barras": return el("section", { class: "tarjeta" }, [el("b", { text: b.titulo })].concat(b.items.map(function (i) { return barraFila(i.texto, i.valor, i.total || b.total); })));
      case "nube": return el("section", null, [t, el("div", { class: "nube" }, b.items.map(function (w) { return el("span", { text: w }); }))]);
      case "lista": return el("section", null, [t, b.texto ? el("p", { class: "fecha", text: b.texto }) : null, el("ul", { class: "puntos" }, b.items.map(function (w) { return el("li", { text: w }); }))]);
      case "corona": return coronaAdviento(b, false);
      case "dialogo":
        if (b.grupos.length === 1 && !b.titulo) return el("section", { class: "tarjeta dialogo" }, [el("span", { class: "etiqueta", text: "💬 Para dialogar · " + b.grupos[0].momento }), el("ul", { class: "puntos" }, b.grupos[0].preguntas.map(function (p) { return el("li", { text: p }); }))]);
        return el("section", null, [t, b.texto ? el("p", { class: "fecha", text: b.texto }) : null].concat(b.grupos.map(function (g) {
        return el("div", { class: "tarjeta" }, [el("span", { class: "etiqueta", text: g.momento }), el("ul", { class: "puntos" }, g.preguntas.map(function (p) { return el("li", { text: p }); }))]);
      })));
      case "youtube":
        var q = "?rel=0&modestbranding=1&playsinline=1" + (b.inicio ? "&start=" + b.inicio : "") + (b.fin ? "&end=" + b.fin : "");
        return el("section", null, [t, b.texto ? el("p", { text: b.texto }) : null,
          el("div", { class: "video" }, [el("iframe", { src: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(b.id) + q, title: b.tituloVideo || "Vídeo", allow: "encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", loading: "lazy", style: "width:100%;height:100%;border:0" })]),
          el("p", { class: "fuente" }, ["📺 Fuente: «" + b.tituloVideo + "», del canal ", el("b", { text: b.canal }), " (YouTube)." + (b.tramo ? " Fragmento " + b.tramo + "." : "") + " ", el("a", { href: b.url, target: "_blank", rel: "noopener", text: "Ver el vídeo completo" })])]);
      default: return null;
    }
  }
  function preguntaVF(p, corregirAlMomento, alElegir) {
    var caja = el("div", { class: "pregunta tarjeta" });
    var expl = el("p", { class: "expl" });
    var botones = ["V", "F"].map(function (v) { return el("button", { type: "button", "aria-pressed": "false", text: v === "V" ? "Verdadero" : "Falso", "data-v": v }); });
    botones.forEach(function (b) {
      b.addEventListener("click", function () {
        botones.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); o.classList.remove("bien", "malr"); });
        if (alElegir) alElegir(b.getAttribute("data-v"));
        if (corregirAlMomento) {
          var ok = b.getAttribute("data-v") === p.correcta;
          b.classList.add(ok ? "bien" : "malr");
          expl.textContent = (ok ? "✓ ¡Correcto! " : "✗ No es así. ") + (p.explicacion || "");
        }
      });
    });
    caja.appendChild(el("span", { class: "enun", text: p.enunciado }));
    caja.appendChild(el("div", { class: "vf" }, botones));
    caja.appendChild(expl);
    caja._corregir = function (elegida) {
      botones.forEach(function (o) { o.disabled = true; if (o.getAttribute("data-v") === elegida) o.classList.add(elegida === p.correcta ? "bien" : "malr"); });
      expl.textContent = (elegida === p.correcta ? "✓ ¡Correcto! " : "✗ La respuesta es " + (p.correcta === "V" ? "verdadero" : "falso") + ". ") + (p.explicacion || "");
    };
    return caja;
  }
  function sobres(lista) {
    var porNombre = {};
    lista.forEach(function (x) { (porNombre[x.nombre] = porNombre[x.nombre] || []).push(x.cualidad); });
    var sec = el("section", null, [el("h2", { text: "El sobre digital ✉" }), el("p", { class: "fecha", text: "Lo que vuestros compañeros ven en cada uno. Sin decir quién lo escribió." })]);
    Object.keys(porNombre).sort(function (a, b) { return a.localeCompare(b, "es"); }).forEach(function (n) {
      sec.appendChild(el("details", { class: "tarjeta sobre" }, [el("summary", { text: n }), el("ul", { class: "puntos" }, porNombre[n].map(function (c) { return el("li", { text: c }); }))]));
    });
    sec.appendChild(el("p", { class: "lema", text: "¿Qué don o dones descubrirás en estos años? El Espíritu Santo ya los ha puesto en ti." }));
    return sec;
  }
  /* Material del alumno de una sesión (se usa en los dos departamentos) */
  /* ---------- 🌳 Árbol de dones y frutos (Sesión 4) ---------- */
  var ARB_PF = { "Longanimidad": [105, 52], "Mansedumbre": [180, 40], "Benignidad": [255, 52], "Paz": [55, 108], "Gozo": [118, 100], "Caridad": [180, 96], "Bondad": [242, 100], "Fidelidad": [305, 108], "Paciencia": [80, 160], "Modestia": [148, 155], "Continencia": [214, 155], "Castidad": [282, 160] };
  var ARB_PD = { "Sabiduría": [62, 282], "Entendimiento": [180, 290], "Consejo": [298, 282], "Fortaleza": [112, 336], "Ciencia": [250, 336], "Piedad": [95, 388], "Temor de Dios": [268, 388] };
  function escH(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function arbSig(b) { var m = {}; b.dones.forEach(function (d) { m[d[0]] = { t: "don", s: d[1] }; }); b.frutos.forEach(function (f) { m[f[0]] = { t: "fruto", s: f[1] }; }); return m; }
  /* Valor guardado: «Colocadas (n/19): A, B | Fallos: X, Y» */
  function arbLeer(v) {
    var o = { puestos: [], fallos: [] };
    if (!v) return o;
    var m1 = /Colocadas[^:]*:\s*([^|]*)/.exec(v), m2 = /Fallos:\s*([^|]*)/.exec(v);
    function lista(t) { return (t || "").split(",").map(function (x) { return x.trim(); }).filter(function (x) { return x && x !== "ninguno"; }); }
    o.puestos = lista(m1 && m1[1]); o.fallos = lista(m2 && m2[1]);
    return o;
  }
  function arbEscribir(puestos, fallos) { return "Colocadas (" + puestos.length + "/19): " + puestos.join(", ") + " | Fallos: " + (fallos.length ? fallos.join(", ") : "ninguno"); }
  /* Valor de frutos: «Paz, Paciencia | por qué» */
  function frutosLeer(v) { var p = String(v || "").split(" | "); return { frutos: (p[0] || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean), porque: p.slice(1).join(" | ").trim() }; }
  function arbolSVG(b, puestos, color) {
    var sig = arbSig(b), s = '<svg viewBox="0 0 360 420" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Árbol de los dones y frutos del Espíritu Santo">';
    s += '<defs><radialGradient id="arbCop" cx=".5" cy=".45" r=".6"><stop offset="0" stop-color="#86c46f"/><stop offset="1" stop-color="#4f8f45"/></radialGradient><linearGradient id="arbTie" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8774f"/><stop offset="1" stop-color="#6e4a2f"/></linearGradient><filter id="arbSh"><feDropShadow dx="0" dy="2" stdDeviation="1.6" flood-opacity=".3"/></filter></defs>';
    s += '<rect width="360" height="236" fill="#eaf4fb"/><circle cx="336" cy="22" r="13" fill="#ffd66b"/>';
    [[180, 112, 112], [72, 128, 60], [288, 128, 60], [115, 70, 64], [245, 70, 64], [180, 48, 58]].forEach(function (c) { s += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="url(#arbCop)"/>'; });
    s += '<path d="M158,236 C163,212 158,200 146,190 L214,190 C202,200 197,212 202,236Z" fill="#8a5a36"/><text x="180" y="214" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff">ESPÍRITU</text><text x="180" y="225" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff">SANTO</text>';
    s += '<rect y="236" width="360" height="184" fill="url(#arbTie)"/><path d="M0,236 Q90,230 180,236 T360,236" stroke="#5c8a3a" stroke-width="5" fill="none"/>';
    Object.keys(ARB_PD).forEach(function (n, i) { var x = ARB_PD[n][0], y = ARB_PD[n][1]; s += '<path d="M' + (172 + i * 2.5) + ',236 C' + (172 + i * 2.5) + ',' + ((236 + y) / 2) + ' ' + x + ',' + (y - 40) + ' ' + x + ',' + (y - 10) + '" stroke="#d9b38c" stroke-width="4" fill="none" stroke-linecap="round"/>'; });
    s += '<rect x="6" y="6" width="112" height="19" rx="9.5" fill="#fff"/><text x="13" y="19" font-size="9.5" font-weight="800" fill="#c8323c">🍎 FRUTOS · se ven</text>';
    s += '<rect x="6" y="396" width="134" height="19" rx="9.5" fill="#fff4dc"/><text x="13" y="409" font-size="9.5" font-weight="800" fill="#6b3f12">🌱 DONES · se reciben</text>';
    function attrs(n) { var x = color && color.extra ? color.extra(n) : ""; return ' class="arb-hot" tabindex="0" data-n="' + escH(n) + '" data-t="' + (sig[n] ? sig[n].t : "") + '" data-s="' + escH(sig[n] ? sig[n].s : "") + '" data-x="' + escH(x) + '"'; }
    Object.keys(ARB_PF).forEach(function (n) {
      var x = ARB_PF[n][0], y = ARB_PF[n][1];
      if (puestos.indexOf(n) >= 0) {
        var c = color ? color(n) : "#e2454f", w = n.length * 5.3 + 10, p = color && color.p ? color.p(n) : "";
        s += '<g' + attrs(n) + ' filter="url(#arbSh)"><circle cx="' + x + '" cy="' + y + '" r="14" fill="' + c + '"/><path d="M' + x + ',' + (y - 14) + ' q3,-7 9,-7" stroke="#3d6b2c" stroke-width="2.2" fill="none"/><circle cx="' + (x - 5) + '" cy="' + (y - 5) + '" r="3.5" fill="#fff" opacity=".45"/><rect x="' + (x - w / 2) + '" y="' + (y + 15) + '" width="' + w + '" height="14" rx="7" fill="#fff"/><text x="' + x + '" y="' + (y + 25.5) + '" text-anchor="middle" font-size="9" font-weight="800" fill="#7a1f2a">' + escH(n) + '</text>' + (p ? '<text x="' + x + '" y="' + (y + 3.5) + '" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff">' + p + '</text>' : '') + '</g>';
      } else s += '<circle cx="' + x + '" cy="' + y + '" r="12" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" font-size="11" fill="#fff">?</text>';
    });
    Object.keys(ARB_PD).forEach(function (n) {
      var x = ARB_PD[n][0], y = ARB_PD[n][1], w = n.length * 5.7 + 28;
      if (puestos.indexOf(n) >= 0) {
        var c = color ? color(n) : "#e8b04b";
        s += '<g' + attrs(n) + ' filter="url(#arbSh)"><rect x="' + (x - w / 2) + '" y="' + (y - 11) + '" width="' + w + '" height="22" rx="11" fill="#fff4dc" stroke="' + c + '" stroke-width="2.5"/><text x="' + x + '" y="' + (y + 3.5) + '" text-anchor="middle" font-size="10" font-weight="800" fill="#6b3f12">✨ ' + escH(n) + '</text></g>';
      } else s += '<rect x="' + (x - 30) + '" y="' + (y - 11) + '" width="60" height="22" rx="11" fill="none" stroke="#ffe9c9" stroke-width="2" stroke-dasharray="4 3"/><text x="' + x + '" y="' + (y + 4) + '" text-anchor="middle" font-size="11" fill="#ffe9c9">?</text>';
    });
    return s + '</svg>';
  }
  /* Globo con el significado: con el cursor encima o tocando con el dedo */
  var arbTip = null;
  function arbVerTip(g) {
    if (!arbTip) { arbTip = el("div", { class: "arb-tip", role: "tooltip" }); document.body.appendChild(arbTip); }
    var t = g.getAttribute("data-t"), x = g.getAttribute("data-x");
    arbTip.innerHTML = "<b>" + (t === "don" ? "✨ Don" : "🍎 Fruto") + " · " + escH(g.getAttribute("data-n")) + "</b><br>" + escH(g.getAttribute("data-s")) + (x ? "<br><i>" + escH(x) + "</i>" : "");
    arbTip.classList.add("ver");
    var r = g.getBoundingClientRect(), w = arbTip.offsetWidth, h = arbTip.offsetHeight;
    arbTip.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + "px";
    arbTip.style.top = (r.top - h - 8 < 4 ? r.bottom + 8 : r.top - h - 8) + "px";
  }
  function arbOcultarTip() { if (arbTip) arbTip.classList.remove("ver"); }
  document.addEventListener("pointerover", function (e) { var g = e.target.closest && e.target.closest(".arb-hot"); if (g) arbVerTip(g); });
  document.addEventListener("pointerout", function (e) { if (e.pointerType === "mouse" && e.target.closest && e.target.closest(".arb-hot")) arbOcultarTip(); });
  document.addEventListener("click", function (e) { var g = e.target.closest && e.target.closest(".arb-hot"); if (g) arbVerTip(g); else arbOcultarTip(); });
  document.addEventListener("focusin", function (e) { if (e.target.classList && e.target.classList.contains("arb-hot")) arbVerTip(e.target); });
  document.addEventListener("scroll", arbOcultarTip, true);

  /* Joven: tarjeta en el material + actividad a pantalla completa */
  function arbolJoven(b, porId, ctx) {
    var pA = porId[b.id], pF = porId[b.id_frutos], todos = b.dones.map(function (d) { return d[0]; }).concat(b.frutos.map(function (f) { return f[0]; }));
    var c = el("section", { class: "tarjeta arbol-tarjeta" }, [el("span", { class: "etiqueta", text: "🌳 Actividad" }), el("b", { style: "display:block", text: b.titulo || "El árbol del Espíritu Santo" })]);
    var dib = el("div", { class: "arbol-mini" });
    c.appendChild(dib);
    if (ctx.modo === "vista" || !pA) {
      dib.innerHTML = arbolSVG(b, todos);
      c.appendChild(el("p", { class: "fecha", text: "Los jóvenes lo completan en su móvil. Toca o pasa el cursor por cualquier don o fruto para ver qué significa." }));
      return c;
    }
    var est = arbLeer(leer(claveResp(pA.id)));
    var fr = pF ? frutosLeer(leer(claveResp(pF.id))) : { frutos: [], porque: "" };
    dib.innerHTML = arbolSVG(b, est.puestos);
    var hecho = est.puestos.length >= todos.length;
    if (hecho) c.appendChild(el("p", { class: "fecha", text: "✓ Árbol completo. Toca cualquier don o fruto para recordar qué significa." + (fr.frutos.length ? " Tus frutos: " + fr.frutos.join(", ") + "." : "") }));
    if (ctx.abierta) {
      var bt = el("button", { class: "boton oro", type: "button", style: "margin-top:10px", text: hecho ? (fr.frutos.length ? "🌳 Ver mi árbol y mis frutos" : "🍎 Elegir mis frutos") : est.puestos.length ? "🌳 Continuar el árbol (" + est.puestos.length + "/19)" : "🌳 Empezar el árbol" });
      bt.addEventListener("click", function () { arbolPantalla(b, pA, pF, ctx); });
      c.appendChild(bt);
    } else if (!hecho) c.appendChild(el("p", { class: "fecha", text: "🔒 Se podrá hacer cuando tu catequista inicie la sesión." }));
    return c;
  }
  function arbolPantalla(b, pA, pF, ctx) {
    var sig = arbSig(b), todos = b.dones.map(function (d) { return d[0]; }).concat(b.frutos.map(function (f) { return f[0]; }));
    var est = arbLeer(leer(claveResp(pA.id))), puestos = est.puestos.slice(), fallos = est.fallos.slice();
    var mazo = todos.filter(function (n) { return puestos.indexOf(n) < 0; });
    for (var i = mazo.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = mazo[i]; mazo[i] = mazo[j]; mazo[j] = t; }
    var fr = pF ? frutosLeer(leer(claveResp(pF.id))) : { frutos: [], porque: "" }, elegidos = fr.frutos.slice();
    var globoT = null;
    var cerrar = el("button", { type: "button", class: "arb-cerrar", "aria-label": "Cerrar", text: "✕ Cerrar" });
    var cnt = el("span"), barra = el("div", { class: "arb-barra" }, [el("i")]);
    var caja = el("div", { class: "arb-caja" }), globo = el("div", { class: "arb-globo", "aria-live": "polite" }), zona = el("div", { class: "arb-zona" });
    var pant = el("div", { class: "arbol-pantalla", role: "dialog", "aria-label": "El árbol del Espíritu Santo" }, [
      el("div", { class: "arb-cab" }, [el("b", { text: "🌳 El árbol del Espíritu Santo" }), cerrar]),
      el("div", { class: "arb-franja" }, [el("div", { class: "arb-lema" }, [el("span", { class: "d", text: "🌱 Los dones se reciben" }), " · ", el("span", { class: "f", text: "🍎 los frutos se ven" })]), el("div", { class: "arb-prog" }, [cnt, barra])]),
      el("div", { class: "arb-arbol" }, [caja, globo]), zona]);
    document.body.appendChild(pant); document.body.classList.add("sin-scroll");
    cerrar.addEventListener("click", function () { arbOcultarTip(); pant.remove(); document.body.classList.remove("sin-scroll"); var y = window.scrollY; router(); window.scrollTo(0, y); });
    function msg(h, clase) { globo.innerHTML = h; globo.className = "arb-globo ver " + clase; clearTimeout(globoT); globoT = setTimeout(function () { globo.classList.remove("ver"); }, 3500); }
    function guardarArbol() { var v = arbEscribir(puestos, fallos); guardar(claveResp(pA.id), v); enviarRespuesta(ctx.s, pA, v, null); }
    function pintar() {
      caja.innerHTML = arbolSVG(b, puestos);
      cnt.textContent = puestos.length + " / " + todos.length; barra.firstChild.style.width = (puestos.length / todos.length * 100) + "%";
      zona.innerHTML = "";
      if (mazo.length) {
        var n = mazo[0], falloAqui = false;
        var bD = el("button", { type: "button", class: "arb-btn d", text: "🌱 Raíz (don)" }), bF = el("button", { type: "button", class: "arb-btn f", text: "🍎 Fruto" });
        zona.appendChild(el("div", { class: "arb-carta" }, [el("span", { class: "quedan", text: "quedan " + mazo.length }), el("b", { text: n }), el("small", { text: "¿Dónde va?" })]));
        zona.appendChild(el("div", { class: "arb-btns" }, [bD, bF]));
        function elegir(tipo, boton) {
          if (sig[n].t === tipo) {
            puestos.push(n); mazo.shift(); guardarArbol();
            msg("✅ <b>¡Bien!</b> " + escH(n) + ": " + escH(sig[n].s), "bien");
            if (!mazo.length) msg("🎉 <b>¡Árbol completo!</b> Toca cualquier raíz o fruto para recordar qué significa.", "bien");
            pintar();
          } else {
            if (!falloAqui && fallos.indexOf(n) < 0) { fallos.push(n); guardarArbol(); }
            falloAqui = true; boton.disabled = true; boton.classList.add("tachado");
            msg("🤔 <b>Casi.</b> " + (sig[n].t === "fruto" ? "<b>" + escH(n) + "</b> no se queda escondido dentro: <b>se nota por fuera</b>, en cómo vives y tratas a los demás. Es un fruto." : "<b>" + escH(n) + "</b> no es algo que se vea a simple vista: es un regalo que <b>recibimos por dentro</b>, como las raíces. Es un don.") + " Pulsa la otra opción.", "mal");
          }
        }
        bD.addEventListener("click", function () { elegir("don", bD); });
        bF.addEventListener("click", function () { elegir("fruto", bF); });
        return;
      }
      if (!pF) return;
      var est2 = el("span", { class: "estado-guardado" });
      var grid = el("div", { class: "arb-frutos" }, b.frutos.map(function (f) {
        var x = el("button", { type: "button", "aria-pressed": elegidos.indexOf(f[0]) >= 0 ? "true" : "false", text: f[0] });
        x.addEventListener("click", function () {
          var k = elegidos.indexOf(f[0]);
          if (k >= 0) elegidos.splice(k, 1);
          else if (elegidos.length >= 3) { msg("✋ Puedes elegir <b>hasta 3 frutos</b>. Quita uno si quieres cambiarlo.", "info"); return; }
          else elegidos.push(f[0]);
          x.setAttribute("aria-pressed", elegidos.indexOf(f[0]) >= 0 ? "true" : "false");
          env.disabled = !elegidos.length; cuenta.textContent = elegidos.length + "/3";
        });
        return x;
      }));
      var cuenta = el("span", { class: "arb-cuenta", text: elegidos.length + "/3" });
      var inp = el("input", { type: "text", maxlength: "300", placeholder: "(Opcional) ¿Por qué? ¿Con quién?", "aria-label": "Por qué (opcional)" }); inp.value = fr.porque;
      var env = el("button", { type: "button", class: "arb-enviar", text: fr.frutos.length ? "Guardar" : "Enviar" }); env.disabled = !elegidos.length;
      env.addEventListener("click", function () {
        var v = elegidos.join(", ") + (inp.value.trim() ? " | " + inp.value.trim() : "");
        guardar(claveResp(pF.id), v); env.disabled = true;
        enviarRespuesta(ctx.s, pF, v, est2).then(function (ok) { env.disabled = false; env.textContent = "Guardar"; if (ok) msg("🙌 <b>¡Guardado!</b> Que esta semana se noten en ti: " + escH(elegidos.join(", ")) + ".", "bien"); });
      });
      zona.appendChild(el("div", { class: "arb-fin" }, [el("b", { text: "🍎 ¿Qué frutos quieres que se noten más en ti esta semana? " }), el("small", { text: "Elige de 1 a 3 · " }), cuenta, grid, el("div", { class: "arb-fila" }, [inp, env]), est2]));
    }
    pintar();
  }

  /* Catequista: el árbol del grupo en directo */
  function arbolDirecto(b, porId, s) {
    var sec = el("section", { class: "tarjeta arbol-cat" });
    sec._pintar = function (s2) {
      var pA = porId[b.id], pF = porId[b.id_frutos], sig = arbSig(b), todos = b.dones.map(function (d) { return d[0]; }).concat(b.frutos.map(function (f) { return f[0]; }));
      var rA = pA ? respuestasDe(s2, pA.id) : [], rF = pF ? respuestasDe(s2, pF.id) : [];
      var bien = {}, int = {}, fal = {}, term = 0, sumB = 0, sumI = 0;
      rA.forEach(function (r) {
        var e = arbLeer(r.valor); if (e.puestos.length >= todos.length) term++;
        todos.forEach(function (n) {
          var p = e.puestos.indexOf(n) >= 0, f = e.fallos.indexOf(n) >= 0;
          if (p || f) { int[n] = (int[n] || 0) + 1; sumI++; }
          if (p && !f) { bien[n] = (bien[n] || 0) + 1; sumB++; }
          if (f) fal[n] = (fal[n] || 0) + 1;
        });
      });
      function pct(n) { return int[n] ? Math.round((bien[n] || 0) / int[n] * 100) : null; }
      var col = function (n) { var p = pct(n); return p == null ? "#b9b2a6" : p >= 85 ? "#4f8f45" : p >= 65 ? "#e8b04b" : "#c8323c"; };
      col.p = function (n) { var p = pct(n); return p == null ? "" : p + "%"; };
      col.extra = function (n) { var p = pct(n); return p == null ? "Aún no lo ha colocado nadie." : p + "% lo colocó bien a la primera (" + (bien[n] || 0) + " de " + int[n] + ")."; };
      var cuentaF = {}, porques = [];
      rF.forEach(function (r) { var x = frutosLeer(r.valor); x.frutos.forEach(function (f) { cuentaF[f] = (cuentaF[f] || 0) + 1; }); if (x.porque && !r.oculta) porques.push(x.frutos.join(", ") + ": " + x.porque); });
      function filas(obj, clase, max) {
        var k = Object.keys(obj).sort(function (a, c) { return obj[c] - obj[a]; }).slice(0, max);
        if (!k.length) return [el("p", { class: "fecha", text: "Todavía nada." })];
        var m = Math.max.apply(null, k.map(function (x) { return obj[x]; }));
        return k.map(function (x) { return el("div", { class: "arb-fl " + clase }, [el("span", { text: x }), el("div", { class: "arb-barra" }, [el("i", { style: "width:" + (obj[x] / m * 100) + "%" })]), el("em", { text: String(obj[x]) })]); });
      }
      var proy = el("button", { type: "button", class: "boton", text: sec.classList.contains("proyectando") ? "✕ Salir de pantalla completa" : "📽 Proyectar a pantalla completa" });
      proy.addEventListener("click", function () {
        var on = !sec.classList.contains("proyectando");
        sec.classList.toggle("proyectando", on); document.body.classList.toggle("sin-scroll", on);
        try { if (on && sec.requestFullscreen) sec.requestFullscreen().catch(function () {}); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
        proy.textContent = on ? "✕ Salir de pantalla completa" : "📽 Proyectar a pantalla completa";
      });
      sec.innerHTML = "";
      var izq = el("div", { class: "arb-cat-arbol" });
      izq.innerHTML = arbolSVG(b, todos, col);
      izq.appendChild(el("div", { class: "arb-ley" }, [el("span", { class: "v", text: "casi todos bien" }), el("span", { class: "a", text: "regular" }), el("span", { class: "r", text: "se confunde" })]));
      sec.appendChild(el("span", { class: "etiqueta", text: "🌳 El árbol del grupo · en directo" }));
      sec.appendChild(el("div", { class: "arb-cat" }, [izq, el("div", { class: "arb-panel" }, [
        el("div", { class: "arb-kpis" }, [
          el("div", null, [el("b", { text: String(rA.length) }), el("small", { text: "lo han empezado" })]),
          el("div", null, [el("b", { text: String(term) }), el("small", { text: "lo han terminado" })]),
          el("div", null, [el("b", { text: sumI ? Math.round(sumB / sumI * 100) + "%" : "–" }), el("small", { text: "bien a la primera" })])]),
        el("div", { class: "arb-cajas" }, [
          el("div", { class: "arb-c" }, [el("h5", { text: "Lo que más confunden" })].concat(filas(fal, "mal", 5))),
          el("div", { class: "arb-c" }, [el("h5", { text: "Frutos que quieren que se noten" })].concat(filas(cuentaF, "ok", 6)))]),
        el("div", { class: "arb-c" }, [el("h5", { text: "Por qué (anónimo)" })].concat(porques.length ? porques.slice(-6).map(function (t) { return el("p", { class: "arb-porq", text: "«" + t + "»" }); }) : [el("p", { class: "fecha", text: "Todavía nada." })])),
        proy, el("p", { class: "fecha", text: "Se actualiza solo cada 10 segundos. Pasa el cursor por cualquier don o fruto para ver su significado y cuántos lo acertaron." })])]));
    };
    sec._pintar(s);
    return sec;
  }

  /* ---------- 🃏 Clasificar tarjetas en dos grupos (p. ej. alegría que dura / alegría que se acaba) ---------- */
  function clsEscribir(puestos, fallos, total) { return "Colocadas (" + puestos.length + "/" + total + "): " + puestos.join(", ") + " | Fallos: " + (fallos.length ? fallos.join(", ") : "ninguno"); }
  function clsTodas(b) { return b.grupos.reduce(function (a, g) { return a.concat(g.tarjetas); }, []); }
  function clsGrupo(b, t) { for (var i = 0; i < b.grupos.length; i++) if (b.grupos[i].tarjetas.indexOf(t) >= 0) return i; return 0; }
  /* Estilo calendario (Sesión 6): cada grupo es un día con fecha grande */
  function clsCal(b) { return b.estilo === "calendario"; }
  function clsCestas(b, puestos, color) {
    return el("div", { class: "cls-cestas" + (clsCal(b) ? " cls-cal" : "") }, b.grupos.map(function (g, i) {
      var dentro = g.tarjetas.filter(function (t) { return puestos.indexOf(t) >= 0; });
      return el("div", { class: "cls-cesta g" + i }, [
        (clsCal(b) ? el("div", { class: "cls-cab cal" }, [el("span", { class: "cal-fecha", text: g.fecha }), el("b", { text: g.icono + " " + g.nombre })]) : el("div", { class: "cls-cab" }, [el("b", { text: g.icono + " " + g.nombre }), el("small", { text: g.lema || "" })])),
        el("div", { class: "cls-lista" }, dentro.length ? dentro.map(function (t) {
          var c = color ? color(t) : null;
          return el("span", { class: "cls-chip", style: c ? "border-color:" + c + ";box-shadow:inset 4px 0 0 " + c : null, title: color && color.extra ? color.extra(t) : null, text: t + (color && color.p ? " · " + color.p(t) : "") });
        }) : [el("span", { class: "cls-vacio", text: "Aquí irán las tarjetas…" })])]);
    }));
  }
  function clasificarJoven(b, porId, ctx) {
    var p = porId[b.id], todas = clsTodas(b);
    var c = el("section", { class: "tarjeta arbol-tarjeta" }, [el("span", { class: "etiqueta", text: "🃏 Actividad" }), el("b", { style: "display:block", text: b.titulo })]);
    if (b.texto) c.appendChild(el("p", { class: "fecha", text: b.texto }));
    if (ctx.modo === "vista" || !p) { c.appendChild(clsCestas(b, todas)); return c; }
    var est = arbLeer(leer(claveResp(p.id))), hecho = est.puestos.length >= todas.length;
    c.appendChild(clsCestas(b, est.puestos));
    if (ctx.abierta) {
      var bt = el("button", { class: "boton oro", type: "button", style: "margin-top:10px", text: hecho ? "🃏 Ver mis tarjetas" : est.puestos.length ? "🃏 Continuar (" + est.puestos.length + "/" + todas.length + ")" : "🃏 Empezar la actividad" });
      bt.addEventListener("click", function () { clasificarPantalla(b, p, ctx); });
      c.appendChild(bt);
    } else if (!hecho) c.appendChild(el("p", { class: "fecha", text: "🔒 Se podrá hacer cuando tu catequista inicie la sesión." }));
    return c;
  }
  function clasificarPantalla(b, p, ctx) {
    var todas = clsTodas(b), est = arbLeer(leer(claveResp(p.id))), puestos = est.puestos.slice(), fallos = est.fallos.slice();
    var mazo = todas.filter(function (n) { return puestos.indexOf(n) < 0; });
    for (var i = mazo.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = mazo[i]; mazo[i] = mazo[j]; mazo[j] = t; }
    var gt = null, cnt = el("span"), barra = el("div", { class: "arb-barra" }, [el("i")]);
    var caja = el("div", { class: "cls-caja" }), globo = el("div", { class: "arb-globo", "aria-live": "polite" }), zona = el("div", { class: "arb-zona" });
    var cerrar = el("button", { type: "button", class: "arb-cerrar", text: "✕ Cerrar" });
    var pant = el("div", { class: "arbol-pantalla", role: "dialog", "aria-label": b.titulo }, [
      el("div", { class: "arb-cab" }, [el("b", { text: "🃏 Actividad" }), cerrar]),
      el("div", { class: "arb-franja" }, [el("div", { class: "arb-lema", text: b.lema || "" }), el("div", { class: "arb-prog" }, [cnt, barra])]),
      el("div", { class: "arb-arbol" }, [caja, globo]), zona]);
    document.body.appendChild(pant); document.body.classList.add("sin-scroll");
    cerrar.addEventListener("click", function () { pant.remove(); document.body.classList.remove("sin-scroll"); var y = window.scrollY; router(); window.scrollTo(0, y); });
    function msg(h, k) { globo.innerHTML = h; globo.className = "arb-globo ver " + k; clearTimeout(gt); gt = setTimeout(function () { globo.classList.remove("ver"); }, 3800); }
    function guardarC() { var v = clsEscribir(puestos, fallos, todas.length); guardar(claveResp(p.id), v); enviarRespuesta(ctx.s, p, v, null); }
    function pintar() {
      caja.innerHTML = ""; caja.appendChild(clsCestas(b, puestos));
      cnt.textContent = puestos.length + " / " + todas.length; barra.firstChild.style.width = (puestos.length / todas.length * 100) + "%";
      zona.innerHTML = "";
      if (!mazo.length) { zona.appendChild(el("div", { class: "arb-fin" }, [el("b", { text: "🎉 ¡Hecho! " + (b.final || "") })])); return; }
      var n = mazo[0], falloAqui = false, g = clsGrupo(b, n);
      var botones = b.grupos.map(function (gr, k) { return el("button", { type: "button", class: "arb-btn cls-b" + k, text: gr.icono + " " + gr.corto }); });
      zona.appendChild(el("div", { class: "arb-carta" }, [el("span", { class: "quedan", text: "quedan " + mazo.length }), el("b", { class: "cls-carta-txt", text: n }), el("small", { text: b.pregunta || "¿Qué tipo de alegría es?" })]));
      zona.appendChild(el("div", { class: "arb-btns" + (b.grupos.length > 2 ? " cls-muchos" : "") }, botones));
      botones.forEach(function (bt, k) {
        bt.addEventListener("click", function () {
          if (k === g) {
            puestos.push(n); mazo.shift(); guardarC();
            msg("✅ <b>¡Bien!</b> " + escH(b.grupos[g].bien || ""), "bien"); pintar();
          } else {
            if (!falloAqui && fallos.indexOf(n) < 0) { fallos.push(n); guardarC(); }
            falloAqui = true; bt.disabled = true; bt.classList.add("tachado");
            msg("🤔 <b>Piénsalo otra vez.</b> " + escH(b.grupos[g].pista || "") + (b.grupos.length > 2 ? " Prueba con otra fecha." : " Pulsa la otra opción."), "mal");
          }
        });
      });
    }
    pintar();
  }
  function clasificarDirecto(b, porId, s) {
    var sec = el("section", { class: "tarjeta arbol-cat" });
    sec._pintar = function (s2) {
      var p = porId[b.id], todas = clsTodas(b), rs = p ? respuestasDe(s2, p.id) : [];
      var bien = {}, int = {}, fal = {}, term = 0, sB = 0, sI = 0;
      rs.forEach(function (r) {
        var e = arbLeer(r.valor); if (e.puestos.length >= todas.length) term++;
        todas.forEach(function (n) {
          var pp = e.puestos.indexOf(n) >= 0, f = e.fallos.indexOf(n) >= 0;
          if (pp || f) { int[n] = (int[n] || 0) + 1; sI++; }
          if (pp && !f) { bien[n] = (bien[n] || 0) + 1; sB++; }
          if (f) fal[n] = (fal[n] || 0) + 1;
        });
      });
      function pct(n) { return int[n] ? Math.round((bien[n] || 0) / int[n] * 100) : null; }
      var col = function (n) { var q = pct(n); return q == null ? "#b9b2a6" : q >= 85 ? "#4f8f45" : q >= 65 ? "#e8b04b" : "#c8323c"; };
      col.p = function (n) { var q = pct(n); return q == null ? "–" : q + "%"; };
      col.extra = function (n) { var q = pct(n); return q == null ? "Aún nadie" : q + "% acertó a la primera (" + (bien[n] || 0) + " de " + int[n] + ")"; };
      var conf = Object.keys(fal).sort(function (a, c) { return fal[c] - fal[a]; }).slice(0, 5);
      sec.innerHTML = "";
      sec.appendChild(el("span", { class: "etiqueta", text: "🃏 " + b.titulo + " · en directo" }));
      var ori = p ? bloqueOrientacion(s2, p) : null; if (ori) sec.appendChild(ori);
      sec.appendChild(el("div", { class: "arb-kpis", style: "margin:8px 0" }, [
        el("div", null, [el("b", { text: String(rs.length) }), el("small", { text: "lo han empezado" })]),
        el("div", null, [el("b", { text: String(term) }), el("small", { text: "lo han terminado" })]),
        el("div", null, [el("b", { text: sI ? Math.round(sB / sI * 100) + "%" : "–" }), el("small", { text: "bien a la primera" })])]));
      sec.appendChild(clsCestas(b, todas, col));
      sec.appendChild(el("div", { class: "arb-c", style: "margin-top:8px" }, [el("h5", { text: "Lo que más han dudado (para comentarlo)" })].concat(conf.length ? conf.map(function (n) { return el("p", { class: "arb-porq", text: n + " · " + fal[n] + (fal[n] === 1 ? " fallo" : " fallos") }); }) : [el("p", { class: "fecha", text: "Todavía nada." })])));
      sec.appendChild(el("p", { class: "fecha", text: "Verde: casi todos bien · amarillo: regular · rojo: lo han dudado. Se actualiza solo cada 10 segundos." }));
    };
    sec._pintar(s);
    return sec;
  }

  function materialAlumno(cont, s, clave, opciones) {
    opciones = opciones || {};
    if (s.contenido && s.contenido.lema) cont.appendChild(el("p", { class: "lema", text: s.contenido.lema }));
    if (s.contenido && s.contenido.objetivo) cont.appendChild(el("section", { class: "tarjeta" }, [el("b", { text: "Objetivo" }), el("p", { text: s.contenido.objetivo, style: "margin:6px 0 0" })]));
    if (opciones.botonResponder) cont.appendChild(opciones.botonResponder);
    var bloques = (s.contenido && s.contenido.bloques) || [];
    var videoEnSuSitio = bloques.some(function (b) { return b.tipo === "video"; });
    if (s.video && !videoEnSuSitio) cont.appendChild(bloqueVideo(s.video, clave));
    var enLinea = bloques.some(function (b) { return b.tipo === "pregunta"; });
    var ctx = { s: s, modo: opciones.modo || "joven", abierta: !!opciones.abierta, enviada: !!opciones.enviada };
    var porId = {}; s.preguntas.forEach(function (p) { porId[p.id] = p; });
    bloques.forEach(function (b) {
      if (b.tipo === "video") { if (s.video) cont.appendChild(el("section", null, [b.titulo ? el("h2", { text: b.titulo }) : null, bloqueVideo(s.video, clave)])); return; }
      if (b.tipo === "clasificar") { cont.appendChild(ctx.modo === "directo" ? clasificarDirecto(b, porId, s) : clasificarJoven(b, porId, ctx)); return; }
      if (b.tipo === "arbol") { cont.appendChild(ctx.modo === "directo" ? arbolDirecto(b, porId, s) : arbolJoven(b, porId, ctx)); return; }
      if (b.tipo === "pregunta") {
        if (porId[b.id]) {
          var nodo = ctx.modo === "directo" ? preguntaDirecto(porId[b.id], s) : preguntaEnLinea(porId[b.id], ctx);
          if (b.ideas && b.ideas.length) { var ide = ideasPregunta(b, nodo, ctx), campo = nodo.querySelector(".campo, .resp-directo"); if (campo) nodo.insertBefore(ide, campo); else nodo.appendChild(ide); }
          cont.appendChild(nodo);
        }
        return;
      }
      if (b.tipo === "dialogo" && b.grupos.length === 1 && b.grupos[0].ids) { cont.appendChild(ctx.modo === "directo" ? dialogoDirecto(b.grupos[0], porId, s) : dialogoEnLinea(b.grupos[0], porId, ctx)); return; }
      var n = bloque(b); if (n) cont.appendChild(n);
    });
    if (!enLinea && !opciones.ocultarActividades && ctx.modo !== "directo") {
      var vf = s.preguntas.filter(function (p) { return p.tipo === "vf"; });
      var txt = s.preguntas.filter(function (p) { return p.tipo !== "vf"; });
      if (vf.length || txt.length) cont.appendChild(el("h2", { text: "Actividades de la sesión" }));
      if (vf.length) {
        cont.appendChild(el("p", { class: "fecha", text: "Cuestionario de verdadero o falso: al responder verás si has acertado. Nadie ve tus respuestas." }));
        vf.forEach(function (p) { cont.appendChild(preguntaVF(p, true)); });
      }
      if (txt.length) cont.appendChild(el("section", { class: "tarjeta" }, [el("b", { text: "Preguntas para responder" }), el("ul", { class: "puntos" }, txt.map(function (p) { return el("li", { text: p.enunciado }); }))]));
    }
  }

  /* ---------- Responder dentro del programa de la sesión ---------- */
  function claveResp(pid) { return "confi_r_" + (DATOS ? DATOS.grupo : "") + "_" + pid; }
  function envioDe(s) {
    var k = "confi_envio_" + DATOS.grupo + "_" + s.id, v = leer(k);
    if (!v) {
      v = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
      guardar(k, v);
    }
    return v;
  }
  var pendientes = {};
  function enviarRespuesta(s, p, valor, estado) {
    if (estado) estado.textContent = "Guardando…";
    pendientes[p.id] = { s: s, p: p, valor: valor };
    return rpc("guardar_respuesta", { p_codigo: leer("confi_codigo"), p_sesion: s.id, p_envio: envioDe(s), p_pregunta: p.id, p_valor: valor })
      .then(function () { delete pendientes[p.id]; if (estado) estado.textContent = valor.trim() ? "✓ Guardada" : ""; return true; })
      .catch(function (e) {
        if (/formulario_cerrado/.test(e.message)) { delete pendientes[p.id]; if (estado) estado.textContent = "🔒 La sesión se ha cerrado"; }
        else if (estado) estado.textContent = "⚠ Sin conexión: se guardará en cuanto vuelva";
        return false;
      });
  }
  function reintentarPendientes() {
    Object.keys(pendientes).forEach(function (k) { var x = pendientes[k]; enviarRespuesta(x.s, x.p, x.valor, null); });
  }
  function campoTexto(p, ctx) {
    var cont = el("div", { class: "campo" });
    var mia = leer(claveResp(p.id)) || "";
    if (ctx.modo === "vista") return null;
    if (ctx.abierta) {
      var dial = p.clase === "dialogo";
      var ta = el("textarea", { maxlength: "2000", "aria-label": p.enunciado, placeholder: dial ? "Si quieres, escribe aquí tu opinión…" : "Escribe aquí tu respuesta…" });
      ta.value = mia;
      var estado = el("span", { class: "estado-guardado", text: mia ? "✓ Guardada" : "" });
      var t = null;
      ta.addEventListener("input", function () {
        guardar(claveResp(p.id), ta.value); estado.textContent = "…";
        clearTimeout(t); t = setTimeout(function () { enviarRespuesta(ctx.s, p, ta.value, estado); }, 1200);
      });
      ta.addEventListener("blur", function () { clearTimeout(t); if ((leer(claveResp(p.id)) || "") !== ta.dataset.enviado) { ta.dataset.enviado = ta.value; enviarRespuesta(ctx.s, p, ta.value, estado); } });
      ta.dataset.enviado = mia;
      cont.appendChild(el("span", { class: "etiqueta-abierta", text: dial ? "✏️ Si quieres, escribe tu opinión" : "✏️ Escribe tu respuesta" + (p.opcional ? " (opcional)" : "") }));
      cont.appendChild(ta); cont.appendChild(estado);
      return cont;
    }
    if (mia) { cont.appendChild(el("p", { class: "mi-respuesta" }, [el("b", { text: "Tu respuesta: " }), mia])); return cont; }
    return null;
  }
  function preguntaEnLinea(p, ctx) {
    var abiertaYa = ctx.abierta && ctx.modo !== "vista";
    var etiqueta = "✏️ Pregunta para responder" + (p.opcional ? " · opcional" : "");
    if (p.tipo === "vf") {
      var mia = ctx.modo === "vista" ? null : leer(claveResp(p.id));
      var estadoVF = el("span", { class: "estado-guardado" });
      if (abiertaYa) {
        /* En curso: puede cambiar la respuesta; la solución se verá cuando el catequista envíe las respuestas */
        var cajaA = preguntaVF(p, false, function (v) {
          guardar(claveResp(p.id), v);
          enviarRespuesta(ctx.s, p, v, estadoVF).then(function (ok) { if (ok) estadoVF.textContent = "✓ Guardada. Puedes cambiarla mientras la sesión esté en curso."; });
        });
        cajaA.classList.add("abierta");
        cajaA.insertBefore(el("span", { class: "etiqueta-abierta", text: "✏️ Verdadero o falso: elige tu respuesta" }), cajaA.firstChild);
        if (mia) { var bt = cajaA.querySelector('[data-v="' + mia + '"]'); if (bt) bt.setAttribute("aria-pressed", "true"); estadoVF.textContent = "✓ Guardada. Puedes cambiarla mientras la sesión esté en curso."; }
        cajaA.appendChild(estadoVF);
        return cajaA;
      }
      if (ctx.modo !== "vista" && (mia || ctx.enviada)) {
        var cajaC = preguntaVF(p, !mia, null);
        cajaC.insertBefore(el("span", { class: "etiqueta", text: "Verdadero o falso" }), cajaC.firstChild);
        if (mia && ctx.enviada) cajaC._corregir(mia);
        else if (mia) {
          cajaC.querySelectorAll("button").forEach(function (o) { o.disabled = true; o.setAttribute("aria-pressed", o.getAttribute("data-v") === mia ? "true" : "false"); });
          cajaC.appendChild(el("p", { class: "fecha", text: "La solución aparecerá cuando tu catequista envíe las respuestas del grupo." }));
        }
        return cajaC;
      }
      return el("section", { class: "tarjeta pregunta-linea" }, [el("span", { class: "etiqueta", text: "Verdadero o falso" }), el("b", { text: p.enunciado }),
        el("p", { class: "fecha", style: "margin:6px 0 0", text: ctx.modo === "vista" ? "Los jóvenes responden aquí cuando la sesión está en curso." : "🔒 Se podrá responder cuando tu catequista inicie la sesión." })]);
    }
    var c = el("section", { class: "tarjeta pregunta-linea" + (abiertaYa ? " abierta" : "") }, [el("span", { class: "etiqueta", text: etiqueta }), el("b", { text: p.enunciado })]);
    var campo = campoTexto(p, ctx);
    if (campo) c.appendChild(campo);
    else if (!ctx.abierta) c.appendChild(el("p", { class: "fecha", style: "margin:6px 0 0", text: ctx.modo === "vista" ? "Los jóvenes responden aquí cuando la sesión está en curso." : "🔒 Se podrá responder cuando tu catequista inicie la sesión." }));
    return c;
  }
  function dialogoEnLinea(g, porId, ctx) {
    var abiertaYa = ctx.abierta && ctx.modo !== "vista";
    var c = el("section", { class: "tarjeta dialogo" + (abiertaYa ? " abierta" : "") }, [el("span", { class: "etiqueta", text: "💬 Para dialogar · " + g.momento })]);
    g.ids.forEach(function (id, i) {
      var p = porId[id] || { id: id, enunciado: g.preguntas[i], clase: "dialogo" };
      var d = el("div", { class: "pdial" }, [el("p", { class: "enun-dial", text: "• " + p.enunciado })]);
      var campo = campoTexto(p, ctx); if (campo) d.appendChild(campo);
      c.appendChild(d);
    });
    return c;
  }
  /* Comprobación en vivo: si el catequista abre o cierra la sesión, el móvil cambia solo */
  var vigilancia = null;
  function vigilar() {
    if (vigilancia) return;
    vigilancia = setInterval(function () {
      if (!DATOS || !leer("confi_codigo") || !/^#\/joven/.test(location.hash)) return;
      rpc("estado_grupo", { p_codigo: leer("confi_codigo") }).then(function (r) {
        reintentarPendientes();
        if (String(r.sesion_abierta) !== String(DATOS.sesion_abierta)) {
          var activo = document.activeElement && document.activeElement.tagName === "TEXTAREA" && r.sesion_abierta != null;
          DATOS.sesion_abierta = r.sesion_abierta;
          if (!activo) { var y = window.scrollY; router(); window.scrollTo(0, y); }
        }
      }).catch(function () {});
    }, 8000);
  }

  /* =====================================================================
     DEPARTAMENTO DEL JOVEN
     ===================================================================== */
  function abierta(s) { return DATOS.sesion_abierta != null && Number(DATOS.sesion_abierta) === Number(s.numero); }
  function claveEnviado(s) { return "confi_enviado_" + DATOS.grupo + "_" + s.id; }
  function jovenInicio() {
    cabecera("joven"); limpiar();
    app.appendChild(el("div", { class: "inicio-cab" }, [el("div", null, [el("span", { class: "etiqueta", text: "🎒 Departamento del joven · Grupo " + DATOS.grupo }), el("h1", { text: "Hola 👋" })])]));
    var ab = DATOS.material.filter(abierta)[0];
    var franja = el("div", { class: "inicio-franja" });
    var cj = coronaDeLasSesiones(DATOS.material); if (cj) franja.appendChild(coronaAdviento(cj, "franja"));
    if (ab) franja.appendChild(el("a", { class: "franja-grupo curso enlace-curso", href: "#/joven/sesion/" + ab.numero }, [el("b", { text: "🟢 Sesión " + ab.numero + " en curso" }), el("span", { text: "Toca para entrar y responder →" })]));
    if (franja.childNodes.length) app.appendChild(franja);
    var ult = DATOS.material.reduce(function (m, s) { return s.numero > m ? s.numero : m; }, 0);
    var dest = ab ? ab.numero : ult;
    app.appendChild(el("h2", { class: "inicio-h2", text: "📘 Material de catequesis" }));
    var rej = el("div", { class: "rejilla-sesiones" });
    DATOS.material.slice().sort(function (a, b) { return a.numero - b.numero; }).forEach(function (s) {
      rej.appendChild(el("div", { class: "tarjeta-sesion" + (s.numero === dest ? " destacada" : "") }, [
        el("a", { class: "ts-principal", href: "#/joven/sesion/" + s.numero }, [
          el("span", { class: "ts-num", text: String(s.numero) }),
          el("div", { class: "ts-txt" }, [
            el("span", { class: "etiqueta", text: "Sesión " + s.numero + (abierta(s) ? " · HOY" : "") }),
            el("b", { class: "ts-titulo", text: s.titulo })])])]));
    });
    app.appendChild(rej);
    var res = DATOS.resultados.slice().sort(function (a, b) { return a.sesion - b.sesion; });
    app.appendChild(el("h2", { class: "inicio-h2", text: "📊 Lo que hemos compartido como grupo" }));
    if (!res.length) app.appendChild(el("p", { class: "fecha", text: "Tu catequista publicará aquí el resumen de cada sesión." }));
    var rej2 = el("div", { class: "rejilla-sesiones" });
    res.forEach(function (r) {
      rej2.appendChild(el("div", { class: "tarjeta-sesion resultado" }, [el("a", { class: "ts-principal", href: "#/joven/grupo/" + r.sesion }, [
        el("span", { class: "ts-num", text: "📊" }),
        el("div", { class: "ts-txt" }, [el("span", { class: "etiqueta", text: "Sesión " + r.sesion + (r.fecha ? " · " + fechaMini(r.fecha) : "") }), el("b", { class: "ts-titulo", text: r.titulo })])])]));
    });
    app.appendChild(rej2);
  }
  function jovenSesion(num) {
    var s = DATOS.material.filter(function (x) { return String(x.numero) === String(num); })[0];
    cabecera("joven"); limpiar();
    app.appendChild(migas("#/joven", "← Inicio"));
    if (!s) { app.appendChild(el("p", { class: "vacio", text: "No encuentro esa sesión." })); return; }
    barraSesiones(DATOS.material, s.numero, function (x) { return "#/joven/sesion/" + x.numero; });
    app.appendChild(el("span", { class: "etiqueta", text: "📘 Material · Sesión " + s.numero }));
    app.appendChild(el("h1", { text: s.titulo }));
    if (DATOS.resultados.some(function (r) { return r.sesion === s.numero; })) app.appendChild(el("a", { class: "boton suave", href: "#/joven/grupo/" + s.numero, style: "margin:8px 0", text: "📊 Lo que compartimos en esta sesión" }));
    var enviada = DATOS.resultados.some(function (r) { return r.sesion === s.numero; });
    var enLinea = ((s.contenido && s.contenido.bloques) || []).some(function (b) { return b.tipo === "pregunta"; });
    if (enLinea) {
      if (abierta(s)) app.appendChild(el("section", { class: "aviso-verde" }, [el("b", { text: "🟢 Sesión en curso: ya puedes responder" }), el("p", { style: "margin:4px 0 0", text: "Escribe en cada pregunta según vaya avanzando la sesión. Cada respuesta se guarda sola. Son anónimas." })]));
      materialAlumno(app, s, DATOS.clave_video, { modo: "joven", abierta: abierta(s), enviada: enviada });
    } else {
      var boton = abierta(s) ? el("a", { class: "boton oro", href: "#/joven/sesion/" + s.numero + "/responder", style: "margin:8px 0 16px", text: leer(claveEnviado(s)) ? "✏️  Ya has respondido: revisar o cambiar" : "✍️  Responder a las preguntas de hoy" }) : null;
      materialAlumno(app, s, DATOS.clave_video, { botonResponder: boton, ocultarActividades: abierta(s) || !enviada });
      if (!abierta(s) && !enviada) app.appendChild(el("p", { class: "aviso-cat", text: "🔒 Las actividades y el cuestionario de esta sesión aparecerán cuando tu catequista inicie la sesión." }));
    }
    pon(app, anteriorSiguiente(DATOS.material, s.numero, function (x) { return "#/joven/sesion/" + x.numero; }));
  }
  function jovenGrupo(num) {
    var r = DATOS.resultados.filter(function (x) { return String(x.sesion) === String(num); })[0];
    cabecera("joven"); limpiar();
    app.appendChild(migas("#/joven", "← Inicio"));
    if (!r) { app.appendChild(el("p", { class: "vacio", text: "Todavía no hay resumen de esta sesión." })); return; }
    var pubs = DATOS.resultados.map(function (x) { return { numero: x.sesion, titulo: x.titulo }; });
    barraSesiones(pubs, r.sesion, function (x) { return "#/joven/grupo/" + x.numero; });
    app.appendChild(el("span", { class: "etiqueta", text: "📊 Grupo " + DATOS.grupo + " · Sesión " + r.sesion }));
    app.appendChild(el("h1", { text: r.titulo }));
    app.appendChild(el("a", { class: "boton suave", href: "#/joven/sesion/" + r.sesion, style: "margin:8px 0", text: "📘 Ver el material de esta sesión" }));
    if (r.fecha) app.appendChild(el("p", { class: "fecha", text: fechaBonita(r.fecha) }));
    app.appendChild(el("p", { text: "Lo que compartimos entre todos. Siempre de forma anónima." }));
    ((r.contenido && r.contenido.bloques) || []).forEach(function (b) { var n = bloque(b); if (n) app.appendChild(n); });
    var s = DATOS.material.filter(function (x) { return x.numero === r.sesion; })[0];
    if (s && r.respuestas && r.respuestas.length) respuestasGrupo(app, s, r.respuestas, r.envios);
    if (r.sobres.length) app.appendChild(sobres(r.sobres));
    pon(app, anteriorSiguiente(pubs, r.sesion, function (x) { return "#/joven/grupo/" + x.numero; }));
  }
  /* Respuestas validadas por el catequista: agrupadas por pregunta, sin saber de quién es cada una */
  function respuestasGrupo(cont, s, respuestas, envios) {
    var porP = {};
    respuestas.forEach(function (x) { (porP[x.pregunta] = porP[x.pregunta] || []).push(x.valor); });
    cont.appendChild(el("h2", { text: "Lo que respondimos" }));
    if (envios) cont.appendChild(el("div", { class: "cifras" }, [el("div", { class: "cifra" }, [el("b", { text: String(envios) }), el("span", { text: envios === 1 ? "joven respondió" : "jóvenes respondieron" })])]));
    var vf = s.preguntas.filter(function (p) { return p.tipo === "vf" && porP[p.id]; });
    if (vf.length) cont.appendChild(el("section", { class: "tarjeta" }, [el("b", { text: "Aciertos del grupo en el verdadero o falso" })].concat(vf.map(function (p) {
      var rs = porP[p.id]; return barraFila(p.enunciado, rs.filter(function (v) { return v === p.correcta; }).length, rs.length);
    }))));
    s.preguntas.filter(function (p) { return p.tipo !== "vf" && porP[p.id] && p.clase !== "arbol" && p.clase !== "clasificar"; }).forEach(function (p) {
      cont.appendChild(el("section", { class: "tarjeta" }, [el("b", { text: (p.clase === "dialogo" ? "💬 " : "") + p.enunciado }), el("ul", { class: "puntos" }, porP[p.id].map(function (v) { return el("li", { text: v }); }))]));
    });
  }
  function jovenResponder(num) {
    var s = DATOS.material.filter(function (x) { return String(x.numero) === String(num); })[0];
    cabecera("joven"); limpiar();
    if (!s || !abierta(s)) { app.appendChild(migas("#/joven", "← Inicio")); app.appendChild(el("p", { class: "vacio", text: "Las preguntas de esta sesión ya están cerradas." })); return; }
    app.appendChild(migas("#/joven/sesion/" + s.numero, "← Volver a la sesión"));
    app.appendChild(el("h1", { text: "Tus respuestas · Sesión " + s.numero }));
    app.appendChild(el("p", { text: "Son anónimas: nadie sabrá quién ha escrito cada respuesta. Después de la sesión, tu catequista las revisará y el grupo podrá leerlas, sin nombres. Contesta con sinceridad." }));
    var previas = null;
    try { previas = JSON.parse(leer(claveEnviado(s) + "_resp") || "null"); } catch (e) {}
    var envioPrevio = leer(claveEnviado(s) + "_envio");
    if (previas) app.appendChild(el("p", { class: "aviso-cat", text: "Ya enviaste tus respuestas. Tu catequista ha abierto la sesión: puedes cambiar lo que quieras y volver a enviarlas. Se sustituirán las anteriores." }));
    var resp = previas ? Object.assign({}, previas) : {}, cajasVF = {};
    var form = el("form");
    var pregs = s.preguntas.filter(function (p) { return !/^(arbol|clasificar)/.test(p.clase || ""); });
    pregs.forEach(function (p) {
      if (p.tipo === "vf") {
        var c = preguntaVF(p, false, function (v) { resp[p.id] = v; }); cajasVF[p.id] = c; form.appendChild(c);
        if (resp[p.id]) { var bt = c.querySelector('[data-v="' + resp[p.id] + '"]'); if (bt) bt.setAttribute("aria-pressed", "true"); }
      } else {
        var id = "p" + p.id, ta = el("textarea", { id: id, maxlength: "2000" });
        if (resp[p.id]) ta.value = resp[p.id];
        ta.addEventListener("input", function () { resp[p.id] = ta.value; });
        form.appendChild(el("div", { class: "pregunta tarjeta" }, [el("label", { for: id }, [p.enunciado, p.opcional ? el("span", { class: "opc", text: " (opcional)" }) : null]), ta]));
      }
    });
    var msg = el("p", { class: "error" });
    var boton = el("button", { class: "boton", type: "submit", text: previas ? "Volver a enviar mis respuestas" : "Enviar mis respuestas" });
    form.appendChild(msg); form.appendChild(boton);
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var faltan = pregs.filter(function (p) { return !p.opcional && !(resp[p.id] && String(resp[p.id]).trim()); });
      if (faltan.length) { msg.textContent = "Te falta responder " + faltan.length + (faltan.length === 1 ? " pregunta." : " preguntas."); return; }
      boton.disabled = true; boton.textContent = "Enviando…"; msg.textContent = "";
      rpc("enviar_respuestas", { p_codigo: leer("confi_codigo"), p_sesion: s.id, p_respuestas: resp, p_envio: envioPrevio || null }).then(function (r) {
        guardar(claveEnviado(s), "1");
        guardar(claveEnviado(s) + "_resp", JSON.stringify(resp));
        if (r && r.envio) guardar(claveEnviado(s) + "_envio", r.envio);
        Object.keys(cajasVF).forEach(function (k) { cajasVF[k]._corregir(resp[k]); });
        form.querySelectorAll("textarea").forEach(function (t) { t.disabled = true; });
        boton.remove();
        form.insertBefore(el("div", { class: "tarjeta gracias" }, [el("b", { text: "¡Gracias! 🙌" }), el("p", { text: "Tus respuestas se han enviado. Abajo puedes ver las correcciones." })]), form.firstChild);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }).catch(function (e) {
        boton.disabled = false; boton.textContent = "Enviar mis respuestas";
        msg.textContent = /formulario_cerrado/.test(e.message) ? "Las preguntas de esta sesión ya están cerradas." : "No se ha podido enviar. Revisa tu conexión e inténtalo otra vez.";
      });
    });
    app.appendChild(form);
  }

  /* =====================================================================
     DEPARTAMENTO DEL CATEQUISTA
     ===================================================================== */
  function codCat() { return leerS("confi_cat"); }
  function recargarCat() { return cargarCat(codCat()); }
  function fechaMini(f) { var d = new Date(String(f).slice(0, 10) + "T12:00:00"); return isNaN(d) ? "" : d.getDate() + " " + ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][d.getMonth()]; }
  function catInicio() {
    cabecera("cat"); limpiar();
    var cab = el("div", { class: "inicio-cab" }, [el("div", null, [el("span", { class: "etiqueta", text: "📋 Departamento del catequista" }), el("h1", { text: "Hola, catequista" })])]);
    app.appendChild(cab);
    var franja = el("div", { class: "inicio-franja" });
    var cc = coronaDeLasSesiones(CAT.material); if (cc) franja.appendChild(coronaAdviento(cc, "franja"));
    CAT.grupos.forEach(function (g) {
      franja.appendChild(el("div", { class: "franja-grupo" + (g.sesion_abierta ? " curso" : "") }, [
        el("b", { text: "Grupo " + g.nombre }),
        el("span", { text: g.sesion_abierta ? "🟢 Sesión " + g.sesion_abierta + " en curso" : "⚪ Ninguna sesión en curso" })]));
    });
    app.appendChild(franja);
    /* La sesión destacada: la que está en curso o, si no hay, la última */
    var abiertas = CAT.grupos.map(function (g) { return Number(g.sesion_abierta); }).filter(Boolean);
    var ult = CAT.material.reduce(function (m, s) { return s.numero > m ? s.numero : m; }, 0);
    var dest = abiertas.length ? abiertas[0] : ult;
    app.appendChild(el("h2", { class: "inicio-h2", text: "Sesiones" }));
    var rej = el("div", { class: "rejilla-sesiones" });
    CAT.material.slice().sort(function (a, b) { return a.numero - b.numero; }).forEach(function (s) {
      var estados = CAT.grupos.map(function (g) {
        var x = datosGrupoSesion(g, s);
        return estadoSesion(g, s, x).texto + " · " + (x.envios || 0) + " resp." + (x.publicado ? " · enviadas ✓" : "");
      }).join(" · ");
      var esDest = s.numero === dest, enCurso = abiertas.indexOf(s.numero) >= 0;
      var tarjeta = el("div", { class: "tarjeta-sesion" + (esDest ? " destacada" : "") }, [
        el("a", { class: "ts-principal", href: "#/catequista/sesion/" + s.numero + "/" + (enCurso ? "directo" : "preparar") }, [
          el("span", { class: "ts-num", text: String(s.numero) }),
          el("div", { class: "ts-txt" }, [
            el("span", { class: "etiqueta", text: "Sesión " + s.numero + (s.fecha ? " · " + fechaMini(s.fecha) : "") + (esDest ? (enCurso ? " · EN CURSO" : " · ÚLTIMA") : "") }),
            el("b", { class: "ts-titulo", text: s.titulo }),
            el("span", { class: "ts-estado", text: estados })])]),
        el("div", { class: "ts-accesos" }, [["preparar", "📖 Preparar"], ["directo", "▶ Directo"], ["revisar", "✅ Revisar"], ["balance", "📊 Balance"]].map(function (p) {
          return el("a", { href: "#/catequista/sesion/" + s.numero + "/" + p[0], text: p[1] });
        }))]);
      rej.appendChild(tarjeta);
    });
    app.appendChild(rej);
    var bHist = el("button", { class: "boton suave pequeno", type: "button", style: "margin-top:18px", text: "⬇ Descargar todo el histórico (Excel)" });
    bHist.addEventListener("click", descargarHistorico);
    app.appendChild(bHist);
    app.appendChild(el("p", { class: "fecha", text: "Todas las sesiones, grupos, respuestas y valoraciones en un archivo. Guárdalo de vez en cuando como copia de seguridad." }));
  }
  var PESTANAS = [["preparar", "📖 Preparar"], ["directo", "▶ En directo"], ["revisar", "✅ Revisar y enviar"], ["balance", "📊 Balance"]];
  var ANTIGUAS = { guion: "preparar", dialogo: "directo", alumno: "directo", respuestas: "revisar" };
  var refresco = null;
  function catSesion(num, pest) {
    var s = CAT.material.filter(function (x) { return String(x.numero) === String(num); })[0];
    cabecera("cat"); limpiar();
    app.appendChild(migas("#/catequista", "← Departamento del catequista"));
    if (!s) { app.appendChild(el("p", { class: "vacio", text: "No encuentro esa sesión." })); return; }
    pest = ANTIGUAS[pest] || pest;
    if (!pest) pest = CAT.grupos.some(function (g) { return Number(g.sesion_abierta) === s.numero; }) ? "directo" : "preparar";
    barraSesiones(CAT.material, s.numero, function (x) { return "#/catequista/sesion/" + x.numero + "/" + pest; });
    app.appendChild(el("span", { class: "etiqueta", text: "📋 Catequista · Sesión " + s.numero }));
    app.appendChild(el("h1", { text: s.titulo }));
    CAT.grupos.forEach(function (g) { app.appendChild(controlSesion(g, s)); });
    barraFija(s, pest);
    var cont = el("div");
    app.appendChild(cont);
    var m = s.catequista || {};
    if (pest === "preparar") catGuion(cont, m);
    else if (pest === "directo") catDirecto(cont, s);
    else if (pest === "revisar") catRespuestas(cont, s);
    else if (pest === "balance") catBalance(cont, s);
    pon(app, anteriorSiguiente(CAT.material, s.numero, function (x) { return "#/catequista/sesion/" + x.numero + "/" + pest; }));
  }
  /* Barra fija y compacta: pestañas + estado de la sesión, siempre visibles al bajar */
  var PEST_CORTAS = { preparar: ["📖", "Preparar"], directo: ["▶", "Directo"], revisar: ["✅", "Revisar"], balance: ["📊", "Balance"] };
  function barraFija(s, pest) {
    var pf = document.getElementById("pestanas-fijas");
    if (!pf) return;
    pf.innerHTML = ""; pf.hidden = false; document.body.classList.add("con-pestanas");
    PESTANAS.forEach(function (p) {
      var c = PEST_CORTAS[p[0]];
      pf.appendChild(el("a", { href: "#/catequista/sesion/" + s.numero + "/" + p[0], class: p[0] === pest ? "activa" : null, title: p[1] }, [el("span", { class: "ico", text: c[0] }), el("span", { class: "txt", text: c[1] })]));
    });
    CAT.grupos.forEach(function (g) {
      var x = datosGrupoSesion(g, s), e = estadoSesion(g, s, x);
      var b = el("button", { type: "button", class: "pf-btn " + e.clave, text: e.clave === "curso" ? "🔒 Cerrar" : e.clave === "cerrada" ? "🔓 Reabrir" : "▶ Iniciar" });
      var seguro = null;
      b.addEventListener("click", function () {
        if (e.clave === "curso" && !seguro) {
          b.textContent = "¿Seguro? Pulsa otra vez"; b.classList.add("aviso");
          seguro = setTimeout(function () { seguro = null; b.textContent = "🔒 Cerrar"; b.classList.remove("aviso"); }, 4000);
          return;
        }
        clearTimeout(seguro);
        cambiarSesion(g, e.clave === "curso" ? null : s.numero, b, s, e.clave === "curso" ? pest : "directo");
      });
      pf.appendChild(el("div", { class: "pf-estado" }, [el("span", { class: "pf-txt", text: e.texto }), b]));
    });
  }
  /* Ideas para completar una frase (desplegable): se pueden tocar y se copian en la respuesta */
  function ideasPregunta(b, nodo, ctx) {
    var puede = ctx.modo !== "directo" && ctx.modo !== "vista" && ctx.abierta;
    var aviso = el("span", { class: "estado-guardado" });
    var d = el("details", { class: "ideas" }, [
      el("summary", { text: "💡 ¿No sabes qué poner? Toca aquí y verás ideas que te pueden ayudar" }),
      el("p", { class: "ideas-ayuda", text: puede ? "Si una idea coincide con lo que piensas, tócala y se copiará en tu respuesta. Después puedes cambiarla o completarla con tus palabras: lo mejor es que hable de tu vida." : "Ideas para ayudar a completar la frase. Cuando la sesión esté en curso, al tocar una se copia en la respuesta." }),
      el("p", { class: "ideas-inicio", text: (b.ideas_inicio || "") + "…" })]);
    var lista = el("div", { class: "ideas-lista" });
    b.ideas.forEach(function (t) {
      var x = el("button", { type: "button", "aria-pressed": "false", text: "…" + t });
      if (!puede) x.disabled = true;
      x.addEventListener("click", function () {
        var ta = nodo.querySelector("textarea"); if (!ta) return;
        ta.value = t; ta.dispatchEvent(new Event("input")); ta.dispatchEvent(new Event("blur"));
        lista.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", o === x ? "true" : "false"); });
        aviso.textContent = "✓ Copiada en tu respuesta. Puedes cambiarla si quieres.";
      });
      lista.appendChild(x);
    });
    d.appendChild(lista); d.appendChild(aviso);
    return d;
  }
  /* ---------- ▶ En directo: el mismo programa que el joven, con orientaciones y respuestas en vivo ---------- */
  var orientacionesAbiertas = {};
  function respuestasDe(s, pid) {
    var out = [];
    CAT.grupos.forEach(function (g) { datosGrupoSesion(g, s).respuestas.forEach(function (r) { if (r.pregunta === pid) out.push(r); }); });
    return out;
  }
  function pintarRespuestas(caja, s, p) {
    var rs = respuestasDe(s, p.id), abiertaAlguna = CAT.grupos.some(function (g) { return Number(g.sesion_abierta) === s.numero; });
    caja.innerHTML = "";
    if (!rs.length) { caja.appendChild(el("p", { class: "fecha", text: abiertaAlguna ? "⏳ Esperando respuestas…" : "Sin respuestas." })); return; }
    if (p.tipo === "vf") {
      var bien = rs.filter(function (r) { return r.valor === p.correcta; }).length;
      caja.appendChild(barraFila("Aciertan (correcta: " + (p.correcta === "V" ? "verdadero" : "falso") + ")", bien, rs.length));
      return;
    }
    caja.appendChild(el("span", { class: "cuenta", text: rs.length + (rs.length === 1 ? " respuesta" : " respuestas") }));
    caja.appendChild(el("ul", { class: "puntos respuestas-directo" }, rs.map(function (r) { return el("li", { text: r.valor, class: r.oculta ? "oculta" : null }); })));
  }
  function cajaRespuestas(s, p) {
    var caja = el("div", { class: "resp-directo", "data-pid": String(p.id) });
    pintarRespuestas(caja, s, p);
    return caja;
  }
  function orientacionDe(s, texto) {
    var o = null;
    ((s.catequista && s.catequista.dialogo) || []).forEach(function (g) { g.preguntas.forEach(function (q) { if (q.pregunta === texto) o = q; }); });
    return o;
  }
  function bloqueOrientacion(s, p) {
    var o = orientacionDe(s, p.enunciado);
    if (!o) return null;
    var d = el("details", { class: "orientacion-directo" }, [el("summary", { text: "🧭 Orientación para el catequista" }), el("p", { text: o.orientacion }), o.apoyo ? el("p", { class: "fuente", text: "📖 " + o.apoyo }) : null]);
    if (orientacionesAbiertas[p.id]) d.open = true;
    d.addEventListener("toggle", function () { orientacionesAbiertas[p.id] = d.open; });
    return d;
  }
  function preguntaDirecto(p, s) {
    return el("section", { class: "tarjeta pregunta-linea directo" }, [
      el("span", { class: "etiqueta", text: p.tipo === "vf" ? "✏️ Verdadero o falso" : "✏️ Pregunta para responder" + (p.opcional ? " · opcional" : "") }),
      el("b", { text: p.enunciado }), bloqueOrientacion(s, p), cajaRespuestas(s, p)]);
  }
  function dialogoDirecto(g, porId, s) {
    var c = el("section", { class: "tarjeta dialogo directo" }, [el("span", { class: "etiqueta", text: "💬 Para dialogar · " + g.momento })]);
    g.ids.forEach(function (id, i) {
      var p = porId[id] || { id: id, enunciado: g.preguntas[i] };
      c.appendChild(el("div", { class: "pdial" }, [el("p", { class: "enun-dial", text: "• " + p.enunciado }), bloqueOrientacion(s, p), cajaRespuestas(s, p)]));
    });
    return c;
  }
  function catDirecto(cont, s) {
    cont.appendChild(el("p", { class: "aviso-cat", text: "El mismo programa que ve el joven, en el mismo orden. Debajo de cada pregunta ves lo que van respondiendo (se actualiza solo) y, en las de diálogo, la orientación." }));
    materialAlumno(cont, s, CAT.clave_video, { modo: "directo" });
    var enLinea = ((s.contenido && s.contenido.bloques) || []).some(function (b) { return b.tipo === "pregunta"; });
    if (!enLinea && s.preguntas.length) {
      cont.appendChild(el("h2", { text: "Preguntas de la sesión" }));
      s.preguntas.forEach(function (p) { cont.appendChild(preguntaDirecto(p, s)); });
    }
    clearInterval(refresco);
    refresco = setInterval(function () {
      if (location.hash.indexOf("#/catequista/sesion/" + s.numero + "/directo") !== 0 && !(location.hash === "#/catequista/sesion/" + s.numero)) { clearInterval(refresco); return; }
      recargarCat().then(function () {
        var s2 = CAT.material.filter(function (x) { return x.numero === s.numero; })[0] || s;
        var porId = {}; s2.preguntas.forEach(function (p) { porId[p.id] = p; });
        document.querySelectorAll(".arbol-cat").forEach(function (n) { if (n._pintar) n._pintar(s2); });
        document.querySelectorAll(".resp-directo").forEach(function (caja) { var p = porId[caja.getAttribute("data-pid")]; if (p) pintarRespuestas(caja, s2, p); });
        document.querySelectorAll("[data-envios]").forEach(function (n) {
          var g = CAT.grupos.filter(function (x) { return x.nombre === n.getAttribute("data-envios"); })[0];
          if (g) n.textContent = textoEnvios(datosGrupoSesion(g, s2).envios);
        });
      }).catch(function () {});
    }, 10000);
  }
  function textoEnvios(n) { return n ? "👥 " + n + (n === 1 ? " joven ha respondido" : " jóvenes han respondido") : "👥 Aún no ha respondido nadie"; }
  function catGuion(cont, m) {
    if (m.objetivo) cont.appendChild(el("section", { class: "tarjeta" }, [el("b", { text: "Objetivo" }), el("p", { text: m.objetivo, style: "margin:6px 0 0" }), m.duracion ? el("p", { class: "fecha", text: "Duración: " + m.duracion }) : null]));
    if (m.materiales && m.materiales.length) cont.appendChild(el("section", null, [el("h2", { text: "Material necesario" }), el("ul", { class: "puntos" }, m.materiales.map(function (x) { return el("li", { text: x }); }))]));
    if (m.guion && m.guion.length) {
      cont.appendChild(el("h2", { text: "Desarrollo de la sesión" }));
      m.guion.forEach(function (g) { cont.appendChild(el("section", { class: "tarjeta paso" }, [el("span", { class: "tiempo", text: g.tiempo }), el("b", { text: g.momento }), el("p", { text: g.desarrollo, style: "margin:6px 0 0" })])); });
    }
    if (m.notas && m.notas.length) cont.appendChild(el("section", { class: "tarjeta aviso" }, [el("b", { text: "Notas pastorales" }), el("ul", { class: "puntos" }, m.notas.map(function (x) { return el("li", { text: x }); }))]));
    if (!m.guion) cont.appendChild(el("p", { class: "vacio", text: "Esta sesión aún no tiene guion." }));
  }
  function catDialogo(cont, m) {
    cont.appendChild(el("p", { class: "fecha", text: "Los jóvenes ven estas preguntas en su material. Las orientaciones solo las ves tú: son pistas para acompañar, no respuestas únicas." }));
    (m.dialogo || []).forEach(function (g) {
      cont.appendChild(el("h2", { text: g.momento }));
      g.preguntas.forEach(function (p) {
        cont.appendChild(el("section", { class: "tarjeta" }, [
          el("b", { text: p.pregunta }),
          el("p", { class: "orientacion" }, [el("span", { class: "etiqueta", text: "Orientación" }), el("br"), p.orientacion]),
          p.apoyo ? el("p", { class: "fuente", text: "📖 " + p.apoyo }) : null
        ]));
      });
    });
    if (!m.dialogo || !m.dialogo.length) cont.appendChild(el("p", { class: "vacio", text: "Esta sesión aún no tiene preguntas para dialogar." }));
  }
  /* Estado de una sesión para un grupo: no iniciada, en curso, cerrada */
  function estadoSesion(g, s, x) {
    if (Number(g.sesion_abierta) === s.numero) return { clave: "curso", texto: "🟢 En curso" };
    if (x && (x.envios || x.publicado)) return { clave: "cerrada", texto: "🔒 Cerrada" };
    return { clave: "nueva", texto: "⚪ Sin iniciar" };
  }
  function datosGrupoSesion(g, s) { return g.sesiones.filter(function (y) { return y.numero === s.numero; })[0] || { envios: 0, respuestas: [] }; }
  function cambiarSesion(g, numero, boton, s, pest) {
    boton.disabled = true;
    rpc("catequista_abrir", { p_codigo: codCat(), p_grupo: g.nombre, p_numero: numero })
      .then(recargarCat).then(function () { catSesion(s.numero, pest); })
      .catch(function () { boton.disabled = false; boton.textContent = "✗ No se ha podido guardar. Reintentar"; });
  }
  function controlSesion(g, s) {
    var x = datosGrupoSesion(g, s), e = estadoSesion(g, s, x);
    var pest = (location.hash.split("/")[4]) || "guion";
    var caja = el("section", { class: "tarjeta control estado-" + e.clave }, [
      el("span", { class: "etiqueta", text: "Grupo " + g.nombre }),
      el("p", { style: "margin:2px 0 8px", text: e.texto + (e.clave === "curso" ? ": los jóvenes ya pueden responder en su móvil." : e.clave === "cerrada" ? ": los jóvenes ya no pueden responder." : ": los jóvenes aún no pueden responder.") })
    ]);
    var otra = g.sesion_abierta && Number(g.sesion_abierta) !== s.numero;
    var b;
    if (e.clave === "curso") b = el("button", { class: "boton", type: "button", text: "🔒 Cerrar la sesión" });
    else b = el("button", { class: "boton oro", type: "button", text: e.clave === "cerrada" ? "🔓 Reabrir la sesión" : "▶ Iniciar la sesión" });
    b.addEventListener("click", function () {
      var act = document.querySelector("#pestanas-fijas a.activa"), actual = act ? act.getAttribute("href").split("/").pop() : "preparar";
      cambiarSesion(g, e.clave === "curso" ? null : s.numero, b, s, e.clave === "curso" ? actual : "directo");
    });
    caja.appendChild(b);
    if (e.clave === "curso") caja.appendChild(el("p", { class: "contador", "data-envios": g.nombre, text: textoEnvios(x.envios) }));
    if (e.clave === "cerrada") caja.appendChild(el("p", { class: "fecha", style: "margin:6px 0 0", text: "Reabrir permite que los jóvenes corrijan o completen sus respuestas. Ciérrala de nuevo al terminar." }));
    if (otra && e.clave !== "curso") caja.appendChild(el("p", { class: "fecha", style: "margin:6px 0 0", text: "Ahora está en curso la Sesión " + g.sesion_abierta + ". Al iniciar esta, aquella se cerrará." }));
    return caja;
  }
  function catRespuestas(cont, s) {
    var bAct = el("button", { class: "boton", type: "button", style: "margin:12px 0 0", text: "🔄 Actualizar respuestas" });
    bAct.addEventListener("click", function () {
      bAct.disabled = true; bAct.textContent = "Actualizando…";
      recargarCat().then(function () { catSesion(s.numero, "respuestas"); }).catch(function () { bAct.disabled = false; bAct.textContent = "✗ Sin conexión. Reintentar"; });
    });
    cont.appendChild(bAct);
    CAT.grupos.forEach(function (g) {
      var x = datosGrupoSesion(g, s);
      cont.appendChild(el("h2", { text: "Grupo " + g.nombre }));
      var porWhatsapp = x.respuestas.some(function (r) { return r.origen === "whatsapp"; });
      cont.appendChild(el("p", { text: porWhatsapp ? "Respuestas recogidas por WhatsApp, antes de la app: " + x.envios + " envíos (el cuestionario y el reto se enviaron por separado). Están ocultas al grupo: los jóvenes ven el resumen que ya se publicó." : x.envios + (x.envios === 1 ? " joven ha respondido en la app." : " jóvenes han respondido en la app.") }));
      if (x.envios) cont.appendChild(el("p", { class: "fecha", text: "Revisa las respuestas antes de enviarlas. Puedes corregir una falta, quitar un nombre propio u ocultar una respuesta que no deba ver el grupo. Cada joven solo ve las respuestas agrupadas por pregunta, sin saber de quién son." }));
      var porP = {};
      x.respuestas.forEach(function (r) { (porP[r.pregunta] = porP[r.pregunta] || []).push(r); });
      s.preguntas.forEach(function (p) {
        var rs = porP[p.id] || [];
        var c = el("section", { class: "tarjeta" }, [el("b", { text: p.orden + ". " + (p.clase === "dialogo" ? "💬 " : "") + p.enunciado })]);
        if (p.tipo === "vf") {
          var bien = rs.filter(function (r) { return r.valor === p.correcta; }).length;
          c.appendChild(rs.length ? barraFila("Aciertos (correcta: " + (p.correcta === "V" ? "verdadero" : "falso") + ")", bien, rs.length) : el("p", { class: "fecha", text: "Sin respuestas todavía." }));
        } else if (!rs.length) c.appendChild(el("p", { class: "fecha", text: "Sin respuestas todavía." }));
        else rs.forEach(function (r) { c.appendChild(filaRespuesta(r, s)); });
        cont.appendChild(c);
      });
      cont.appendChild(cajaEnviar(g, s, x));
      if (x.resumen && x.resumen.bloques && x.resumen.bloques.length) {
        cont.appendChild(el("h2", { text: "Resumen preparado de la sesión" }));
        x.resumen.bloques.forEach(function (b) { var n = bloque(b); if (n) cont.appendChild(n); });
      }
      if (x.respuestas.length) {
        var bajar = el("button", { class: "boton", type: "button", style: "margin-top:12px", text: "⬇ Descargar respuestas (Excel / CSV)" });
        bajar.addEventListener("click", function () { descargarCSV(g.nombre, s, x.respuestas); });
        cont.appendChild(bajar);
      }
    });
  }
  function filaRespuesta(r, s) {
    var fila = el("div", { class: "resp" + (r.oculta ? " oculta" : "") });
    var texto = el("div", { class: "valor" }, [el("span", { class: "envio", text: "#" + r.envio + (r.editado ? " · corregida" : "") + (r.oculta ? " · oculta al grupo" : "") }), el("br"), r.valor]);
    var bEd = el("button", { type: "button", class: "mini", text: "Editar" });
    var bOc = el("button", { type: "button", class: "mini", text: r.oculta ? "Mostrar" : "Ocultar" });
    var acciones = el("div", { class: "acciones" }, [bEd, bOc]);
    function guardarCambio(cuerpo, boton) {
      boton.disabled = true;
      rpc("catequista_respuesta", Object.assign({ p_codigo: codCat(), p_id: r.id }, cuerpo))
        .then(recargarCat).then(function () { var y = window.scrollY; catSesion(s.numero, "respuestas"); window.scrollTo(0, y); })
        .catch(function () { boton.disabled = false; boton.textContent = "✗ Error"; });
    }
    bOc.addEventListener("click", function () { guardarCambio({ p_oculta: !r.oculta }, bOc); });
    bEd.addEventListener("click", function () {
      var ta = el("textarea", { maxlength: "2000" }); ta.value = r.valor;
      var bG = el("button", { type: "button", class: "mini oro", text: "Guardar" });
      var bC = el("button", { type: "button", class: "mini", text: "Cancelar" });
      bG.addEventListener("click", function () { guardarCambio({ p_valor: ta.value }, bG); });
      bC.addEventListener("click", function () { fila.replaceWith(filaRespuesta(r, s)); });
      texto.replaceWith(el("div", { class: "valor" }, [ta])); acciones.replaceChildren(bG, bC); ta.focus();
    });
    fila.appendChild(texto); fila.appendChild(acciones);
    return fila;
  }
  function cajaEnviar(g, s, x) {
    var abierta = Number(g.sesion_abierta) === s.numero;
    var caja = el("section", { class: "tarjeta aviso" }, [el("b", { text: "Enviar las respuestas a los jóvenes" })]);
    var estado = el("p", { class: "fecha" });
    if (x.publicado) {
      caja.appendChild(el("p", { style: "margin:6px 0", text: "✓ Enviadas" + (x.enviado ? " el " + new Date(x.enviado).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "") + ". Los jóvenes las ven en «Lo que hemos compartido como grupo» y quedan guardadas como material del grupo. Si corriges u ocultas algo, el cambio les llega al momento." }));
      var bRet = el("button", { class: "boton", type: "button", text: "Retirar el envío" });
      bRet.addEventListener("click", function () {
        if (bRet.dataset.ok !== "1") { bRet.dataset.ok = "1"; bRet.textContent = "¿Seguro? Pulsa otra vez para retirarlas"; return; }
        bRet.disabled = true;
        rpc("catequista_publicar", { p_codigo: codCat(), p_grupo: g.nombre, p_numero: s.numero, p_publicado: false, p_contenido: null })
          .then(recargarCat).then(function () { catSesion(s.numero, "respuestas"); })
          .catch(function () { bRet.disabled = false; estado.textContent = "✗ No se ha podido retirar"; });
      });
      caja.appendChild(bRet);
    } else {
      caja.appendChild(el("p", { style: "margin:6px 0", text: "Cuando hayas revisado todas las respuestas, dalas por válidas y envíalas. Los jóvenes podrán verlas siempre, y quedarán como material de este grupo." }));
      if (abierta) caja.appendChild(el("p", { class: "fecha", text: "La sesión sigue en curso: lo normal es cerrarla antes de enviar." }));
      var bEnv = el("button", { class: "boton oro", type: "button", text: "✅ Validar y enviar respuestas" });
      if (!x.envios && !x.resumen) bEnv.disabled = true;
      bEnv.addEventListener("click", function () {
        if (bEnv.dataset.ok !== "1") { bEnv.dataset.ok = "1"; bEnv.textContent = "¿Las has revisado todas? Pulsa otra vez para enviar"; return; }
        bEnv.disabled = true; bEnv.textContent = "Enviando…";
        rpc("catequista_publicar", { p_codigo: codCat(), p_grupo: g.nombre, p_numero: s.numero, p_publicado: true, p_contenido: null })
          .then(recargarCat).then(function () { catSesion(s.numero, "respuestas"); })
          .catch(function () { bEnv.disabled = false; bEnv.textContent = "✅ Validar y enviar respuestas"; estado.textContent = "✗ No se ha podido enviar"; });
      });
      caja.appendChild(bEnv);
    }
    caja.appendChild(estado);
    return caja;
  }
  /* ---------- Balance: lo que ha llegado a los jóvenes, comparando grupos y años ---------- */
  function nombreGrupo(g) { return g.nombre + (g.curso ? " (" + g.curso + ")" : ""); }
  function fechaCorta(f) { return f ? new Date(String(f).length === 10 ? f + "T12:00:00" : f).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : ""; }
  function catBalance(cont, s) {
    cont.appendChild(el("p", { class: "fecha", text: "El material dice lo que queremos transmitir; las respuestas dicen lo que ha llegado. Aquí se guarda todo, de todos los grupos y años, para valorar y mejorar el material. Los jóvenes no ven esta pestaña." }));
    /* 1. Valoración del catequista */
    cont.appendChild(el("h2", { text: "Valoración del catequista" }));
    CAT.grupos.forEach(function (g) {
      var x = datosGrupoSesion(g, s), v = x.valoracion || {};
      var ta = el("textarea", { maxlength: "10000", placeholder: "¿Qué funcionó? ¿Qué no se entendió? ¿Qué te sorprendió de los jóvenes? ¿Qué cambiarías del material para el próximo grupo?", style: "min-height:140px" });
      ta.value = v.texto || "";
      var estado = el("span", { class: "fecha", text: v.actualizado ? " Guardada el " + new Date(v.actualizado).toLocaleString("es-ES", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "" });
      var b = el("button", { class: "boton oro", type: "button", style: "margin-top:8px", text: "Guardar valoración" });
      b.addEventListener("click", function () {
        b.disabled = true; estado.textContent = " Guardando…";
        rpc("catequista_valorar", { p_codigo: codCat(), p_grupo: g.nombre, p_numero: s.numero, p_texto: ta.value })
          .then(recargarCat).then(function () { b.disabled = false; estado.textContent = " ✓ Guardada"; })
          .catch(function () { b.disabled = false; estado.textContent = " ✗ No se ha podido guardar. Revisa la conexión"; });
      });
      cont.appendChild(el("section", { class: "tarjeta" }, [el("span", { class: "etiqueta", text: "Grupo " + nombreGrupo(g) }), ta, b, estado]));
    });
    /* 2. Participación y aciertos por grupo */
    cont.appendChild(el("h2", { text: "¿Ha llegado el mensaje?" }));
    var vfs = s.preguntas.filter(function (p) { return p.tipo === "vf"; });
    CAT.grupos.forEach(function (g) {
      var x = datosGrupoSesion(g, s);
      var rvf = x.respuestas.filter(function (r) { return vfs.some(function (p) { return p.id === r.pregunta; }); });
      var bien = rvf.filter(function (r) { return vfs.some(function (p) { return p.id === r.pregunta && p.correcta === r.valor; }); }).length;
      var wa = x.respuestas.some(function (r) { return r.origen === "whatsapp"; });
      var items = [{ valor: String(x.envios || 0), texto: wa ? "envíos por WhatsApp (cuestionario y reto por separado)" : "respondieron en la app" }];
      if (rvf.length) items.push({ valor: Math.round(bien / rvf.length * 100) + " %", texto: "de aciertos en el verdadero o falso" });
      cont.appendChild(el("section", { class: "tarjeta" }, [
        el("span", { class: "etiqueta", text: "Grupo " + nombreGrupo(g) + (x.fecha ? " · " + fechaCorta(x.fecha) : "") }),
        el("div", { class: "cifras", style: "margin-top:6px" }, items.map(function (i) { return el("div", { class: "cifra" }, [el("b", { text: i.valor }), el("span", { text: i.texto })]); }))
      ]));
      if ((wa || !x.envios) && x.resumen && x.resumen.bloques && x.resumen.bloques.length) {
        var det = el("details", { class: "tarjeta" }, [el("summary", { text: "Esta sesión se trabajó antes de la app (por WhatsApp). Ver el resumen que se hizo" })]);
        x.resumen.bloques.forEach(function (b) { var n = bloque(b); if (n) det.appendChild(n); });
        cont.appendChild(det);
      }
    });
    /* 3. Pregunta a pregunta */
    cont.appendChild(el("h2", { text: "Pregunta a pregunta" }));
    s.preguntas.forEach(function (p) {
      var c = el("section", { class: "tarjeta" }, [el("b", { text: p.orden + ". " + (p.clase === "dialogo" ? "💬 " : "") + p.enunciado })]);
      if (p.tipo === "vf") c.appendChild(el("p", { class: "fecha", style: "margin:4px 0", text: "Correcta: " + (p.correcta === "V" ? "verdadero" : "falso") + (p.explicacion ? ". " + p.explicacion : "") }));
      var hay = false;
      CAT.grupos.forEach(function (g) {
        var rs = datosGrupoSesion(g, s).respuestas.filter(function (r) { return r.pregunta === p.id; });
        if (!rs.length) return;
        hay = true;
        if (p.tipo === "vf") c.appendChild(barraFila(nombreGrupo(g), rs.filter(function (r) { return r.valor === p.correcta; }).length, rs.length));
        else c.appendChild(el("div", { style: "margin-top:10px" }, [el("span", { class: "etiqueta", text: nombreGrupo(g) + " · " + rs.length + (rs.length === 1 ? " respuesta" : " respuestas") }),
          el("ul", { class: "puntos" }, rs.map(function (r) { return el("li", { text: r.valor + (r.oculta && r.origen === "app" ? "  (oculta al grupo)" : "") }); }))]));
      });
      if (!hay) c.appendChild(el("p", { class: "fecha", text: "Sin respuestas registradas todavía." }));
      cont.appendChild(c);
    });
  }
  /* Excel con todo el histórico: todas las sesiones, todos los grupos, respuestas y valoraciones */
  function descargarHistorico() {
    var filas = [["grupo", "curso", "sesion", "titulo", "fecha", "n_pregunta", "pregunta", "tipo", "respuesta", "correcta", "acierto", "oculta_al_grupo", "corregida", "origen"]];
    CAT.grupos.forEach(function (g) {
      CAT.material.forEach(function (s) {
        var x = datosGrupoSesion(g, s);
        var pre = {}; s.preguntas.forEach(function (p) { pre[p.id] = p; });
        x.respuestas.forEach(function (r) {
          var p = pre[r.pregunta] || {};
          filas.push([g.nombre, g.curso || "", s.numero, s.titulo, String(r.hora || "").slice(0, 10), p.orden || "", p.enunciado || "", p.tipo === "vf" ? "verdadero/falso" : "abierta",
            r.valor, p.tipo === "vf" ? (p.correcta === "V" ? "V" : "F") : "", p.tipo === "vf" ? (r.valor === p.correcta ? "sí" : "no") : "", r.oculta ? "sí" : "", r.editado ? "sí" : "", r.origen || "app"]);
        });
        if (x.valoracion && x.valoracion.texto) filas.push([g.nombre, g.curso || "", s.numero, s.titulo, String(x.valoracion.actualizado || "").slice(0, 10), "", "VALORACIÓN DEL CATEQUISTA", "valoración", x.valoracion.texto, "", "", "", "", "catequista"]);
      });
    });
    var txt = "﻿" + filas.map(function (f) { return f.map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
    var hoy = new Date().toISOString().slice(0, 10);
    var a = el("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })), download: "CONFI_historico_" + hoy + ".csv" });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function descargarCSV(grupo, s, respuestas) {
    var enun = {}; s.preguntas.forEach(function (p) { enun[p.id] = [p.orden, p.enunciado]; });
    var filas = [["grupo", "sesion", "pregunta", "enunciado", "envio", "respuesta", "hora", "oculta"]].concat(respuestas.map(function (r) {
      var e = enun[r.pregunta] || ["", ""]; return [grupo, s.numero, e[0], e[1], r.envio, r.valor, r.hora, r.oculta ? "sí" : ""];
    }));
    var txt = "﻿" + filas.map(function (f) { return f.map(function (v) { return '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"'; }).join(";"); }).join("\r\n");
    var a = el("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })), download: grupo + "_sesion" + s.numero + "_respuestas.csv" });
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- rutas ---------- */
  function cargando() { app.innerHTML = '<p class="cargando">Cargando…</p>'; }
  function router() {
    if (refresco && location.hash.indexOf("/directo") < 0) { clearInterval(refresco); refresco = null; }
    var h = location.hash.replace(/^#\/?/, "").split("/");
    if (h[0] === "panel") { location.hash = "#/catequista"; return; }
    if (h[0] === "catequista") {
      if (h[1] === "entrar") return pantallaCodigo("cat");
      if (!CAT) {
        if (!codCat()) return pantallaCodigo("cat");
        cargando();
        return cargarCat(codCat()).then(router).catch(function (e) { borrarS("confi_cat"); pantallaCodigo("cat", /codigo_incorrecto/.test(e.message) ? "El código ha cambiado." : "No se ha podido conectar."); });
      }
      if (h[1] === "sesion") return catSesion(h[2], h[3]);
      return catInicio();
    }
    if (h[0] === "joven" || (h[0] === "" && leer("confi_codigo"))) {
      if (h[1] === "entrar") return pantallaCodigo("joven");
      if (!DATOS) {
        if (!leer("confi_codigo")) return pantallaCodigo("joven");
        cargando();
        return cargarJoven(leer("confi_codigo")).then(router).catch(function (e) { if (/codigo_incorrecto/.test(e.message)) { borrar("confi_codigo"); pantallaCodigo("joven", "El código ha cambiado. Pídeselo a tu catequista."); } else pantallaCodigo("joven", "No se ha podido conectar. Revisa tu conexión."); });
      }
      if (h[0] === "" ) { location.hash = "#/joven"; return; }
      if (h[1] === "sesion" && h[3] === "responder") {
        var sr = DATOS.material.filter(function (x) { return String(x.numero) === String(h[2]); })[0];
        if (sr && ((sr.contenido && sr.contenido.bloques) || []).some(function (b) { return b.tipo === "pregunta"; })) { location.hash = "#/joven/sesion/" + h[2]; return; }
        return jovenResponder(h[2]);
      }
      if (h[1] === "sesion") return jovenSesion(h[2]);
      if (h[1] === "grupo") return jovenGrupo(h[2]);
      return jovenInicio();
    }
    /* compatibilidad con enlaces antiguos */
    if (h[0] === "sesion" || h[0] === "respuestas") { location.hash = "#/joven/" + (h[0] === "respuestas" ? "grupo" : "sesion") + "/" + h.slice(1).join("/"); return; }
    pantallaEntrada();
  }
  window.addEventListener("hashchange", router);
  router();
})();
