const salaoApi = require('../../services/salaoApi.service');

const LIMITE = 20;

const DIAS = {
    seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta',
    sex: 'Sexta', sab: 'Sábado', dom: 'Domingo'
};

// Intl devolve o dia em inglês; converte para a chave usada no banco
const DIA_INTL = {
    Mon: 'seg', Tue: 'ter', Wed: 'qua', Thu: 'qui',
    Fri: 'sex', Sat: 'sab', Sun: 'dom'
};

function numeroOuNull(valor) {
    if (valor === undefined || valor === '') return null;

    const n = Number(valor);

    return Number.isFinite(n) ? n : null;
}

function lerFiltros(req) {
    const lat = numeroOuNull(req.query.lat);
    const lng = numeroOuNull(req.query.lng);

    const temLocalizacao =
        lat !== null && lng !== null &&
        Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

    return {
        busca: String(req.query.q || '').trim().slice(0, 100),
        cidade: String(req.query.cidade || '').trim().slice(0, 100),
        estado: String(req.query.estado || '').trim().slice(0, 2).toUpperCase(),
        latitude: temLocalizacao ? lat : null,
        longitude: temLocalizacao ? lng : null,
        auth_user_id: req.session?.cliente?.auth_user_id || null,
        limite: LIMITE,
        offset: Math.max(0, parseInt(req.query.offset, 10) || 0)
    };
}

// ============================================================
// FORMATAÇÃO
// ============================================================

function formatarDistancia(km) {
    if (km === null || km === undefined) return null;

    if (km < 1) {
        return `${Math.max(1, Math.round(km * 1000))} m`;
    }

    return `${km.toFixed(1).replace('.', ',')} km`;
}

function formatarPreco(valor) {
    if (valor === null || valor === undefined) return null;

    return Number(valor).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    });
}

function formatarNota(media, total) {
    if (!total || media === null || media === undefined) return null;

    return Number(media).toFixed(1).replace('.', ',');
}

function formatarDuracao(min) {
    const m = Number(min) || 0;

    if (m < 60) return `${m} min`;

    const h = Math.floor(m / 60);
    const resto = m % 60;

    return resto ? `${h}h ${resto}min` : `${h}h`;
}

function diaDeHoje() {
    const abrev = new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        timeZone: 'America/Sao_Paulo'
    });

    return DIA_INTL[abrev] || null;
}

// ============================================================
// PREPARAR DADOS DO SALÃO
// ============================================================

function prepararSalao(salao) {
    const local = [
        salao.cidade,
        salao.estado
    ].filter(Boolean).join(' - ');

    const total = salao.total_avaliacoes || 0;
    const whatsapp = String(salao.whatsapp || '').replace(/\D/g, '');

    return {
        id: salao.id,
        nome: salao.nome,
        slug: salao.slug,
        local,
        endereco: salao.endereco || '',
        whatsapp_link: whatsapp ? `https://wa.me/${whatsapp}` : '',

        // Imagens do salão
        logo_url: salao.logo_url || '',
        img_salao: salao.img_salao || '',

        inicial: String(salao.nome || '?').trim().charAt(0).toUpperCase(),
        distancia_fmt: formatarDistancia(salao.distancia_km),
        tem_agendamento: Boolean(salao.tem_agendamento),

        // Vitrine
        // aberto: true | false | null (null = salão sem horário cadastrado)
        aberto: salao.aberto === undefined ? null : salao.aberto,
        nota_fmt: formatarNota(salao.nota_media, total),
        total_avaliacoes: total,
        preco_fmt: formatarPreco(salao.preco_inicial),
        total_profissionais: salao.total_profissionais || 0,
        especialidades: salao.especialidades || []
    };
}

function prepararResultado(result) {
    const data = result?.data || {};

    return {
        saloes: (data.saloes || []).map(prepararSalao),
        tem_mais: Boolean(data.tem_mais)
    };
}

