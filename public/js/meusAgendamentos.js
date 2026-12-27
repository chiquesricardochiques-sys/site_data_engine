/* ============================================================
   Meus agendamentos: abrir/fechar detalhes e contagem até o horário.
   A barra vai do momento em que o cliente agendou até o horário
   marcado; durante o atendimento, do início ao fim.
   ============================================================ */
(function () {
    'use strict';

    var reduzir = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ---------- detalhes do card ----------
    document.addEventListener('click', function (e) {
        var topo = e.target.closest ? e.target.closest('.ag-topo') : null;
        if (!topo) return;

        var card = topo.closest('.ag');
        if (!card) return;

        var aberto = card.classList.toggle('ag-aberto');
        topo.setAttribute('aria-expanded', aberto ? 'true' : 'false');
    });

    // ---------- contagem ----------
    function numero(v) {
        if (v === undefined || v === null || v === '') return null;
        var n = Number(v);
        return isFinite(n) ? n : null;
    }

    function dois(n) { return (n < 10 ? '0' : '') + n; }

    function prepararContador(card) {
        var inicio = numero(card.dataset.inicio);
        if (inicio === null) return null;

        var fim = numero(card.dataset.fim);
        if (fim === null || fim <= inicio) fim = inicio + 3600000;

        var criado = numero(card.dataset.criado);

        // usa a hora do servidor, então um celular com relógio errado não atrapalha
        var agoraServidor = numero(card.dataset.agora);
        var desvio = agoraServidor === null ? 0 : agoraServidor - Date.now();

        // data de criação no futuro = relógio do banco diferente do servidor: ignora
        var temCriado = criado !== null && criado < inicio &&
            criado <= Date.now() + desvio + 60000;

        var etiqueta = card.querySelector('.ag-etiqueta');
        var icone = etiqueta ? etiqueta.querySelector('i') : null;
        var rotulo = etiqueta ? etiqueta.querySelector('.ag-et-rot') : null;
        var numeros = etiqueta ? etiqueta.querySelector('.ag-et-num') : null;
        var trilho = card.querySelector('.ag-trilho');
        var un = {};

        ['d', 'h', 'm', 's'].forEach(function (u) {
            var el = etiqueta ? etiqueta.querySelector('.ag-un[data-u="' + u + '"]') : null;
            un[u] = { box: el, n: el ? el.querySelector('b') : null };
        });

        var faseAtual = null;

        function mostrar(u, valor) {
            var item = un[u];
            if (!item || !item.n) return;
            var texto = dois(valor);
            if (item.n.textContent === texto) return;
            item.n.textContent = texto;
            if (reduzir) return;
            item.n.classList.remove('ag-vira');
            void item.n.offsetWidth;          // reinicia a animação
            item.n.classList.add('ag-vira');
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
                if (trilho) {
                    // na troca de fase a bolinha volta sem "correr" pela barra
                    trilho.classList.add('ag-sem');
                    setTimeout(function () { trilho.classList.remove('ag-sem'); }, 60);
                }
                if (etiqueta) {
                    etiqueta.classList.remove('ag-et-antes', 'ag-et-durante', 'ag-et-fim');
                    etiqueta.classList.add('ag-et-' + fase);
                }
                if (icone) {
                    icone.className = fase === 'antes' ? 'fas fa-hourglass-half'
                        : fase === 'durante' ? 'fas fa-scissors' : 'fas fa-check';
                }
                if (rotulo) {
                    rotulo.textContent = fase === 'antes' ? 'Faltam'
                        : fase === 'durante' ? 'Termina em' : 'Atendimento encerrado';
                }
                if (numeros) numeros.hidden = fase === 'fim';
                faseAtual = fase;
            }

            if (fase !== 'fim') {
                var total = Math.max(0, Math.floor(restante / 1000));
                var d = Math.floor(total / 86400);
                var h = Math.floor((total % 86400) / 3600);
                var m = Math.floor((total % 3600) / 60);
                var s = total % 60;

                // só mostra a unidade maior quando ela existe
                if (un.d.box) un.d.box.hidden = d === 0;
                if (un.h.box) un.h.box.hidden = d === 0 && h === 0;

                mostrar('d', d);
                mostrar('h', h);
                mostrar('m', m);
                mostrar('s', s);
            }

            var p = fase === 'fim'
                ? 100
                : Math.min(100, Math.max(0, ((agora - ini) / (fimBarra - ini)) * 100));

            if (trilho) {
                trilho.style.setProperty('--p', p.toFixed(2));
                trilho.setAttribute('aria-valuenow', String(Math.round(p)));
            }
        }

        return atualizar;
    }

    function iniciar() {
        var funcoes = [];

        document.querySelectorAll('.ag[data-inicio]').forEach(function (el) {
            var f = prepararContador(el);
            if (f) funcoes.push(f);
        });

        if (!funcoes.length) return;

        function tudo() { funcoes.forEach(function (f) { f(); }); }

        tudo();
        setInterval(tudo, 1000);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) tudo();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciar);
    } else {
        iniciar();
    }
})();
