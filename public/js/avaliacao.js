// Caixa de avaliação do salão (e do profissional). Aparece 10 minutos depois que o
// cliente entrou no site, uma vez, e só se houver um atendimento concluído sem avaliação.
// "Agora não" esconde por 24 horas. Nada aparece "na cara" logo na entrada.
(function () {
    var ESPERA_MS = 10 * 60 * 1000;
    var ADIAR_MS = 24 * 60 * 60 * 1000;
    var TENTAR_DE_NOVO_MS = 60 * 1000;
    var TELAS_OCUPADAS = ['/login', '/client/schedule', '/client/roleta', '/client/provador'];

    function guardar(tipo, chave, valor) {
        try {
            var s = tipo === 'local' ? window.localStorage : window.sessionStorage;
            if (valor === undefined) return s.getItem(chave);
            s.setItem(chave, valor);
        } catch (e) { /* armazenamento bloqueado: segue sem lembrar */ }
        return null;
    }

    // Quando o cliente começou a navegar (vale para toda a visita, entre as páginas).
    var inicio = Number(guardar('sessao', 'cr_inicio')) || 0;
    if (!inicio) {
        inicio = Date.now();
        guardar('sessao', 'cr_inicio', String(inicio));
    }

    function adiado() {
        return Number(guardar('local', 'cr_av_adiado')) > Date.now();
    }

    function ocupada() {
        return TELAS_OCUPADAS.some(function (p) { return location.pathname.indexOf(p) === 0; });
    }

    function agendar(ms) { setTimeout(tentar, ms); }

    function tentar() {
        if (document.getElementById('av-caixa')) return;
        if (adiado()) return;
        var falta = ESPERA_MS - (Date.now() - inicio);
        if (falta > 0) return agendar(falta + 200);
        if (document.hidden || ocupada()) return agendar(TENTAR_DE_NOVO_MS);

        fetch('/client/avaliacao/pendente', {
            credentials: 'same-origin',
            headers: { 'X-Requested-With': 'avaliacao' }
        })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (j) {
                var p = j && j.success && j.data && j.data.pendente;
                if (p) mostrar(p, (j.data.salao && j.data.salao.nome) || '');
            })
            .catch(function () { /* sem conexão: não incomoda */ });
    }

    function el(tag, cls, texto) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (texto != null) n.textContent = texto;
        return n;
    }

    function estrelas(rotulo, onMudar) {
        var linha = el('div', 'av-linha');
        linha.appendChild(el('div', 'av-rotulo', rotulo));
        var grupo = el('div', 'av-estrelas');
        grupo.setAttribute('role', 'radiogroup');
        grupo.setAttribute('aria-label', rotulo);
        var botoes = [];
        for (var i = 1; i <= 5; i++) {
            (function (v) {
                var b = el('button', 'av-estrela', '★');
                b.type = 'button';
                b.setAttribute('aria-label', v + (v === 1 ? ' estrela' : ' estrelas'));
                b.addEventListener('click', function () {
                    botoes.forEach(function (x, k) { x.classList.toggle('on', k < v); });
                    onMudar(v);
                });
                botoes.push(b);
                grupo.appendChild(b);
            })(i);
        }
        linha.appendChild(grupo);
        return linha;
    }

    function mostrar(p, nomeSalao) {
        var notaSalao = 0, notaProf = 0;

        var caixa = el('div', 'av-caixa');
        caixa.id = 'av-caixa';
        caixa.setAttribute('role', 'dialog');
        caixa.setAttribute('aria-labelledby', 'av-titulo');

        var fechar = el('button', 'av-fechar', '×');
        fechar.type = 'button';
        fechar.setAttribute('aria-label', 'Agora não');
        caixa.appendChild(fechar);

        var titulo = el('h3', 'av-titulo', 'Como foi seu atendimento?');
        titulo.id = 'av-titulo';
        caixa.appendChild(titulo);

        var sub = nomeSalao ? nomeSalao : 'seu atendimento';
        if (p.data) sub += ' · ' + p.data;
        caixa.appendChild(el('p', 'av-sub', sub));

        caixa.appendChild(estrelas('O salão', function (v) { notaSalao = v; erro.textContent = ''; }));
        if (p.profissional_nome && p.pedir_profissional !== false) {
            caixa.appendChild(estrelas('Profissional: ' + p.profissional_nome + ' (opcional)', function (v) { notaProf = v; }));
        }

        var comentario = el('textarea', 'av-comentario');
        comentario.rows = 2;
        comentario.maxLength = 500;
        comentario.placeholder = 'Quer contar mais? (opcional)';
        caixa.appendChild(comentario);

        var erro = el('p', 'av-erro');
        erro.setAttribute('role', 'alert');
        caixa.appendChild(erro);

        var acoes = el('div', 'av-acoes');
        var agora = el('button', 'av-btn av-btn-sec', 'Agora não');
        agora.type = 'button';
        var enviar = el('button', 'av-btn av-btn-pri', 'Enviar');
        enviar.type = 'button';
        acoes.appendChild(agora);
        acoes.appendChild(enviar);
        caixa.appendChild(acoes);

        function fecharCaixa() { caixa.classList.remove('av-aberta'); setTimeout(function () { caixa.remove(); }, 250); }
        function adiar() { guardar('local', 'cr_av_adiado', String(Date.now() + ADIAR_MS)); fecharCaixa(); }

        fechar.addEventListener('click', adiar);
        agora.addEventListener('click', adiar);

        enviar.addEventListener('click', function () {
            if (!notaSalao) { erro.textContent = 'Escolha de 1 a 5 estrelas para o salão.'; return; }
            enviar.disabled = true;
            fetch('/client/avaliar', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'avaliacao' },
                body: JSON.stringify({
                    agendamento_id: p.agendamento_id,
                    nota: notaSalao,
                    nota_profissional: notaProf,
                    comentario: comentario.value
                })
            })
                .then(function (r) { return r.json().catch(function () { return {}; }); })
                .then(function (j) {
                    if (j && j.success) {
                        caixa.innerHTML = '';
                        caixa.appendChild(el('h3', 'av-titulo', 'Obrigado pela avaliação!'));
                        caixa.appendChild(el('p', 'av-sub', 'Ela ajuda o salão e os outros clientes.'));
                        setTimeout(fecharCaixa, 2200);
                    } else {
                        erro.textContent = (j && j.message) || 'Não foi possível enviar agora.';
                        enviar.disabled = false;
                    }
                })
                .catch(function () { erro.textContent = 'Sem conexão. Tente de novo.'; enviar.disabled = false; });
        });

        document.body.appendChild(caixa);
        requestAnimationFrame(function () { caixa.classList.add('av-aberta'); });
    }

    var falta = ESPERA_MS - (Date.now() - inicio);
    agendar(Math.max(falta, 0) + 200);
})();
