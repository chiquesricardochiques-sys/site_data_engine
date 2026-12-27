// Lista de cidades por estado (IBGE), para o campo de localização.
// O navegador chama o nosso servidor; o servidor guarda o resultado por 24h.

const UFS = new Set([
    'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
    'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'
]);

const TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map(); // uf -> { ate, cidades }

async function cidadesIbge(req, res) {
    const uf = String(req.query.uf || '').toUpperCase();

    if (!UFS.has(uf)) return res.status(400).json({ cidades: [] });

    const guardado = cache.get(uf);

    if (guardado && guardado.ate > Date.now()) {
        return res.json({ cidades: guardado.cidades });
    }

    try {
        const resp = await fetch(
            `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`,
            { signal: AbortSignal.timeout(8000) }
        );

        if (!resp.ok) throw new Error('IBGE HTTP ' + resp.status);

        const lista = await resp.json();
        const cidades = (Array.isArray(lista) ? lista : [])
            .map(m => String(m.nome || '').trim())
            .filter(Boolean);

        cache.set(uf, { ate: Date.now() + TTL_MS, cidades });

        return res.json({ cidades });

    } catch (error) {
        console.error('Cidades do IBGE indisponíveis:', error.message);

        // não é erro grave: o campo continua aceitando o nome digitado
        return res.json({ cidades: guardado?.cidades || [] });
    }
}

module.exports = { cidadesIbge };
