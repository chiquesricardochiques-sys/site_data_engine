// ============================================================
// Aparência do salão (formato + paleta + animação).
// O dono escolhe no app admin; o site pinta as telas do cliente com isso.
// Nunca derruba uma tela: se o Go falhar, o salão aparece no padrão.
// Cache curto em memória para não consultar o Go a cada página.
// ============================================================

const salaoApi = require('../services/salaoApi.service');

const FORMATOS = ['padrao', 'masculino', 'feminino', 'moderno'];
const PALETAS = ['padrao', 'branco_azul', 'preto_dourado', 'rosa_branco', 'branco_roxo', 'preto_rosa', 'preto_branco', 'verde_branco'];
const EFEITOS = ['nenhum', 'brilho', 'flutuar', 'carrossel', 'vitrine'];
const CARDS = ['padrao', 'imagem', 'compacto', 'horizontal'];
const ANIMACOES = ['estatica', 'suave', 'animada', 'intensa'];

// Efeito do nível "intensa": fogo, água ou ar, conforme o formato
const ELEMENTO = { masculino: 'fogo', moderno: 'agua', feminino: 'ar', padrao: 'ar' };

const TTL_MS = Number(process.env.TEMA_CACHE_MS ?? 30000);
const cache = new Map(); // salaoId -> { ate, tema }

function normalizar(t) {
    const formato = FORMATOS.includes(t?.formato) ? t.formato : 'padrao';
    const paleta = PALETAS.includes(t?.paleta) ? t.paleta : 'padrao';
    const animacao = ANIMACOES.includes(t?.animacao) ? t.animacao : 'suave';
    const efeito = EFEITOS.includes(t?.efeito) ? t.efeito : 'nenhum';
    const card = CARDS.includes(t?.card) ? t.card : 'padrao';
    return { formato, paleta, animacao, efeito, card, elemento: ELEMENTO[formato] };
}

async function doSalao(salaoId) {
    const id = Number(salaoId) || 0;
    if (id <= 0) return null;

    const guardado = cache.get(id);
    if (guardado && guardado.ate > Date.now()) return guardado.tema;

    let tema;
    try {
        const r = await salaoApi.temaDoSalao(id);
        tema = normalizar(r?.data);
    } catch (erro) {
        console.error('Tema: não foi possível carregar:', erro.status || '', erro.message);
        tema = normalizar(null);
    }

    cache.set(id, { ate: Date.now() + TTL_MS, tema });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return tema;
}

// Para o card da busca (os dados já vêm do Go junto com o salão)
function doCard(s) {
    return normalizar({ formato: s?.tema_formato, paleta: s?.tema_paleta, animacao: s?.tema_animacao, efeito: s?.tema_efeito, card: s?.tema_card });
}

function limparCache(salaoId) {
    if (salaoId) cache.delete(Number(salaoId)); else cache.clear();
}

module.exports = { doSalao, doCard, normalizar, limparCache, FORMATOS, PALETAS, ANIMACOES, EFEITOS, CARDS, ELEMENTO };
