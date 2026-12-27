const salaoApi = require('../../services/salaoApi.service');
const { saloesDoGoogle } = require('./clientGoogle');
const { carregarAssinaturas } = require('./clientAssinaturas');
const roletaUtil = require('../../utils/roleta');
const curtidasUtil = require('../../utils/curtidas');
const temaUtil = require('../../utils/tema');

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
        tipo: ['salao', 'barbearia', 'cabeleireiro', 'unhas'].includes(req.query.tipo) ? req.query.tipo : '',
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

// Promoção do serviço: devolve só os campos de exibição.
function promoView(servico) {
    const pct = Number(servico && servico.promocao_percentual);
    const orig = Number(servico && servico.preco_original);

    if (!servico || !servico.em_promocao || !(pct > 0) || !(orig > 0)) {
        return { em_promocao: false };
    }

    return {
        em_promocao: true,
        promo_pct_fmt: String(Number(pct.toFixed(2))).replace('.', ','),
        preco_original_fmt: orig.toFixed(2).replace('.', ',')
    };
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
        origem: 'parceiro',
        // aparência do salão: o card da busca já nasce com a cor dele
        tema: temaUtil.doCard(salao),
        google_place_id: salao.google_place_id || '',
        id: salao.id,
        nome: salao.nome,
        slug: salao.slug,
        local,
        endereco: salao.endereco || '',
        telefone_busca: String(salao.telefone || '').replace(/\D/g, ''),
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

// Parceiros (banco) + salões do Google Maps na mesma lista.
// Os do Google entram só na primeira página, depois dos parceiros.
// Todos os parceiros da cidade (para tirar do Google quem já é cadastrado,
// mesmo que a busca digitada não tenha trazido esse parceiro).
const cacheParceiros = new Map(); // "cidade|UF" -> { ate, lista }

async function parceirosDaCidade(filtros, daBusca) {
    if (!filtros.cidade) return daBusca;

    const chave = `${filtros.cidade.toLowerCase()}|${filtros.estado}`;
    const guardado = cacheParceiros.get(chave);

    if (guardado && guardado.ate > Date.now()) return guardado.lista;

    try {
        const lista = [];

        for (let pagina = 0; pagina < 10; pagina++) {
            const r = await salaoApi.buscarSaloes({
                busca: '',
                cidade: filtros.cidade,
                estado: filtros.estado,
                auth_user_id: null,
                limite: LIMITE,
                offset: pagina * LIMITE
            });

            const d = prepararResultado(r);

            lista.push(...d.saloes);

            if (!d.tem_mais) break;
        }

        cacheParceiros.set(chave, { ate: Date.now() + 60 * 1000, lista });

        return lista;

    } catch (error) {
        return daBusca; // sem a lista completa, compara só com o que apareceu
    }
}

async function resultadoCompleto(filtros) {
    const resultado = await salaoApi.buscarSaloes(filtros);
    const dados = prepararResultado(resultado);

    if (filtros.offset > 0) return dados;

    const todos = await parceirosDaCidade(filtros, dados.saloes);
    const google = await saloesDoGoogle(filtros, todos);

    dados.saloes = dados.saloes.concat(google.saloes);
    dados.aviso = google.aviso;

    return dados;
}

const { prepararInfoSalao } = require('../../utils/redesSalao');

function prepararDetalhes(data) {
    const hoje = diaDeHoje();

    return {
        salao: prepararSalao(data.salao || {}),

        info: prepararInfoSalao(data.textos),

        servicos: (data.servicos || []).map(s => ({
            id: s.id,
            nome: s.nome,
            descricao: s.descricao || '',
            img: s.img || '',
            preco_fmt: formatarPreco(s.preco),
            ...promoView(s),
            duracao_fmt: formatarDuracao(s.duracao_minutos)
        })),

        profissionais: (data.profissionais || []).map(p => ({
            id: p.id,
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

    // Antes de mostrar a busca: cliente logado com salão favorito vai direto
    // para o salão dele (mesmo que haja outro salão aberto na sessão).
    // Não faz isso quando ele acabou de clicar em "trocar salão" (veio buscar
    // outro) nem quando a página tem busca/erro na URL.
    const veioBuscar = Object.keys(req.query || {}).some((k) => k !== 'favorito');
    const acabouDeTrocar =
        Date.now() - Number(req.session?.buscandoOutroSalao || 0) < 10 * 60 * 1000;

    if (logado && !acabouDeTrocar && !veioBuscar) {
        try {
            const resp = await salaoApi.obterSalaoFavorito(req.session.cliente.auth_user_id);
            const favorito = resp?.data?.salao || null;

            console.log('Favorito: cliente', req.session.cliente.auth_user_id, '->', favorito?.slug || 'sem favorito');

            if (favorito?.id) {
                req.session.cliente.salao_favorito_id = favorito.id;
                delete req.session.buscandoOutroSalao;
                req.session.salao = {
                    id: favorito.id,
                    nome: favorito.nome,
                    slug: favorito.slug,
                    logo_url: favorito.logo_url || null,
                    img_salao: favorito.img_salao || null
                };

                return req.session.save(() => res.redirect('/client/home'));
            }
        } catch (erro) {
            // Sem favorito (ou Go fora do ar): mostra a busca normalmente.
            console.error('Favorito: não foi possível consultar o salão favorito:', erro.status || '', erro.message);
        }
    }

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
            ufs: ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'],
            cidadesJson: JSON.stringify(cidadesResp?.data?.cidades || []).replace(/</g, '\\u003c'),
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
        return res.json(await resultadoCompleto(lerFiltros(req)));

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
        const detalhes = prepararDetalhes(resultado.data || {});

        // Planos de assinatura do salão (falha aqui não derruba a página)
        const assinaturas = await carregarAssinaturas(
            req,
            detalhes.salao.id
        );

        const favoritoId = Number(req.session?.cliente?.salao_favorito_id) || 0;

        // Roleta de prêmios e desconto do primeiro agendamento (nunca derruba a página)
        const roleta = await roletaUtil.carregar(
            detalhes.salao.id,
            logado ? req.session.cliente.auth_user_id : null
        );

        const resumoCurtidas = await curtidasUtil.carregar(
            detalhes.salao.id,
            logado ? req.session.cliente.auth_user_id : null
        );

        detalhes.servicos = curtidasUtil.anexar(detalhes.servicos, resumoCurtidas?.servicos, 'id', resumoCurtidas, 'servico');
        detalhes.profissionais = curtidasUtil.anexar(detalhes.profissionais, resumoCurtidas?.profissionais, 'id', resumoCurtidas, 'profissional');

        // a página pública do salão usa a aparência dele (mesmo sem salão na sessão)
        res.locals.tema = await temaUtil.doSalao(detalhes.salao.id);

        return res.render('client/salao-detalhes', {
            styleClient: 'styleSaloes.css',
            client: true,
            semSalao: true,
            logado,
            roleta,
            curtSalao: curtidasUtil.doSalao(resumoCurtidas),
            // o cartão da roleta entra no salão pelo /s/:slug (assim a sessão fica neste salão)
            urlRoleta: `/s/${encodeURIComponent(detalhes.salao.slug || '')}`,
            ehFavorito: logado && favoritoId > 0 && favoritoId === Number(detalhes.salao.id),
            avisoFavorito: ['ok', 'removido', 'erro'].includes(req.query.favorito) ? req.query.favorito : null,
            ...detalhes,
            ...assinaturas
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
        delete req.session.buscandoOutroSalao;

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
// POST /salao/:slug/favorito   (acao = definir | remover)
// Sem login: guarda a volta e manda para o login.
// O salão vem do slug (servidor), nunca do formulário.
// ============================================================

async function favoritarSalao(req, res) {
    const slug = String(req.params.slug || '').toLowerCase();
    const authUserId = req.session?.cliente?.auth_user_id;
    const voltar = req.body?.voltar === 'home' ? '/client/home' : `/salao/${encodeURIComponent(slug)}`;

    if (!authUserId) {
        req.session.aposLogin = voltar;
        return req.session.save(() => res.redirect('/login'));
    }

    const comAviso = (codigo) =>
        res.redirect(voltar.includes('?') ? `${voltar}&favorito=${codigo}` : `${voltar}?favorito=${codigo}`);

    try {
        const resp = await salaoApi.salaoPorSlug(slug);
        const salaoId = resp?.data?.salao?.id;

        if (!salaoId) return res.redirect('/?erro=salao');

        if (req.body?.acao === 'remover') {
            await salaoApi.removerSalaoFavorito(authUserId);
            delete req.session.cliente.salao_favorito_id;

            return req.session.save(() => comAviso('removido'));
        }

        await salaoApi.definirSalaoFavorito(authUserId, salaoId);
        req.session.cliente.salao_favorito_id = salaoId;
        delete req.session.buscandoOutroSalao;

        return req.session.save(() => comAviso('ok'));

    } catch (error) {
        console.error('Erro ao salvar salão favorito:', error.data || error.message);
        return comAviso('erro');
    }
}

// ============================================================
// GET /trocar-salao
// ============================================================

function trocarSalao(req, res) {
    delete req.session.salao;

    // Quem clicou em "trocar salão" quer buscar outro: não volta sozinho
    // para o favorito até escolher um salão (ou entrar de novo na conta).
    // (vale só por 10 minutos: depois disso o favorito volta a abrir sozinho)
    req.session.buscandoOutroSalao = Date.now();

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
    favoritarSalao,
    trocarSalao
};