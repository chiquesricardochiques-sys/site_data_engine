// POST /client/curtir  (JSON) — gostei / não gostei / tirar o voto.
// Só o nosso JavaScript manda o cabeçalho X-Requested-With: curtir.
const salaoApi = require('../../services/salaoApi.service');

const ALVOS = ['salao', 'servico', 'profissional'];

function responder(res, status, corpo) {
    res.set('Cache-Control', 'no-store');
    return res.status(status).json(corpo);
}

async function votar(req, res) {
    if (req.get('X-Requested-With') !== 'curtir') {
        return responder(res, 403, { success: false, message: 'Pedido não permitido.' });
    }

    const salao = req.session?.salao;
    const cliente = req.session?.cliente;

    if (!cliente?.auth_user_id) {
        return responder(res, 401, {
            success: false,
            login: true,
            message: 'Entre na sua conta para curtir.'
        });
    }
    // O salão vem da página (pode ver a página de um salão que não é o da sessão).
    // Não é risco: o Go confere que o serviço/profissional pertence a esse salão.
    const salaoId = Number(req.body?.salao_id) > 0 ? Number(req.body.salao_id) : Number(salao?.id);

    if (!(salaoId > 0)) {
        return responder(res, 400, { success: false, message: 'Escolha um salão primeiro.' });
    }

    const alvo = String(req.body?.alvo || '');
    const itemId = Number(req.body?.item_id) || 0;
    const voto = Number(req.body?.voto);

    if (!ALVOS.includes(alvo) || ![1, -1, 0].includes(voto) || (alvo !== 'salao' && itemId <= 0)) {
        return responder(res, 400, { success: false, message: 'Pedido inválido.' });
    }

    try {
        const r = await salaoApi.curtidasVotar({
            salaoId,
            authUserId: cliente.auth_user_id,
            alvo,
            itemId,
            voto
        });
        return responder(res, 200, { success: true, data: r.data });
    } catch (erro) {
        const status = [400, 404].includes(erro.status) ? erro.status : 502;
        return responder(res, status, {
            success: false,
            message: status === 502 ? 'Não foi possível registrar agora. Tente de novo.' : erro.message
        });
    }
}

module.exports = { votar };
