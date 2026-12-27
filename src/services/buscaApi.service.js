// Fala com a API de Busca (Google Maps). A chave fica aqui no servidor,
// nunca vai para o navegador. Nada do que vem do Google é gravado.

const BUSCA_URL = String(process.env.BUSCA_API_URL || '').replace(/\/+$/, '');
const BUSCA_KEY = process.env.BUSCA_API_KEY || '';
const TIMEOUT_MS = Number(process.env.BUSCA_TIMEOUT_MS) || 12000;

function ativa() {
    return Boolean(BUSCA_URL);
}

async function chamar(caminho, params = {}) {
    const url = new URL(BUSCA_URL + caminho);

    Object.entries(params).forEach(([k, v]) => {
        if (v !== null && v !== undefined && v !== '') url.searchParams.set(k, v);
    });

    const resp = await fetch(url, {
        headers: BUSCA_KEY ? { 'X-Api-Key': BUSCA_KEY } : {},
        signal: AbortSignal.timeout(TIMEOUT_MS)
    });

    const dados = await resp.json().catch(() => null);

    if (!resp.ok) {
        const erro = new Error(dados?.erro || `API de Busca: HTTP ${resp.status}`);
        erro.status = resp.status;
        throw erro;
    }

    return dados;
}

// Lista (cards). Exige cidade OU latitude/longitude.
async function buscar({ nome, tipo, cidade, estado, latitude, longitude, limite = 10 }) {
    return chamar('/v1/buscar', {
        nome,
        tipo,
        cidade,
        estado,
        lat: latitude,
        lng: longitude,
        limite,
        fotos: 1,
        foto_largura: 500
    });
}

// Um lugar pelo place_id (página de detalhes)
async function lugar(placeId) {
    return chamar('/v1/lugar/' + encodeURIComponent(placeId), {
        fotos: 4,
        foto_largura: 900
    });
}

module.exports = { ativa, buscar, lugar };