function prepararDetalhes(data) {
    const hoje = diaDeHoje();

    return {
        salao: prepararSalao(data.salao || {}),

        servicos: (data.servicos || []).map(s => ({
            nome: s.nome,
            descricao: s.descricao || '',
            img: s.img || '',
            preco_fmt: formatarPreco(s.preco),
            duracao_fmt: formatarDuracao(s.duracao_minutos)
        })),

        profissionais: (data.profissionais || []).map(p => ({
            nome: p.nome,
            especialidade: p.especialidade || '',
            foto_url: p.foto_url || '',
            inicial: String(p.nome || '?').trim().charAt(0).toUpperCase()
        })),

        horarios: (data.horarios || []).map(h => ({
            dia_label: DIAS[h.dia] || h.dia,
            texto: h.abre && h.abertura && h.fechamento
                ? `${h.abertura} às ${h.fechamento}`
                : 'Fechado',
            hoje: h.dia === hoje
        })),

        avaliacoes: (data.avaliacoes || []).map(a => ({
            estrelas: '★'.repeat(a.nota) + '☆'.repeat(5 - a.nota),
            comentario: a.comentario || '',
            data: a.data
        }))
    };
}

// ============================================================
// GET / - TELA INICIAL: BUSCAR E ESCOLHER SALÃO
// ============================================================

async function mostrarSaloes(req, res) {
    const logado = Boolean(req.session?.cliente?.auth_user_id);

    try {
        const filtros = lerFiltros(req);

        const [resultado, cidadesResp] = await Promise.all([
            salaoApi.buscarSaloes(filtros),
            salaoApi.cidadesSaloes().catch(() => null)
        ]);

        const inicial = prepararResultado(resultado);

        return res.render('client/saloes', {
            styleClient: 'styleSaloes.css',
            client: true,
            semSalao: true,
            logado,
            cliente: logado ? req.session.cliente : null,
            busca: filtros.busca,
            cidades: cidadesResp?.data?.cidades || [],
            erro: req.query.erro === 'salao'
                ? 'Salão não encontrado. Escolha um da lista.'
                : null,

            // Dados iniciais para o JavaScript da tela
            dadosIniciais: JSON.stringify(inicial).replace(/</g, '\\u003c')
        });

    } catch (error) {
        console.error('Erro ao carregar salões:', error.data || error.message);

        return res.status(500).send('Erro ao carregar salões');
    }
}

// ============================================================
// GET /saloes/ajax - BUSCA AO VIVO / PERTO DE MIM / VER MAIS
// ============================================================

async function saloesAjax(req, res) {
    try {
        const resultado = await salaoApi.buscarSaloes(lerFiltros(req));

        return res.json(prepararResultado(resultado));

    } catch (error) {
        console.error('Erro na busca de salões:', error.data || error.message);

        return res.status(error.status === 400 ? 400 : 500).json({
            erro: 'Erro ao buscar salões.'
        });
    }
}

// ============================================================
// GET /salao/:slug - DETALHES DO SALÃO (público, sem escolher o salão)
// ============================================================

async function detalhesSalao(req, res) {
    const logado = Boolean(req.session?.cliente?.auth_user_id);

    try {
        const resultado = await salaoApi.detalhesSalao(req.params.slug);

        return res.render('client/salao-detalhes', {
            styleClient: 'styleSaloes.css',
            client: true,
            semSalao: true,
            logado,
            ...prepararDetalhes(resultado.data || {})
        });

    } catch (error) {
        if ([400, 404].includes(error.status)) {
            return res.redirect('/?erro=salao');
        }

        console.error('Erro ao carregar detalhes do salão:', error.data || error.message);

        return res.status(500).send('Erro ao carregar o salão');
    }
}

// ============================================================
// GET /s/:slug - ESCOLHE O SALÃO
// ============================================================

async function entrarNoSalao(req, res) {
    try {
        const result = await salaoApi.salaoPorSlug(req.params.slug);
        const salao = result?.data?.salao;

        if (!salao?.id) {
            return res.redirect('/?erro=salao');
        }

        req.session.salao = {
            id: salao.id,
            nome: salao.nome,
            slug: salao.slug,
            logo_url: salao.logo_url || null,
            img_salao: salao.img_salao || null
        };

        return req.session.save(() => res.redirect('/client/home'));

    } catch (error) {
        if ([400, 404].includes(error.status)) {
            return res.redirect('/?erro=salao');
        }

        console.error('Erro ao selecionar salão:', error.data || error.message);

        return res.status(500).send('Erro ao selecionar salão');
    }
}

// ============================================================
// GET /trocar-salao
// ============================================================

function trocarSalao(req, res) {
    delete req.session.salao;

    return req.session.save(() => res.redirect('/'));
}

// ============================================================
// EXPORTAÇÕES
// ============================================================

module.exports = {
    mostrarSaloes,
    saloesAjax,
    detalhesSalao,
    entrarNoSalao,
    trocarSalao
};