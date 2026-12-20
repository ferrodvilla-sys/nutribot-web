/*
 * Calculadoras de nutribot.eu (IMC, calorías, proteína, macros).
 * Todo se calcula aquí, en el navegador: no se guarda ni se envía nada.
 * Las fórmulas son las mismas que usa la app (frontend/src/goals.ts y profileOptions.ts):
 *  - Calorías: Mifflin-St Jeor × actividad (1,2 / 1,375 / 1,55 / 1,725). Adelgazar: 400 menos;
 *    ganar músculo: 250 más. Redondeo a 50 y entre 1.400 y 3.500 kcal, como en la app.
 *  - Proteína: 1,2 g por kilo; 1,6 con deporte; 1,4 con más de 65 años o poco apetito.
 *  - IMC: peso / altura² con los cortes de la OMS.
 * Cada cálculo cuenta en GoatCounter como evento «calc-<nombre>».
 */
(function () {
  var form = document.getElementById('calc-form');
  if (!form) return;
  var out = document.getElementById('calc-res');
  var kind = form.getAttribute('data-calc');

  // Números a la española, con punto de miles también en 4 cifras (1.800, como en la app).
  function n(v, d) {
    var parts = Number(v).toFixed(d || 0).split('.');
    return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (parts[1] ? ',' + parts[1] : '');
  }
  function r50(v) { return Math.round(v / 50) * 50; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function val(name) {
    var el = form.querySelector('[name="' + name + '"]:checked') || form.querySelector('[name="' + name + '"]');
    return el ? el.value : '';
  }
  function num(name) { return parseFloat(String(val(name)).replace(',', '.')); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Comprueba los campos que tiene esta calculadora. Devuelve un texto de error o null.
  var LIM = { edad: [18, 100, 'La edad, entre 18 y 100 años.'], peso: [30, 250, 'El peso, entre 30 y 250 kg.'], altura: [120, 230, 'La altura en centímetros, entre 120 y 230 (por ejemplo, 165).'] };
  function check() {
    for (var k in LIM) {
      if (!form.querySelector('[name="' + k + '"]')) continue;
      var v = num(k);
      if (!(v >= LIM[k][0] && v <= LIM[k][1])) return { field: k, msg: LIM[k][2] };
    }
    return null;
  }

  function maintenance() {
    var w = num('peso'), h = num('altura'), a = num('edad');
    var base = 10 * w + 6.25 * h - 5 * a + (val('sexo') === 'mujer' ? -161 : 5);
    return { base: base, tdee: base * (parseFloat(val('actividad')) || 1.2) };
  }

  function box(big, unit, label, rest) {
    return '<div class="calc-big"><span class="calc-num">' + big + '</span> <span class="calc-unit">' + unit + '</span></div>' +
      '<p class="calc-label">' + label + '</p>' + (rest || '');
  }

  var CALC = {
    imc: function () {
      var w = num('peso'), h = num('altura') / 100, imc = w / (h * h);
      var cat, tone;
      if (imc < 18.5) { cat = 'Por debajo del rango saludable'; tone = 'a'; }
      else if (imc < 25) { cat = 'Dentro del rango saludable'; tone = 'g'; }
      else if (imc < 30) { cat = 'Por encima del rango saludable (sobrepeso, según la OMS)'; tone = 'a'; }
      else { cat = 'Bastante por encima del rango saludable (obesidad, según la OMS)'; tone = 'r'; }
      var lo = 18.5 * h * h, hi = 24.9 * h * h;
      var pos = clamp((imc - 15) / (40 - 15) * 100, 0, 100);
      return '<div class="calc-big"><span class="calc-num">' + n(imc, 1) + '</span> <span class="calc-unit">de IMC</span></div>' +
        '<p class="calc-label calc-' + tone + '">' + cat + '</p>' +
        '<div class="calc-bar" aria-hidden="true"><span class="b1"></span><span class="b2"></span><span class="b3"></span><span class="b4"></span><i style="left:' + pos.toFixed(1) + '%"></i></div>' +
        '<div class="calc-bar-legend" aria-hidden="true"><span>18,5</span><span>25</span><span>30</span></div>' +
        '<p>Para tu altura (' + n(h * 100) + ' cm), el rango saludable va de <strong>' + n(lo) + ' a ' + n(hi) + ' kg</strong>.</p>' +
        '<p class="calc-small">El IMC es una primera orientación: no distingue músculo de grasa. Una persona muy musculada puede salir alta, y la cintura también cuenta (en la app puedes apuntarla).</p>';
    },
    calorias: function () {
      var m = maintenance(), keep = r50(clamp(m.tdee, 1400, 3500));
      var lose = r50(clamp(m.tdee - 400, 1400, 3500)), gain = r50(clamp(m.tdee + 250, 1400, 3500));
      return box(n(keep), 'kcal al día', 'Para mantener tu peso',
        '<ul class="calc-list">' +
        '<li><strong>Para adelgazar poco a poco:</strong> unas ' + n(lose) + ' kcal al día' + (m.tdee - 400 < 1400 ? ' (no te proponemos menos de 1.400; si quieres bajar más, hazlo con un profesional)' : ' (unas 400 menos)') + '.</li>' +
        '<li><strong>Para ganar músculo:</strong> unas ' + n(gain) + ' kcal al día, junto con ejercicio de fuerza.</li>' +
        '<li><strong>En reposo total</strong> (lo que gasta tu cuerpo solo por funcionar): unas ' + n(Math.round(m.base / 10) * 10) + ' kcal.</li>' +
        '</ul><p class="calc-small">El deporte no está incluido: los días que entrenes, gastas más.</p>');
    },
    proteina: function () {
      var w = num('peso'), k = parseFloat(val('objetivo')) || 1.2, g = Math.round(w * k / 5) * 5;
      var min = Math.round(w * 0.83);
      var meal = Math.round(g / 3);
      return box(n(g), 'g de proteína al día', 'Unos ' + n(k, 1) + ' g por cada kilo que pesas',
        '<p>Repartido en 3 comidas, unos <strong>' + n(meal) + ' g en cada una</strong>. El mínimo para no quedarse corto (EFSA) serían unos ' + n(min) + ' g.</p>' +
        '<p class="calc-small">Para hacerte una idea, unos 20 g de proteína son: 100 g de pechuga de pollo, una lata grande de atún (unos 80 g escurrido), 3 huevos o 200 g de lentejas cocidas.</p>');
    },
    macros: function () {
      var w = num('peso'), obj = val('objetivo'), m = maintenance();
      var kcal = r50(clamp(m.tdee + (obj === 'perder' ? -400 : obj === 'ganar' ? 250 : 0), 1400, 3500));
      var prot = Math.round(w * (obj === 'ganar' ? 1.6 : 1.2));
      var fat = Math.round(kcal * 0.30 / 9);
      var carb = Math.max(0, Math.round((kcal - prot * 4 - fat * 9) / 4));
      var pct = function (g, f) { return Math.round(g * f / kcal * 100); };
      var row = function (name, g, f, cls) { return '<div class="calc-macro ' + cls + '"><strong>' + n(g) + ' g</strong><span>' + name + '</span><em>' + pct(g, f) + ' %</em></div>'; };
      return box(n(kcal), 'kcal al día', obj === 'perder' ? 'Para adelgazar poco a poco' : obj === 'ganar' ? 'Para ganar músculo' : 'Para mantener tu peso',
        '<div class="calc-macros">' + row('Proteína', prot, 4, 'm-p') + row('Hidratos', carb, 4, 'm-h') + row('Grasas', fat, 9, 'm-g') + '</div>' +
        '<p>Y al menos <strong>25 g de fibra</strong>. De los hidratos, el azúcar añadido, mejor por debajo de ' + n(Math.round(kcal * 0.1 / 4)) + ' g.</p>' +
        '<p class="calc-small">El deporte no está incluido: los días que entrenes, puedes comer algo más, sobre todo hidratos.</p>');
    }
  };

  function run(e) {
    if (e) e.preventDefault();
    form.querySelectorAll('.calc-bad').forEach(function (x) { x.classList.remove('calc-bad'); });
    var err = check();
    if (err) {
      var f = form.querySelector('[name="' + err.field + '"]');
      if (f) { f.closest('.calc-field').classList.add('calc-bad'); f.focus(); }
      out.innerHTML = '<p class="calc-err">' + esc(err.msg) + '</p>';
      out.hidden = false;
      return;
    }
    out.innerHTML = CALC[kind]();
    out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    // Un evento por cálculo (si se cambia un dato y se vuelve a calcular, cuenta otra vez).
    if (window.goatcounter && window.goatcounter.count) {
      window.goatcounter.count({ path: 'calc-' + kind, title: 'Calculadora: ' + kind, event: true });
    }
  }
  form.addEventListener('submit', run);
})();
