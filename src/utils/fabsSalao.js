// Botões flutuantes (roleta + provador de IA) para as telas de agendar e
// "meus agendamentos". Nunca derruba a tela: se algo falhar, só não mostra.
const salaoApi = require('../services/salaoApi.service');
const roletaUtil = require('./roleta');

function estadoProvador(disponivel, logado, favoritoId, salaoId) {
    if (!disponivel) return null;
    if (!logado) return 'deslogado';
    const fav = Number(favoritoId) || 0;
    if (fav > 0 && fav === Number(salaoId)) return 'liberado';
    return fav > 0 ? 'outro-favorito' : 'sem-favorito';
}

async function carregar(req) {
    const salaoId = req.session?.salao?.id;
    const cliente = req.session?.cliente;
    const logado = !!cliente?.auth_user_id;

    if (!salaoId) return null;

    let provadorDisponivel = false;
    try {
        provadorDisponivel = await salaoApi.provadorDisponivel(salaoId);
    } catch (e) {
        provadorDisponivel = false;
    }

    const roleta = await roletaUtil.carregar(salaoId, logado ? cliente.auth_user_id : null);

    const provadorEstado = estadoProvador(
        provadorDisponivel, logado, cliente?.salao_favorito_id, salaoId
    );

    const roletaVisivel = !!(roleta && roleta.ativa && roleta.favorito);

    if (!roletaVisivel && !provadorEstado) return null;

    return {
        roleta: roletaVisivel ? roleta : null,
        provadorEstado
    };
}

module.exports = { carregar, estadoProvador };
