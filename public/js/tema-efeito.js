// Efeito nos cards do salão: brilho | flutuar | carrossel | vitrine (carrossel + brilho)
// Vale nas telas do salão (<html data-efeito>) e em cada card da busca (.salao-card[data-efeito]).
// Não faz nada com animação estática ou quando o aparelho pede "menos movimento".
(function () {
    'use strict';
    var reduz = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduz) return;

    function lista(efeito) {
        return {
            brilho: efeito === 'brilho' || efeito === 'vitrine',
            flutuar: efeito === 'flutuar',
            carrossel: efeito === 'carrossel' || efeito === 'vitrine'
        };
    }

    function marcar(els, f) {
        Array.prototype.forEach.call(els, function (el, i) {
            el.style.setProperty('--tm-fx', (i % 6) * 0.7 + 's');
            if (f.brilho) el.classList.add('tm-brilho');
            if (f.flutuar) el.classList.add('tm-flutuar');
        });
    }

    // lista que anda sozinha; para ao tocar/passar o mouse
    function carrossel(ul, comPontos) {
        if (!ul || ul.__tm || ul.children.length < 2) return;
        ul.__tm = true;
        ul.classList.add('tm-carrossel');
        var itens = Array.prototype.slice.call(ul.children), atual = 0, pausa = 0, pontos = null;
        if (comPontos) {
            pontos = document.createElement('div');
            pontos.className = 'tm-pontos';
            itens.forEach(function () { pontos.appendChild(document.createElement('i')); });
            ul.parentNode.insertBefore(pontos, ul.nextSibling);
        }
        function pos(it) { return it.getBoundingClientRect().left - ul.getBoundingClientRect().left + ul.scrollLeft; }
        function marca() {
            if (!pontos) return;
            Array.prototype.forEach.call(pontos.children, function (p, i) { p.classList.toggle('on', i === atual); });
        }
        function ir(i) {
            atual = (i + itens.length) % itens.length;
            ul.scrollTo({ left: pos(itens[atual]), behavior: 'smooth' });
            marca();
        }
        ['pointerdown', 'touchstart', 'wheel', 'focusin'].forEach(function (ev) {
            ul.addEventListener(ev, function () { pausa = Date.now() + 7000; }, { passive: true });
        });
        ul.addEventListener('mouseenter', function () { pausa = Date.now() + 4000; });
        ul.addEventListener('scroll', function () {
            // sincroniza a posição quando a pessoa arrasta
            var x = ul.scrollLeft, melhor = 0, d = 1e9;
            itens.forEach(function (it, i) { var k = Math.abs(pos(it) - x); if (k < d) { d = k; melhor = i; } });
            if (melhor !== atual) { atual = melhor; marca(); }
        }, { passive: true });
        setInterval(function () {
            if (document.hidden || Date.now() < pausa) return;
            var r = ul.getBoundingClientRect();
            if (r.bottom < 0 || r.top > innerHeight) return; // fora da tela: não anda
            ir(atual + 1);
        }, 3200);
        marca();
    }

    function telaDoSalao() {
        var h = document.documentElement, efeito = h.getAttribute('data-efeito');
        if (!efeito || efeito === 'nenhum' || h.getAttribute('data-anim') === 'estatica') return;
        var f = lista(efeito);
        marcar(document.querySelectorAll('.detalhes-item, .detalhes-prof, .plano-card, .info-bloco'), f);
        if (f.carrossel) {
            document.querySelectorAll('.detalhes-lista, .detalhes-equipe').forEach(function (ul) { carrossel(ul, true); });
        }
    }

    function cardDaBusca(card) {
        if (card.__tmFx) return;
        card.__tmFx = true;
        var efeito = card.getAttribute('data-efeito');
        if (!efeito || efeito === 'nenhum' || card.getAttribute('data-anim') === 'estatica') return;
        var f = lista(efeito);
        var todos = document.querySelectorAll('.salao-card[data-efeito]');
        marcar([card], f);
        card.style.setProperty('--tm-fx', ((Array.prototype.indexOf.call(todos, card)) % 6) * 0.7 + 's');
        if (f.carrossel) carrossel(card.querySelector('.salao-especialidades'), false);
    }

    function iniciar() {
        telaDoSalao();
        document.querySelectorAll('.salao-card[data-efeito]').forEach(cardDaBusca);
        if ('MutationObserver' in window && document.querySelector('.saloes')) {
            new MutationObserver(function (muts) {
                muts.forEach(function (m) {
                    m.addedNodes.forEach(function (n) {
                        if (n.nodeType !== 1) return;
                        if (n.matches && n.matches('.salao-card[data-efeito]')) cardDaBusca(n);
                        else if (n.querySelectorAll) n.querySelectorAll('.salao-card[data-efeito]').forEach(cardDaBusca);
                    });
                });
            }).observe(document.body, { childList: true, subtree: true });
        }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
