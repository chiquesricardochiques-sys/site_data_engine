const salaoApi = require('../services/salaoApi.service');

// Exige um salão escolhido na sessão e deixa o salao_id disponível
// para todas as chamadas ao Go feitas durante esta requisição.
function salaoSelecionado(req, res, next) {
    const salao = req.session?.salao;

    if (!salao?.id) {
        return res.redirect('/');
    }

    // disponível nas views: {{salaoAtual.nome}}
    res.locals.salaoAtual = salao;

    return salaoApi.executarComSalao(salao.id, next);
}

module.exports = salaoSelecionado;