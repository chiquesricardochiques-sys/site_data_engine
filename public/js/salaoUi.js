/* ============================================================
   Tela do salão: status do cliente, políticas e entrada ao rolar.
   Sem dependências. Cada parte só roda se o elemento existir.
   ============================================================ */
(function () {
    'use strict';

    var reduzir = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---------- políticas: abrir e fechar ----------
    document.addEventListener('click', function (e) {
        var botao = e.target.closest ? e.target.closest('.pol-cab') : null;
        if (!botao) return;

        var bloco = botao.parentElement;
        var aberta = bloco.classList.toggle('pol-aberta');
        botao.setAttribute('aria-expanded', aberta ? 'true' : 'false');
    });

    // ---------- entrada suave ao rolar ----------
    function revelar() {
        var itens = document.querySelectorAll('[data-rev]');
        if (!itens.length) return;

        if (reduzir || !('IntersectionObserver' in window)) {
            itens.forEach(function (el) { el.classList.add('rev-ok'); });
            return;
        }

        var obs = new IntersectionObserver(function (entradas) {
            entradas.forEach(function (en) {
                if (!en.isIntersecting) return;
                en.target.classList.add('rev-ok');
                obs.unobserve(en.target);
            });
        }, { threshold: 0.12 });

        itens.forEach(function (el) { obs.observe(el); });
    }

    // ---------- status do agendamento ----------
    function numero(v) {
        if (v === undefined || v === null || v === '') return null;
        var n = Number(v);
        return isFinite(n) ? n : null;
    }

    function dois(n) { return (n < 10 ? '0' : '') + n; }

    function iniciarStatus(el) {
        var inicio = numero(el.dataset.inicio);
        if (inicio === null) return;

        var fim = numero(el.dataset.fim);
        if (fim === null || fim <= inicio) fim = inicio + 3600000;

        var criado = numero(el.dataset.criado);

        // usa a hora do servidor, então um celular com relógio errado não atrapalha
        var agoraServidor = numero(el.dataset.agora);
        var desvio = agoraServidor === null ? 0 : agoraServidor - Date.now();

        // data de criação no futuro = relógio do banco diferente do servidor: ignora
        var temCriado = criado !== null && criado < inicio &&
            criado <= Date.now() + desvio + 60000;

        var sub = document.getElementById('st-sub');
        var rotulo = document.getElementById('st-rotulo');
        var trilho = document.getElementById('st-trilho');
        var pct = document.getElementById('st-pct');
        var e1t = document.getElementById('st-e1-t');
        var e1v = document.getElementById('st-e1-v');
        var e2t = document.getElementById('st-e2-t');
        var e2v = document.getElementById('st-e2-v');
        var segsBox = el.querySelector('.st-segs');
        var segs = {};

        ['d', 'h', 'm', 's'].forEach(function (u) {
            var seg = el.querySelector('.st-seg[data-u="' + u + '"]');
            segs[u] = { seg: seg, n: seg ? seg.querySelector('.st-n') : null };
        });

        var faseAtual = null;
        var subAtual = '';

        function trocarTexto(alvo, texto) {
            if (!alvo || alvo.textContent === texto) return;
            alvo.textContent = texto;
        }

        function mostrarNumero(u, valor) {
            var item = segs[u];
            if (!item || !item.n) return;
            var texto = dois(valor);
            if (item.n.textContent === texto) return;
            item.n.textContent = texto;
            if (reduzir) return;
            item.n.classList.remove('st-vira');
            void item.n.offsetWidth;          // reinicia a animação
            item.n.classList.add('st-vira');
        }

        function definirSub(texto) {
            if (!sub || texto === subAtual) return;
            var primeira = subAtual === '';
            subAtual = texto;
            sub.textContent = texto;
            if (primeira || reduzir) return;
            sub.classList.remove('st-troca');
            void sub.offsetWidth;
            sub.classList.add('st-troca');
        }

        function atualizar() {
            var agora = Date.now() + desvio;
            var fase, ini, fimBarra, restante;

            if (agora < inicio) {
                fase = 'antes';
                // a barra vai do momento em que o cliente agendou até o horário marcado
                ini = temCriado ? criado : inicio - 86400000;
                fimBarra = inicio;
                restante = inicio - agora;
            } else if (agora < fim) {
                fase = 'durante';
                ini = inicio;
                fimBarra = fim;
                restante = fim - agora;
            } else {
                fase = 'fim';
                ini = inicio;
                fimBarra = fim;
                restante = 0;
            }

            if (fase !== faseAtual) {
                // na troca de fase a bolinha volta sem "correr" pela barra
                if (trilho) {
                    trilho.classList.add('st-sem');
                    setTimeout(function () { trilho.classList.remove('st-sem'); }, 60);
                }

                if (fase === 'antes') {
                    trocarTexto(rotulo, 'Faltam');
                    trocarTexto(e1t, temCriado ? 'Agendado' : 'Há 24h');
                    trocarTexto(e1v, temCriado ? (el.dataset.criadoFmt || '') : '');
                    trocarTexto(e2t, 'Horário');
                    trocarTexto(e2v, el.dataset.inicioFmt || el.dataset.hora || '');
                } else if (fase === 'durante') {
                    trocarTexto(rotulo, 'Termina em');
                    trocarTexto(e1t, 'Início');
                    trocarTexto(e1v, el.dataset.hora || '');
                    trocarTexto(e2t, 'Fim');
                    trocarTexto(e2v, el.dataset.horaFim || '');
                } else {
                    trocarTexto(rotulo, 'Encerrado');
                    trocarTexto(e1t, 'Início');
                    trocarTexto(e1v, el.dataset.hora || '');
                    trocarTexto(e2t, 'Fim');
                    trocarTexto(e2v, el.dataset.horaFim || '');
                }
                faseAtual = fase;
            }

            // tempo restante
            var total = Math.max(0, Math.floor(restante / 1000));
            var d = Math.floor(total / 86400);
            var h = Math.floor((total % 86400) / 3600);
            var m = Math.floor((total % 3600) / 60);
            var s = total % 60;

            var mostrarDias = d > 0;
            if (segs.d.seg) segs.d.seg.hidden = !mostrarDias;
            if (segsBox) segsBox.style.gridTemplateColumns =
                'repeat(' + (mostrarDias ? 4 : 3) + ', 1fr)';

            mostrarNumero('d', d);
            mostrarNumero('h', h);
            mostrarNumero('m', m);
            mostrarNumero('s', s);

            // posição da bolinha: tempo decorrido / tempo total
            var p = fase === 'fim'
                ? 100
                : Math.min(100, Math.max(0, ((agora - ini) / (fimBarra - ini)) * 100));

            if (trilho) trilho.style.setProperty('--p', p.toFixed(2));
            if (pct) pct.textContent = Math.round(p) + '%';

            if (fase === 'antes') {
                if (d >= 1) definirSub('Seu horário está marcado');
                else if (h >= 1) definirSub('Falta pouco para o seu horário');
                else definirSub('Está chegando, prepare-se');
            } else if (fase === 'durante') {
                definirSub('Seu atendimento está acontecendo');
            } else {
                definirSub('Horário encerrado');
            }
        }

        atualizar();
        setInterval(atualizar, 1000);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) atualizar();
        });
    }

    function iniciar() {
        revelar();
        var st = document.getElementById('st');
        if (st) iniciarStatus(st);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }
})();
