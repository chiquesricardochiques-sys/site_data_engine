// Conta as visitas do site para o painel do dono da plataforma (pacote Engineer do Go).
//
// - Conta só páginas (GET com HTML, resposta 200). Arquivos, /ajax e robôs ficam de fora.
// - O visitante é um código aleatório em cookie (cr.v, 1 ano). O Go guarda só um hash dele.
// - Nunca atrasa nem derruba a página: o aviso ao Go é enviado depois da resposta,
//   com limite de tempo, e qualquer erro é ignorado.
// - VISITAS_DESLIGADAS=1 desliga.

const crypto = require('crypto');

const EM_PRODUCAO = process.env.NODE_ENV === 'production';
const API_URL = String(
    process.env.API_URL || (EM_PRODUCAO ? '' : 'http://localhost:8080')
).replace(/\/+$/, '');
const GO_APP_KEY = String(process.env.GO_APP_KEY || '').trim();
const DESLIGADO = process.env.VISITAS_DESLIGADAS === '1' || !API_URL;

const COOKIE = 'cr.v';
const UM_ANO = 365 * 24 * 60 * 60 * 1000;
const ROBO = /bot|crawler|spider|slurp|facebookexternalhit|preview|monitor|curl|wget/i;

function lerCookie(req, nome) {
    const m = String(req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + nome + '=([^;]+)'));
    return m ? decodeURIComponent(m[1]) : '';
}

function contadorVisitas(req, res, next) {
    if (DESLIGADO || req.method !== 'GET') return next();

    const caminho = req.path || '';
    if (caminho.startsWith('/ajax') || /\.[a-z0-9]{2,5}$/i.test(caminho)) return next();
    if (ROBO.test(String(req.headers['user-agent'] || ''))) return next();

    let visitante = lerCookie(req, COOKIE);
    if (!/^[a-f0-9-]{16,64}$/i.test(visitante)) {
        visitante = crypto.randomUUID();
        res.cookie(COOKIE, visitante, {
            maxAge: UM_ANO,
            httpOnly: true,
            sameSite: 'lax',
            secure: EM_PRODUCAO ? 'auto' : false
        });
    }

    res.on('finish', () => {
        const tipo = String(res.getHeader('content-type') || '');
        if (res.statusCode !== 200 || !tipo.includes('text/html')) return;

        const salaoId = Number(req.session?.salao?.id) || 0;

        fetch(`${API_URL}/api/site/visita`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(GO_APP_KEY ? { 'X-App-Key': GO_APP_KEY } : {})
            },
            body: JSON.stringify({ salao_id: salaoId, visitante }),
            signal: AbortSignal.timeout(3000)
        }).catch(() => {});
    });

    next();
}

module.exports = contadorVisitas;
