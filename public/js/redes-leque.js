/* Botão "Redes": vai para o meio da tela e abre as redes em leque; clicar de novo fecha. */
(function () {
    'use strict';

    var botao = document.getElementById('rlAbrir');
    var fonte = document.getElementById('redes-leque-dados');
    if (!botao || !fonte) return;

    var redes;
    try { redes = JSON.parse(fonte.textContent) || []; } catch (e) { return; }
    if (!redes.length) { botao.hidden = true; return; }

    var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var camada = null;
    var aberto = false;

    function el(tag, classe, texto) {
        var e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto != null) e.textContent = texto;
        return e;
    }

    function montar() {
        camada = el('div', 'rl-camada');
        camada.setAttribute('aria-hidden', 'true');
        camada.addEventListener('click', function (e) { if (e.target === camada) fechar(); });

        redes.forEach(function (r) {
            var a = el('a', 'rl-item');
            a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
            a.setAttribute('data-rede', r.chave || 'outra');
            a.setAttribute('aria-label', r.rotulo);
            a.tabIndex = -1;
            var bola = el('span', 'rl-bola');
            if (r.icone) {
                var i = el('i', r.icone);
                i.setAttribute('aria-hidden', 'true');
                bola.appendChild(i);
            } else {
                bola.textContent = (r.rotulo || '?').charAt(0).toUpperCase();
            }
            a.appendChild(bola);
            a.appendChild(el('span', 'rl-rotulo', r.rotulo));
            camada.appendChild(a);
        });
        document.body.appendChild(camada);
    }

    // posições: círculo em volta do centro, começando por cima
    function posicionar() {
        var larg = window.innerWidth, alt = window.innerHeight;
        var cx = larg / 2, cy = alt / 2;
        var b = botao.getBoundingClientRect();
        var bx = b.left + b.width / 2, by = b.top + b.height / 2;
        var raio = Math.max(80, Math.min(128, Math.min(larg, alt) / 2 - 64));

        botao.style.setProperty('--dx', (cx - bx) + 'px');
        botao.style.setProperty('--dy', (cy - by) + 'px');

        var itens = camada.querySelectorAll('.rl-item');
        var n = itens.length;
        Array.prototype.forEach.call(itens, function (it, i) {
            var ang = (-90 + (360 / n) * i) * Math.PI / 180;
            it.style.left = cx + 'px';
            it.style.top = cy + 'px';
            it.style.setProperty('--x', Math.round(Math.cos(ang) * raio) + 'px');
            it.style.setProperty('--y', Math.round(Math.sin(ang) * raio) + 'px');
            // de onde saem/voltam: da posição original do botão
            it.style.setProperty('--sx', (bx - cx) + 'px');
            it.style.setProperty('--sy', (by - cy) + 'px');
            it.style.transitionDelay = (reduzir ? 0 : i * 45) + 'ms';
        });
    }

    function abrir() {
        if (aberto) return;
        if (!camada) montar();
        posicionar();
        aberto = true;
        botao.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('rl-aberto');
        camada.setAttribute('aria-hidden', 'false');
        // força o navegador a registrar o estado inicial antes de animar
        void camada.offsetWidth;
        camada.classList.add('aberta');
        botao.classList.add('aberto');
        Array.prototype.forEach.call(camada.querySelectorAll('.rl-item'), function (a) { a.tabIndex = 0; });
        document.addEventListener('keydown', teclado);
        window.addEventListener('resize', aoRedimensionar);
    }

    function fechar() {
        if (!aberto) return;
        aberto = false;
        botao.setAttribute('aria-expanded', 'false');
        camada.classList.remove('aberta');
        botao.classList.remove('aberto');
        camada.setAttribute('aria-hidden', 'true');
        Array.prototype.forEach.call(camada.querySelectorAll('.rl-item'), function (a) { a.tabIndex = -1; });
        document.removeEventListener('keydown', teclado);
        window.removeEventListener('resize', aoRedimensionar);
        setTimeout(function () { if (!aberto) document.documentElement.classList.remove('rl-aberto'); }, reduzir ? 0 : 450);
    }

    function aoRedimensionar() { if (aberto) fechar(); }
    function teclado(e) { if (e.key === 'Escape') { fechar(); botao.focus({ preventScroll: true }); } }

    botao.addEventListener('click', function () { aberto ? fechar() : abrir(); });
})();
