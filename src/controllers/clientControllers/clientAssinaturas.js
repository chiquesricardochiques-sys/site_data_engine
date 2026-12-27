// ============================================================
// clientAssinaturas.js
//
// Planos de assinatura do salão, vistos pelo CLIENTE.
// O cliente paga direto ao salão (Pix); o dono confirma no app.
// ============================================================

const salaoApi = require('../../services/salaoApi.service');

const MENSAGENS = {
    ok: { tipo: 'ok', texto: 'Pedido enviado! Faça o pagamento ao salão e aguarde a confirmação.' },
    ja: { tipo: 'erro', texto: 'Você já tem uma assinatura em andamento neste salão.' },
    plano: { tipo: 'erro', texto: 'Este plano não está mais disponível.' },
    cancelada: { tipo: 'ok', texto: 'Assinatura cancelada.' },
    erro: { tipo: 'erro', texto: 'Não foi possível concluir agora. Tente novamente.' }
};

function formatarPreco(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });
}

function formatarData(iso) {
    if (!iso) return '';
    const [a, m, d] = String(iso).split('-');
    return a && m && d ? `${d}/${m}/${a}` : iso;
}

function soDigitos(valor) {
    return String(valor || '').replace(/\D/g, '');
}

function prepararPlano(p) {
    return {
        id: p.id,
        nome: p.nome,
        descricao: p.descricao || '',
        preco_fmt: formatarPreco(p.preco),
        usos_por_mes: p.usos_por_mes,
        servicos: (p.servicos || []).map(s => s.nome)
    };
}

function prepararPagamento(pg) {
    if (!pg) return null;

    const zap = soDigitos(pg.whatsapp);

    return {
        salao_nome: pg.salao_nome,
        chave_pix: pg.chave_pix || '',
        tipo_pix: pg.chave_pix_tipo || '',
        titular_pix: pg.nome_titular_pix || '',
        whatsapp_link: zap ? `https://wa.me/${zap}` : ''
    };
}

function prepararAssinatura(a) {
    if (!a) return null;

    return {
        id: a.id,
        plano_nome: a.plano_nome,
        preco_fmt: formatarPreco(a.preco),
        aguardando: a.status === 'aguardando',
        ativa: a.status === 'ativa',
        em_dia: Boolean(a.em_dia),
        pago_ate_fmt: formatarData(a.pago_ate),
        usos_por_mes: a.usos_por_mes,
        usos_no_mes: a.usos_no_mes,
        usos_restantes: a.usos_restantes
    };
}

// Usado pela tela de detalhes do salão.
// Nunca lança erro: sem planos ou com a API fora, a seção só não aparece.
async function carregarAssinaturas(req, salaoId) {
    const authUserId = req.session?.cliente?.auth_user_id || null;
    const aviso = MENSAGENS[req.query.assinatura] || null;

    try {
        const resp = await salaoApi.planosDoSalao(salaoId, authUserId);
        const data = resp?.data || {};
        const assinatura = prepararAssinatura(data.assinatura);

        const pagamento = prepararPagamento(data.pagamento);

        return {
            planos: (data.planos || []).map(prepararPlano),
            minhaAssinatura: assinatura,
            pagamentoAssinatura: pagamento,
            avisoAssinatura: aviso
        };
    } catch (error) {
        console.error('Erro ao carregar planos do salão:', error.data || error.message);

        return {
            planos: [],
            minhaAssinatura: null,
            pagamentoAssinatura: null,
            avisoAssinatura: aviso
        };
    }
}

module.exports = {
    carregarAssinaturas,
    prepararPagamento,
    MENSAGENS
};

// ============================================================
// POST /salao/:slug/assinar
// Sem login: guarda a volta e manda para o login.
// O salão vem do slug (servidor), nunca do formulário.
// ============================================================

function voltarParaSalao(res, slug, codigo) {
    const destino = `/salao/${encodeURIComponent(slug)}`;
    return res.redirect(
        codigo ? `${destino}?assinatura=${codigo}#planos` : `${destino}#planos`
    );
}

async function salaoDoSlug(slug) {
    const resp = await salaoApi.salaoPorSlug(slug);
    return resp?.data?.salao?.id || null;
}

async function assinar(req, res) {
    const slug = String(req.params.slug || '').toLowerCase();
    const authUserId = req.session?.cliente?.auth_user_id;

    if (!authUserId) {
        req.session.aposLogin = `/salao/${encodeURIComponent(slug)}#planos`;
        return req.session.save(() => res.redirect('/login'));
    }

    try {
        const salaoId = await salaoDoSlug(slug);

        if (!salaoId) return res.redirect('/?erro=salao');

        await salaoApi.assinarPlano({
            salao_id: salaoId,
            auth_user_id: authUserId,
            plano_id: req.body?.plano_id,
            // nome vem da sessão (servidor), nunca do formulário
            nome_cliente: req.session.cliente.nome
        });

        return voltarParaSalao(res, slug, 'ok');

    } catch (error) {
        if (error.status === 409) return voltarParaSalao(res, slug, 'ja');
        if (error.status === 404) return voltarParaSalao(res, slug, 'plano');

        console.error('Erro ao assinar plano:', error.data || error.message);
        return voltarParaSalao(res, slug, 'erro');
    }
}

// ============================================================
// POST /salao/:slug/assinatura/cancelar
// ============================================================

async function cancelar(req, res) {
    const slug = String(req.params.slug || '').toLowerCase();
    const authUserId = req.session?.cliente?.auth_user_id;

    if (!authUserId) {
        req.session.aposLogin = `/salao/${encodeURIComponent(slug)}#planos`;
        return req.session.save(() => res.redirect('/login'));
    }

    try {
        const salaoId = await salaoDoSlug(slug);

        if (!salaoId) return res.redirect('/?erro=salao');

        await salaoApi.cancelarAssinatura({
            salao_id: salaoId,
            auth_user_id: authUserId,
            assinatura_id: req.body?.assinatura_id
        });

        return voltarParaSalao(res, slug, 'cancelada');

    } catch (error) {
        console.error('Erro ao cancelar assinatura:', error.data || error.message);
        return voltarParaSalao(res, slug, 'erro');
    }
}

module.exports.assinar = assinar;
module.exports.cancelar = cancelar;
