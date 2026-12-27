// Salões que vieram do Google Maps: ecossistema separado.
// Sem login, sem cadastro, sem gravar nada. A cliente escolhe os serviços,
// o dia e o horário e fala com o salão pelo WhatsApp (ou liga).

const buscaApi = require('../../services/buscaApi.service');

const LIMITE_GOOGLE = Number(process.env.GOOGLE_LIMITE) || 10;

// Categorias padrão do checklist (fixas)
const CATEGORIAS = [
    { nome: 'Cabelo', servicos: ['Corte', 'Escova', 'Coloração / Tintura', 'Mechas / Luzes', 'Hidratação', 'Alisamento / Progressiva', 'Penteado'] },
    { nome: 'Barba', servicos: ['Barba', 'Corte e barba', 'Pezinho / Acabamento'] },
    { nome: 'Unhas', servicos: ['Manicure', 'Pedicure', 'Esmaltação em gel', 'Alongamento'] },
    { nome: 'Estética', servicos: ['Sobrancelha', 'Depilação', 'Maquiagem', 'Limpeza de pele'] }
];

const soDigitos = t => String(t || '').replace(/\D/g, '');

// 55 + DDD (2) + 9 + 8 dígitos = celular brasileiro (os fixos não têm WhatsApp)
function telefoneWhatsApp(internacional, nacional) {
    let t = soDigitos(internacional || nacional);

    if (t.length === 10 || t.length === 11) t = '55' + t;

    return /^55\d{2}9\d{8}$/.test(t) ? t : '';
}

function telefoneLigar(internacional, nacional) {
    let t = soDigitos(internacional || nacional);

    if (t.length === 10 || t.length === 11) t = '55' + t;

    return t.length >= 12 ? '+' + t : '';
}

