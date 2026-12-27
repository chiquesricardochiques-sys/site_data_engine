// Põe o tema do salão escolhido em res.locals.tema para as telas do cliente.
// NÃO muda: busca de salões (/), perfil do usuário, login/cadastro e chamadas AJAX.
const temaUtil = require('../utils/tema');

const NAO_MUDA = [
    /^\/client\/profile/,
    /^\/client\/ajax/,
    /^\/client\/(curtir|avaliar|avaliacao)/,
    /^\/client\/roleta\/(girar|assinar)/,
    /^\/client\/provador\/gerar/,
    /^\/client\/schedule\/servicos/
];

async function temaSalao(req, res, next) {
    try {
        if (req.method !== 'GET' || !req.path.startsWith('/client')) return next();
        if (NAO_MUDA.some(r => r.test(req.path))) return next();

        const salaoId = req.session?.salao?.id;
        if (!salaoId) return next();

        res.locals.tema = await temaUtil.doSalao(salaoId);
    } catch (erro) {
        console.error('Tema (middleware):', erro.message);
    }
    return next();
}

module.exports = temaSalao;
