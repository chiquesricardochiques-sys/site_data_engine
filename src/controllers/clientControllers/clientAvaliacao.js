// ============================================================
// Caixa de avaliação (estrelas do salão e do profissional)
//   GET  /client/avaliacao/pendente   o que avaliar agora (ou nada)
//   POST /client/avaliar              grava as estrelas
// O site só mostra a caixa 10 minutos depois que o cliente entrou (feito no navegador).
// Quem decide se pode avaliar (atendimento concluído, 1 por semana por salão) é o Go.
// ============================================================

const salaoApi = require('../../services/salaoApi.service');

const CABECALHO = 'avaliacao';

function responder(res, status, corpo) {
    res.set('Cache-Control', 'no-store');
    return res.status(status).json(corpo);
}

function contexto(req, res) {
    if (req.get('X-Requested-With') !== CABECALHO) {
        responder(res, 403, { success: false, message: 'Pedido não permitido.' });
        return null;
    }

    const salao = req.session?.salao;
    const cliente = req.session?.cliente;

    if (!cliente?.auth_user_id) {
        responder(res, 401, { success: false, message: 'Entre na sua conta para avaliar.' });
        return null;
    }

    return { salao, cliente };
}

async function pendente(req, res) {
    const ctx = contexto(req, res);
    if (!ctx) return;

    // sem salão escolhido: não há o que avaliar
    if (!ctx.salao?.id) {
        return responder(res, 200, { success: true, data: { pendente: null } });
    }

    try {
        const r = await salaoApi.avaliacaoPendente(ctx.salao.id, ctx.cliente.auth_user_id);
        return responder(res, 200, {
            success: true,
            data: { pendente: r?.data?.pendente || null, salao: { nome: ctx.salao.nome || '' } }
        });
    } catch (erro) {
        // nunca atrapalha o cliente: se falhar, simplesmente não mostra a caixa
        console.error('Avaliação: não foi possível consultar:', erro.status || '', erro.message);
        return responder(res, 200, { success: true, data: { pendente: null } });
    }
}

async function avaliar(req, res) {
    const ctx = contexto(req, res);
    if (!ctx) return;

    const agendamentoId = Number(req.body?.agendamento_id) || 0;
    const nota = Number(req.body?.nota) || 0;
    const notaProf = Number(req.body?.nota_profissional) || 0;

    if (agendamentoId <= 0 || nota < 1 || nota > 5 || notaProf < 0 || notaProf > 5) {
        return responder(res, 400, { success: false, message: 'Escolha de 1 a 5 estrelas para o salão.' });
    }

    try {
        await salaoApi.avaliarAtendimento({
            auth_user_id: ctx.cliente.auth_user_id,
            agendamento_id: agendamentoId,
            nota,
            nota_profissional: notaProf,
            comentario: String(req.body?.comentario || '')
        });
        return responder(res, 200, { success: true, message: 'Obrigado pela sua avaliação!' });
    } catch (erro) {
        const status = [400, 409].includes(erro.status) ? erro.status : 502;
        return responder(res, status, {
            success: false,
            message: status === 502 ? 'Não foi possível enviar agora. Tente de novo.' : erro.message
        });
    }
}

module.exports = { pendente, avaliar };