function formatarDistancia(m) {
    if (m === null || m === undefined) return null;
    return m < 1000
        ? `${Math.max(1, Math.round(m))} m`
        : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

function httpsSeguro(u) {
    return /^https?:\/\//i.test(u || '') ? u : '';
}

// Formato do card = o mesmo dos parceiros, com origem: 'google'
function paraCard(l) {
    const foto = (l.fotos || [])[0];
    const wpp = telefoneWhatsApp(l.telefone_internacional, l.telefone);

    return {
        origem: 'google',
        place_id: l.place_id,
        id: null,
        nome: l.nome,
        slug: '',
        local: [l.cidade, l.estado].filter(Boolean).join(' - '),
        endereco: l.endereco || '',
        whatsapp_link: '',
        tem_whatsapp: Boolean(wpp),
        tem_telefone: Boolean(telefoneLigar(l.telefone_internacional, l.telefone)),
        logo_url: '',
        img_salao: httpsSeguro(foto?.url),
        foto_credito: foto?.autores?.[0]?.nome || '',
        inicial: String(l.nome || '?').trim().charAt(0).toUpperCase(),
        distancia_fmt: formatarDistancia(l.distancia_m),
        tem_agendamento: false,
        aberto: l.aberto_agora === undefined ? null : l.aberto_agora,
        nota_fmt: l.avaliacao ? String(l.avaliacao).replace('.', ',') : null,
        total_avaliacoes: l.total_avaliacoes || 0,
        preco_fmt: null,
        total_profissionais: 0,
        especialidades: []
    };
}

// ---------- Já é parceiro? (não mostrar duas vezes) ----------

const normalizar = t => String(t || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const PALAVRAS_COMUNS = new Set(['salao', 'barbearia', 'beleza', 'de', 'do', 'da', 'dos', 'das', 'e', 'studio', 'espaco', 'cabeleireiro', 'cabeleireira', 'hair', 'nails']);

function palavras(nome) {
    return new Set(normalizar(nome).split(' ').filter(p => p.length > 1 && !PALAVRAS_COMUNS.has(p)));
}

function palavrasEmComum(a, b) {
    const pb = palavras(b);
    let n = 0;
    palavras(a).forEach(p => { if (pb.has(p)) n++; });
    return n;
}

function nomesParecidos(a, b) {
    if (normalizar(a) && normalizar(a) === normalizar(b)) return true;

    const pa = palavras(a), pb = palavras(b);
    if (!pa.size || !pb.size) return false;

    return palavrasEmComum(a, b) / Math.max(pa.size, pb.size) >= 0.6;
}

// Tipos de logradouro, escritos por extenso, para "Av." == "Avenida"
const ABREV = {
    av: 'avenida', avda: 'avenida', r: 'rua', rod: 'rodovia', al: 'alameda', alam: 'alameda',
    tv: 'travessa', trav: 'travessa', pc: 'praca', pca: 'praca', est: 'estrada', estr: 'estrada',
    lg: 'largo', vl: 'viela', dr: 'doutor', dra: 'doutora', prof: 'professor', profa: 'professora',
    sto: 'santo', sta: 'santa', cel: 'coronel', gal: 'general', eng: 'engenheiro', pres: 'presidente',
    ten: 'tenente', cap: 'capitao', mal: 'marechal', min: 'ministro', jd: 'jardim', vd: 'viaduto'
};
const TIPOS_RUA = new Set(['rua', 'avenida', 'rodovia', 'alameda', 'travessa', 'praca', 'estrada', 'largo', 'viela', 'viaduto']);

// "Av. Portugal, 1558 - Santa Cruz, Ribeirão Preto - SP" -> { rua: "portugal", numero: "1558" }
// "Avenida Portugal, 1558"                                -> { rua: "portugal", numero: "1558" }
function chaveEndereco(e) {
    const antes = String(e || '').split(/\s[-–]\s/)[0]; // corta o bairro/cidade do Google
    const t = normalizar(antes).split(' ').map(p => ABREV[p] || p);

    const i = t.findIndex(p => /^\d+$/.test(p));
    if (i < 1) return null;

    const rua = t.slice(0, i).filter(p => !TIPOS_RUA.has(p)).join(' ');

    return rua ? { rua, numero: t[i] } : null;
}

function mesmoEndereco(a, b) {
    const x = chaveEndereco(a), y = chaveEndereco(b);

    return Boolean(x && y && x.numero === y.numero && x.rua === y.rua);
}

function chaveTelefone(t) {
    const d = soDigitos(t);
    return d.length >= 10 ? d.slice(-10) : '';
}

// Já é parceiro? Sim quando:
//  - mesmo place_id, ou mesmo telefone/WhatsApp; ou
//  - na mesma cidade: mesmo nome, ou mesma rua e número com pelo menos uma palavra do nome em comum.
function jaEhParceiro(l, parceiros) {
    const tel = chaveTelefone(l.telefone_internacional || l.telefone);
    const cidadeG = normalizar(l.cidade);

    return parceiros.some(p => {
        if (p.google_place_id && p.google_place_id === l.place_id) return true;

        if (tel && (chaveTelefone(p.whatsapp_link) === tel || chaveTelefone(p.telefone_busca) === tel)) return true;

        const cidadeP = normalizar(p.local);
        if (cidadeG && cidadeP && !cidadeP.includes(cidadeG)) return false;

        if (normalizar(l.nome) === normalizar(p.nome)) return true;

        if (mesmoEndereco(l.endereco, p.endereco) && palavrasEmComum(l.nome, p.nome) >= 1) return true;

        return nomesParecidos(l.nome, p.nome) && !chaveEndereco(p.endereco);
    });
}

async function saloesDoGoogle(filtros, parceiros) {
    if (!buscaApi.ativa()) return { saloes: [], aviso: null };

    const temCidade = Boolean(filtros.cidade);
    const temGeo = filtros.latitude !== null && filtros.longitude !== null;

    // A API de Busca exige cidade ou localização; sem isso nem chamamos (economiza)
    if (!temCidade && !temGeo) {
        return { saloes: [], aviso: 'Escolha uma cidade (ou use "Perto de mim") para ver também os salões do Google Maps.' };
    }

    try {
        const r = await buscaApi.buscar({
            nome: filtros.busca,
            tipo: filtros.tipo,
            cidade: filtros.cidade,
            estado: /^[A-Za-z]{2}$/.test(filtros.estado || '') ? filtros.estado : '',
            latitude: filtros.latitude,
            longitude: filtros.longitude,
            limite: LIMITE_GOOGLE
        });

        const saloes = (r.resultados || [])
            .filter(l => !jaEhParceiro(l, parceiros))
            .map(paraCard);

        return { saloes, aviso: null };

    } catch (error) {
        console.error('Busca no Google Maps indisponível:', error.message);

        return { saloes: [], aviso: 'Os salões do Google Maps estão indisponíveis agora.' };
    }
}

// GET /google/:placeId
async function detalhesGoogle(req, res) {
    const placeId = String(req.params.placeId || '');

    if (!/^[A-Za-z0-9_-]{10,200}$/.test(placeId) || !buscaApi.ativa()) {
        return res.redirect('/?erro=salao');
    }

    try {
        const r = await buscaApi.lugar(placeId);
        const l = r.resultado || {};

        const wpp = telefoneWhatsApp(l.telefone_internacional, l.telefone);
        const ligar = telefoneLigar(l.telefone_internacional, l.telefone);

        const hoje = new Date();
        hoje.setMinutes(hoje.getMinutes() - hoje.getTimezoneOffset());

        return res.render('client/google-detalhes', {
            styleClient: 'styleSaloes.css',
            client: true,
            semSalao: true,
            logado: Boolean(req.session?.cliente?.auth_user_id),
            salao: {
                nome: l.nome,
                endereco: l.endereco || '',
                categoria: l.categoria || '',
                nota_fmt: l.avaliacao ? String(l.avaliacao).replace('.', ',') : null,
                total_avaliacoes: l.total_avaliacoes || 0,
                aberto: l.aberto_agora === undefined ? null : l.aberto_agora,
                horarios: l.horarios || [],
                site: httpsSeguro(l.site),
                maps: httpsSeguro(l.google_maps_url),
                fotos: (l.fotos || []).filter(f => httpsSeguro(f.url)).map(f => ({
                    url: f.url,
                    credito: f.autores?.[0]?.nome || '',
                    credito_url: httpsSeguro(f.autores?.[0]?.url)
                })),
                whatsapp: wpp,
                ligar,
                telefone: l.telefone || ''
            },
            categorias: CATEGORIAS,
            convite: {
                plataforma: (process.env.PLATAFORMA_NOME || 'Corte Rápido').trim(),
                site: (process.env.PLATAFORMA_SITE || process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, ''),
                contato: (process.env.PLATAFORMA_CONTATO || '').trim(),
                meuNome: String(req.session?.cliente?.nome || '').trim().split(/\s+/)[0] || ''
            },
            data_min: hoje.toISOString().slice(0, 10),
            site_url: (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '')
        });

    } catch (error) {
        if ([400, 404].includes(error.status)) {
            return res.redirect('/?erro=salao');
        }

        console.error('Erro nos detalhes do Google:', error.message);

        return res.status(502).send('Não foi possível carregar este salão agora.');
    }
}

module.exports = { saloesDoGoogle, detalhesGoogle };
