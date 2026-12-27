// Aparência do salão: níveis "animada" e "intensa".
// animada  -> cards entram suavemente ao rolar a tela
// intensa  -> o mesmo + cards inclinam com o mouse + efeito de fundo (fogo, água ou ar)
// estática / suave não fazem nada aqui. Quem pede "menos movimento" no aparelho não recebe nada.
(function () {
    'use strict';
    var h = document.documentElement;
    if (h.getAttribute('data-tema') !== '1') return;

    var anim = h.getAttribute('data-anim');
    if (anim !== 'animada' && anim !== 'intensa') return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var ALVOS = '[class$="-card"], [class*="-card "], .ag, .pol, .info-bloco, .detalhes-item, .summary-box, .rl-card, .rl-home-card';

    // ---------- entrada dos cards ----------
    function revelar() {
        if (!('IntersectionObserver' in window)) return;
        var lista = Array.prototype.slice.call(document.querySelectorAll(ALVOS));
        if (!lista.length) return;

        var obs = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (en) {
                if (!en.isIntersecting) return;
                en.target.classList.add('tm-in');
                obs.unobserve(en.target);
                // depois da entrada, solta a transição para não atrapalhar hover/inclinação
                setTimeout(function () {
                    en.target.classList.remove('tm-rev');
                    en.target.classList.remove('tm-in');
                    en.target.style.removeProperty('--tm-d');
                }, 1400);
            });
        }, { threshold: 0.08 });

        var contagem = new Map();
        lista.forEach(function (el) {
            var pai = el.parentElement;
            var i = contagem.get(pai) || 0;
            contagem.set(pai, i + 1);
            el.style.setProperty('--tm-d', Math.min(i, 8) * 70 + 'ms');
            el.classList.add('tm-rev');
            obs.observe(el);
        });
    }

    // ---------- inclinação dos cards (só mouse) ----------
    function inclinar() {
        document.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse') return;
            var alvo = e.target.closest && e.target.closest('[class$="-card"], [class*="-card "]');
            var antigo = document.querySelector('.tm-tilt');
            if (antigo && antigo !== alvo) { antigo.style.transform = ''; antigo.classList.remove('tm-tilt'); }
            if (!alvo) return;
            var r = alvo.getBoundingClientRect();
            var x = (e.clientX - r.left) / r.width - 0.5;
            var y = (e.clientY - r.top) / r.height - 0.5;
            alvo.classList.add('tm-tilt');
            alvo.style.transform = 'perspective(700px) rotateX(' + (-y * 6).toFixed(2) + 'deg) rotateY(' + (x * 6).toFixed(2) + 'deg) translateY(-4px)';
        }, { passive: true });
        document.addEventListener('pointerleave', function () {
            var antigo = document.querySelector('.tm-tilt');
            if (antigo) { antigo.style.transform = ''; antigo.classList.remove('tm-tilt'); }
        });
    }

    // ---------- efeito de fundo: fogo | agua | ar ----------
    function efeito() {
        var elemento = h.getAttribute('data-elemento') || 'ar';
        var cor = (getComputedStyle(h).getPropertyValue('--t-acento-rgb') || '255, 193, 7').trim();
        var rgb = cor.split(',').map(function (n) { return parseInt(n, 10) || 0; });
        var c = document.createElement('canvas');
        c.className = 'tm-camada';
        c.setAttribute('aria-hidden', 'true');
        document.body.appendChild(c);
        var ctx = c.getContext('2d');
        if (!ctx) return;

        var W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        function medir() {
            W = window.innerWidth; H = window.innerHeight;
            c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        medir();
        window.addEventListener('resize', medir);

        var N = W < 600 ? 26 : 46;
        var rnd = function (a, b) { return a + Math.random() * (b - a); };
        var p = [];

        function nova(inicio) {
            var o = { x: rnd(0, W), y: inicio ? rnd(0, H) : H + rnd(10, 80), t: rnd(0, 6.28), v: 0, s: 0, a: 0, vida: 1 };
            if (elemento === 'fogo') { o.v = rnd(.5, 1.6); o.s = rnd(1.6, 4.2); o.a = rnd(.6, 1); o.tom = Math.random(); }
            else if (elemento === 'agua') { o.v = rnd(.25, .9); o.s = rnd(3, 11); o.a = rnd(.18, .4); }
            else { o.v = rnd(.15, .5); o.s = rnd(2, 6); o.a = rnd(.2, .5); o.dx = rnd(.1, .5); o.rot = rnd(0, 3.14); }
            return o;
        }
        for (var i = 0; i < N; i++) p.push(nova(true));

        var fase = 0, ultimo = 0, rodando = true;

        function quadro(agora) {
            if (!rodando) return;
            var dt = Math.min((agora - ultimo) / 16.7, 3) || 1;
            ultimo = agora; fase += .02 * dt;
            ctx.clearRect(0, 0, W, H);

            ctx.globalCompositeOperation = elemento === 'fogo' ? 'lighter' : 'source-over';
            if (elemento === 'fogo') {
                var g = ctx.createLinearGradient(0, H, 0, H - 120);
                var f = .1 + .05 * Math.sin(fase * 5) + .03 * Math.sin(fase * 11);
                g.addColorStop(0, 'rgba(255,90,20,' + (f * 2).toFixed(3) + ')');
                g.addColorStop(1, 'rgba(255,90,20,0)');
                ctx.fillStyle = g; ctx.fillRect(0, H - 120, W, 120);
            } else if (elemento === 'agua') {
                [[.10, 26, 1.0, 0], [.07, 18, 1.7, 2]].forEach(function (w) {
                    ctx.beginPath(); ctx.moveTo(0, H);
                    for (var x = 0; x <= W; x += 16) ctx.lineTo(x, H - 26 + Math.sin(x / 70 + fase * w[2] + w[3]) * w[1] * .45);
                    ctx.lineTo(W, H); ctx.closePath();
                    ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + w[0] + ')';
                    ctx.fill();
                });
            }

            for (var i = 0; i < p.length; i++) {
                var o = p[i];
                o.t += .03 * dt;
                if (elemento === 'fogo') {
                    o.y -= o.v * dt * 1.2; o.x += Math.sin(o.t) * .6 * dt;
                    o.vida = Math.max(0, o.y / H);
                    var r = o.tom < .5 ? 255 : rgb[0], gg = o.tom < .5 ? 110 + o.tom * 200 : rgb[1], b = o.tom < .5 ? 20 : rgb[2];
                    ctx.fillStyle = 'rgba(' + r + ',' + (gg | 0) + ',' + b + ',' + (o.a * o.vida).toFixed(3) + ')';
                    ctx.beginPath(); ctx.arc(o.x, o.y, o.s * (.5 + o.vida), 0, 6.283); ctx.fill();
                } else if (elemento === 'agua') {
                    o.y -= o.v * dt; o.x += Math.sin(o.t) * .5 * dt;
                    ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (o.a + .15).toFixed(3) + ')';
                    ctx.fillStyle = 'rgba(255,255,255,' + (o.a * .35).toFixed(3) + ')';
                    ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.arc(o.x, o.y, o.s, 0, 6.283); ctx.fill(); ctx.stroke();
                    ctx.beginPath(); ctx.arc(o.x - o.s * .3, o.y - o.s * .3, o.s * .22, 0, 6.283);
                    ctx.fillStyle = 'rgba(255,255,255,' + (o.a + .2).toFixed(3) + ')'; ctx.fill();
                } else {
                    o.y -= o.v * dt * .6; o.x += (Math.sin(o.t) * .8 + o.dx) * dt * .6; o.rot += .01 * dt;
                    ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot);
                    ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + o.a.toFixed(3) + ')';
                    ctx.beginPath(); ctx.ellipse(0, 0, o.s * 1.7, o.s * .7, 0, 0, 6.283); ctx.fill();
                    ctx.restore();
                }
                if (o.y < -30 || o.x < -30 || o.x > W + 30) p[i] = nova(false);
            }
            requestAnimationFrame(quadro);
        }

        document.addEventListener('visibilitychange', function () {
            rodando = !document.hidden;
            if (rodando) { ultimo = performance.now(); requestAnimationFrame(quadro); }
        });
        requestAnimationFrame(quadro);
    }

    function iniciar() {
        revelar();
        if (anim === 'intensa') { inclinar(); efeito(); }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
    else iniciar();
})();
