// ============================================================
// Joinhas (gostei / não gostei) no site.
// Nunca derruba uma tela: se o Go falhar, os botões aparecem zerados
// (e votar mostra a mensagem de erro).
// ============================================================

const salaoApi = require('../services/salaoApi.service');

// Contadores do salão + de cada serviço/profissional.
async function carregar(salaoId, authUserId) {
    if (!salaoId) return null;
    try {
        const r = await salaoApi.curtidasResumo(salaoId, authUserId || null);
        return r?.data || null;
    } catch (erro) {
        console.error('Curtidas: não foi possível carregar:', erro.status || '', erro.message);
        return null;
    }
}

function estrelas(e) {
    const total = Number(e?.total) || 0;
    const media = Number(e?.media) || 0;
    return {
        total,
        media,
        media_fmt: media.toFixed(1).replace('.', ',')
    };
}

function item(c) {
    return {
        curtidas: Number(c?.curtidas) || 0,
        nao_curtidas: Number(c?.nao_curtidas) || 0,
        meu_voto: Number(c?.meu_voto) || 0,
        estrelas: estrelas(c?.estrelas)
    };
}

// Põe curtidas/nao_curtidas/meu_voto em cada item da lista (pelo campo de id).
function anexar(lista, resumoLista, campoId) {
    const mapa = new Map((resumoLista || []).map(x => [Number(x.id), x]));
    return (lista || []).map(it => ({
        ...it,
        ...item(mapa.get(Number(it[campoId])))
    }));
}

function doSalao(resumo) {
    return item(resumo?.salao);
}

module.exports = { carregar, anexar, doSalao, item };
