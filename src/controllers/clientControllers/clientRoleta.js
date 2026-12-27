// ============================================================
// ROLETA DE PRÊMIOS
//   GET  /client/roleta           tela da roleta (login + salão favorito com a roleta ligada)
//   POST /client/roleta/girar     gira (JSON)
//   POST /client/roleta/assinar   pede a assinatura ganha (JSON)
//
// O sorteio acontece no servidor Go. O site só mostra o resultado: o navegador
// nunca decide o prêmio.
// ============================================================

const salaoApi = require('../../services/salaoApi.service');
const roletaUtil = require('../../utils/roleta');

// Barreira simples contra formulários de outros sites: só o nosso JavaScript
// manda este cabeçalho (um formulário externo não consegue).
const CABECALHO = 'roleta';

// JSON seguro dentro de <script type="application/json">
function jsonParaHtml(valor) {
    return JSON.stringify(valor)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029');
}

async function mostrarRoleta(req, res) {
    const salao = req.session?.salao;
    const cliente = req.session?.cliente;

    try {
        const roleta = await roletaUtil.carregar(salao.id, cliente.auth_user_id);

        // Salão sem roleta (ou roleta desligada): volta para a home.
        if (!roleta || !roleta.ativa) return res.redirect('/client/home');

        // O aviso "você ganhou uma assinatura" aparece uma vez só.
        roletaUtil.marcarAvisosVistos(cliente.auth_user_id, roleta.avisos);

        return res.render('client/roleta', {
            styleClient: 'roleta.css',
            client: true,
            logado: true,
            cliente,
            salao: { nome: salao.nome, slug: salao.slug },
            roleta,
            dadosJson: jsonParaHtml({
                fatias: roleta.fatias,
                podeGirar: roleta.pode_girar
            })
        });
    } catch (erro) {
        console.error('Roleta: erro ao abrir a tela:', erro.status || '', erro.message);
        return res.redirect('/client/home');
    }
}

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

    if (!salao?.id || !cliente?.auth_user_id) {
        responder(res, 401, { success: false, message: 'Entre na sua conta para usar a roleta.' });
        return null;
    }

    return { salao, cliente };
}

function falhaApi(res, erro, padrao) {
    const status = [400, 403, 404, 409].includes(erro.status) ? erro.status : 502;
    return responder(res, status, {
        success: false,
        message: status === 502 ? padrao : erro.message
    });
}

async function girar(req, res) {
    const ctx = contexto(req, res);
    if (!ctx) return;

    try {
        const resp = await salaoApi.roletaGirar({
            salaoId: ctx.salao.id,
            authUserId: ctx.cliente.auth_user_id,
            nomeCliente: ctx.cliente.nome
        });

        const d = resp.data || {};
        const premio = d.premio
            ? { ...d.premio, descricao: roletaUtil.descricaoPremio(d.premio) }
            : null;

        return responder(res, 200, {
            success: true,
            data: {
                ganhou: d.ganhou === true,
                indice: Number(d.indice) || 0,
                fatias: d.fatias || [],
                sorteado: d.sorteado || null,
                premio,
                status: roletaUtil.montarView(d.status)
            }
        });
    } catch (erro) {
        console.error('Roleta: falha ao girar:', erro.status || '', erro.message);
        return falhaApi(res, erro, 'Não foi possível girar agora. Tente de novo.');
    }
}

async function assinar(req, res) {
    const ctx = contexto(req, res);
    if (!ctx) return;

    try {
        await salaoApi.roletaAssinar({
            salaoId: ctx.salao.id,
            authUserId: ctx.cliente.auth_user_id,
            ganhoId: Number(req.body?.ganho_id),
            nomeCliente: ctx.cliente.nome
        });

        return responder(res, 200, {
            success: true,
            message: 'Pedido enviado! O salão vai confirmar a sua assinatura.'
        });
    } catch (erro) {
        console.error('Roleta: falha ao pedir assinatura:', erro.status || '', erro.message);
        return falhaApi(res, erro, 'Não foi possível enviar o pedido agora. Tente de novo.');
    }
}

module.exports = { mostrarRoleta, girar, assinar };
