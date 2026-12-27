// ============================================================
// Roleta de prêmios no site: monta o que as telas precisam.
// Nunca derruba uma tela: se o Go falhar, a roleta só não aparece.
// ============================================================

const salaoApi = require('../services/salaoApi.service');

function pct(v) {
    return String(Number(Number(v).toFixed(2))).replace('.', ',');
}

// "10% de desconto em Corte", "Corte grátis", "1 mês do plano Ouro"
function descricaoPremio(p) {
    if (p.tipo === 'gratis') return `${p.servico_nome || 'Serviço'} grátis`;
    if (p.tipo === 'assinatura') return `1 mês do plano ${p.plano_nome || ''}`.trim();
    return `${pct(p.percentual || 0)}% de desconto em ${p.servico_nome || 'qualquer serviço'}`;
}

function dataCurta(texto) {
    const [d] = String(texto || '').split(' ');
    const [a, m, di] = d.split('-');
    return a && m && di ? `${di}/${m}/${a}` : '';
}

// Transforma a resposta do Go no que as views usam.
function montarView(st) {
    if (!st) return null;

    const primeiro = st.primeiro_percentual > 0
        ? {
            pct: Number(st.primeiro_percentual),
            texto: Number(st.primeiro_percentual) >= 100
                ? 'primeiro agendamento grátis'
                : `${pct(st.primeiro_percentual)}% de desconto no primeiro agendamento`,
            // vale para este cliente? (visitante: mostra como convite)
            vale: !st.logado || st.eh_primeiro === true
        }
        : null;

    const premios = (st.premios || []).map((p) => ({
        ...p,
        descricao: descricaoPremio(p),
        validade_fmt: p.expira_em ? dataCurta(p.expira_em) : null,
        eh_assinatura: p.tipo === 'assinatura',
        pode_assinar: p.tipo === 'assinatura' && p.status === 'disponivel',
        aguardando: p.tipo === 'assinatura' && p.status === 'solicitado',
        usavel: p.tipo !== 'assinatura'
    }));

    const meta = Number(st.meta) || 0;

    return {
        ativa: st.ativa === true && (st.fatias || []).length > 0,
        meta,
        validade_dias: st.validade_dias || 0,
        primeiro: primeiro && primeiro.vale ? primeiro : null,

        logado: st.logado === true,
        favorito: st.favorito === true,

        concluidos: st.concluidos || 0,
        giros: st.giros || 0,
        progresso: st.progresso || 0,
        faltam: st.faltam || 0,
        progresso_pct: meta > 0 ? Math.min(100, Math.round(((st.progresso || 0) / meta) * 100)) : 0,
        pode_girar: st.pode_girar === true,

        fatias: st.fatias || [],
        premios,
        premios_usaveis: premios.filter((p) => p.usavel),
        avisos: (st.avisos || []).map((p) => ({ ...p, descricao: descricaoPremio(p) }))
    };
}

// Carrega e monta. Devolve null se o Go falhar.
async function carregar(salaoId, authUserId) {
    if (!salaoId) return null;

    try {
        const resp = await salaoApi.roletaStatus(salaoId, authUserId || null);
        return montarView(resp?.data);
    } catch (erro) {
        console.error('Roleta: não foi possível consultar:', erro.status || '', erro.message);
        return null;
    }
}

// Marca os avisos como vistos (o aviso "você ganhou uma assinatura" aparece uma vez só).
// Roda sem esperar e sem derrubar nada.
function marcarAvisosVistos(authUserId, avisos) {
    (avisos || []).forEach((a) => {
        salaoApi.roletaVisto(authUserId, a.id).catch((erro) => {
            console.error('Roleta: não consegui marcar o aviso como visto:', erro.status || '', erro.message);
        });
    });
}

module.exports = { carregar, montarView, descricaoPremio, marcarAvisosVistos, pct };
