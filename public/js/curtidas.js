// Joinhas: gostei / não gostei / tirar o voto. Quem decide e guarda é o servidor.
(function () {
    function atualizar(box, dados) {
        var voto = Number(dados.meu_voto) || 0;
        box.dataset.voto = String(voto);
        var up = box.querySelector('.cur-up');
        var down = box.querySelector('.cur-down');
        var nUp = up.querySelector('.cur-n');
        var nDown = down.querySelector('.cur-n');
        if (nUp) nUp.textContent = String(dados.curtidas);       // sem número quando o salão esconde
        if (nDown) nDown.textContent = String(dados.nao_curtidas);
        up.classList.toggle('on', voto === 1);
        down.classList.toggle('on', voto === -1);
        up.setAttribute('aria-pressed', voto === 1 ? 'true' : 'false');
        down.setAttribute('aria-pressed', voto === -1 ? 'true' : 'false');
    }

    function aviso(box, texto) {
        var n = document.createElement('span');
        n.className = 'cur-aviso';
        n.textContent = texto;
        box.appendChild(n);
        setTimeout(function () { n.remove(); }, 3500);
    }

    document.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('.cur-btn') : null;
        if (!btn || btn.classList.contains('cur-fixo')) return;

        // o botão pode estar dentro de um card que é link
        e.preventDefault();
        e.stopPropagation();

        var box = btn.closest('.cur');
        if (!box || box.dataset.ocupado === '1') return;

        var clicado = Number(btn.dataset.voto);
        var atual = Number(box.dataset.voto) || 0;
        var novo = atual === clicado ? 0 : clicado;

        box.dataset.ocupado = '1';
        box.classList.add('cur-ocupado');

        fetch('/client/curtir', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'curtir' },
            body: JSON.stringify({
                salao_id: Number(box.dataset.salao) || 0,
                alvo: box.dataset.alvo,
                item_id: Number(box.dataset.item) || 0,
                voto: novo
            })
        })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); })
            .then(function (x) {
                if (x.status === 401) {
                    window.location.href = '/login';
                    return;
                }
                if (x.j && x.j.success && x.j.data) {
                    atualizar(box, x.j.data);
                } else {
                    aviso(box, (x.j && x.j.message) || 'Não foi possível curtir agora.');
                }
            })
            .catch(function () { aviso(box, 'Sem conexão. Tente de novo.'); })
            .then(function () {
                box.dataset.ocupado = '0';
                box.classList.remove('cur-ocupado');
            });
    }, true);
})();
