
const salaoApi = require('../../services/salaoApi.service');
const { prepararInfoSalao } = require('../../utils/redesSalao');
const roletaUtil = require('../../utils/roleta');
const curtidasUtil = require('../../utils/curtidas');

const URL_AGENDAR = '/client/schedule';

const ROTULOS_STATUS = {
    pendente: 'Pendente',
    confirmado: 'Confirmado'
};

// DEBUG: liga/desliga os logs
const DEBUG = true;

function debug(titulo, valor) {
    if (!DEBUG) return;
    console.log(`[HOME DEBUG] ${titulo}:`, valor);
}

// ============================================================
// Helpers
// ============================================================

function formatarData(iso) {
    const [ano, mes, dia] = String(iso).split('-');
    return `${dia}/${mes}/${ano}`;
}

function montarUrlMapa(salao) {
    if (!salao?.endereco) return null;

    const endereco = [
        salao.endereco,
        salao.cidade,
        salao.estado
    ].filter(Boolean).join(', ');

    return 'https://www.google.com/maps/search/?api=1&query=' +
        encodeURIComponent(endereco);
}

function montarUrlWhatsapp(salao) {
    if (!salao?.whatsapp) return null;

    let numero = String(salao.whatsapp).replace(/\D/g, '');

    if (!numero) return null;

    if (!numero.startsWith('55')) {
        numero = `55${numero}`;
    }

    const mensagem = encodeURIComponent(
        `Olá, ${salao.nome || 'gostaria de tirar uma dúvida'}!`
    );

    return `https://wa.me/${numero}?text=${mensagem}`;
}

// ============================================================
// Preparar profissionais
// ============================================================

function prepararProfissionais(lista) {
    return (lista || []).map(profissional => ({
        ...profissional,
        inicial: String(profissional.nome || '?')
            .trim()
            .charAt(0)
            .toUpperCase(),

        url_agendar: `${URL_AGENDAR}?profissional_id=${profissional.id}`
    }));
}

// ============================================================
// Preparar serviços
//
// Mantém os campos que vieram da API Go:
// id, servico_id, nome, descricao, img,
// preco e duracao_minutos.
// ============================================================

function promoView(servico) {
    const pct = Number(servico && servico.promocao_percentual);
    const orig = Number(servico && servico.preco_original);

    if (!servico || !servico.em_promocao || !(pct > 0) || !(orig > 0)) {
        return { em_promocao: false };
    }

    return {
        em_promocao: true,
        promo_pct_fmt: String(Number(pct.toFixed(2))).replace('.', ','),
        preco_original_fmt: orig.toLocaleString('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        })
    };
}

function prepararServicos(lista) {
    if (!Array.isArray(lista)) return [];

    return lista
        .filter(servico => servico && servico.servico_id)
        .map(servico => ({
            ...servico,

            imagem: servico.img || null,

            preco_fmt: Number(servico.preco || 0).toLocaleString(
                'pt-BR',
                {
                    style: 'currency',
                    currency: 'BRL'
                }
            ),

            ...promoView(servico),

            duracao_fmt: servico.duracao_minutos
                ? `${servico.duracao_minutos} min`
                : null,

            url_agendar: URL_AGENDAR
        }));
}

// ============================================================
// Apresentação do salão (botão "Apresentação" da home)
// Só dados que a home já mostra publicamente. Nada de pesos da roleta nem
// números de curtidas escondidos pelo salão.
// ============================================================

function urlOuNull(v) {
    const t = String(v || '').trim();
    return /^(https?:\/\/|\/)/i.test(t) ? t : null;
}

// Botão "Redes" em leque: redes do salão + WhatsApp e mapa (sem repetir)
function montarRedesLeque(info, urlMapa, urlWhatsapp) {
    const lista = ((info && info.redes) || []).slice(0, 8).map(r => ({
        chave: String(r.chave || '').replace(/[^a-z_]/g, '').slice(0, 20),
        icone: /^[a-z0-9 -]{1,40}$/i.test(String(r.icone || '')) ? String(r.icone) : '',
        rotulo: String(r.rotulo || '').slice(0, 30),
        url: r.url
    }));
    const tem = k => lista.some(r => r.chave === k);
    if (!tem('whatsapp') && urlWhatsapp) lista.unshift({ chave: 'whatsapp', icone: 'fa-brands fa-whatsapp', rotulo: 'WhatsApp', url: urlWhatsapp });
    if (!tem('google_maps') && urlMapa) lista.push({ chave: 'google_maps', icone: 'fa-solid fa-location-dot', rotulo: 'Como chegar', url: urlMapa });
    return lista.slice(0, 8);
}

function montarApresentacao({ salao, info, imagensSalao, profissionais, servicos, roleta, provadorDisponivel, curtSalao, urlMapa, urlWhatsapp, logado, cliente, proximoAgendamento, provadorEstado }) {
    if (!salao) return null;

    const texto = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const nota = curtSalao && curtSalao.visivel && curtSalao.ve_numeros && curtSalao.estrelas && curtSalao.estrelas.total > 0
        ? { media: curtSalao.estrelas.media_fmt, total: curtSalao.estrelas.total }
        : null;

    // fatias só com o nome (sem pesos). 'nenhum' vira "Tente de novo" para a roda ficar igual à de verdade.
    const fatias = roleta && roleta.ativa
        ? (roleta.fatias || []).filter(Boolean).slice(0, 8).map(f => ({
            nome: f.tipo === 'nenhum' ? 'Tente de novo' : texto(f.nome, 28),
            premio: f.tipo !== 'nenhum'
        })).filter(f => f.nome)
        : [];

    return {
        salao: {
            nome: texto(salao.nome, 80),
            logo: urlOuNull(imagensSalao.logo_url),
            capa: urlOuNull(imagensSalao.img_salao),
            endereco: texto(salao.endereco, 120),
            cidade: texto([salao.cidade, salao.estado].filter(Boolean).join(' - '), 60),
            descricao: texto(info.descricao || info.sobre, 260),
            horario: texto(info.horario, 120),
            nota
        },
        fotos: (imagensSalao.imagens || []).slice(0, 6).map(i => ({ url: urlOuNull(i.url), descricao: texto(i.descricao, 80) })).filter(i => i.url),
        profissionais: (profissionais || []).slice(0, 6).map(p => ({
            id: Number(p.id) || 0,
            nome: texto(p.nome, 60), especialidade: texto(p.especialidade, 60), foto: urlOuNull(p.foto_url)
        })),
        servicos: (servicos || []).slice(0, 12).map(sv => ({
            id: Number(sv.servico_id) || 0,
            nome: texto(sv.nome, 60), descricao: texto(sv.descricao, 140), foto: urlOuNull(sv.imagem),
            preco: sv.preco_fmt, duracao: sv.duracao_fmt || '',
            promo: sv.em_promocao ? { de: sv.preco_original_fmt, pct: sv.promo_pct_fmt } : null
        })),
        provador: Boolean(provadorDisponivel),
        provadorEstado: provadorEstado || null,

        // dados do cliente para o modo conversa da home
        cliente: { logado: Boolean(logado), nome: texto(String((cliente && cliente.nome) || '').trim().split(/\s+/)[0], 40) },
        proximo: proximoAgendamento ? {
            profissional: texto(proximoAgendamento.profissional, 60),
            data: texto(proximoAgendamento.data_fmt, 12),
            hora: texto(proximoAgendamento.hora, 8),
            horaFim: texto(proximoAgendamento.hora_fim, 8),
            status: texto(proximoAgendamento.status_label, 20)
        } : null,
        roletaCliente: roleta && roleta.ativa ? {
            favorito: roleta.favorito === true, logado: roleta.logado === true,
            meta: Number(roleta.meta) || 0, progresso: Number(roleta.progresso) || 0,
            pct: Number(roleta.progresso_pct) || 0, giros: Number(roleta.giros) || 0,
            faltam: Number(roleta.faltam) || 0, podeGirar: roleta.pode_girar === true
        } : null,
        roleta: roleta && roleta.ativa ? {
            meta: roleta.meta, fatias
        } : null,
        descontoPrimeiro: roleta && roleta.primeiro ? texto(roleta.primeiro.texto, 80) : '',
        redes: ((info.redes) || []).slice(0, 8).map(r => ({
            chave: texto(r.chave, 20).replace(/[^a-z_]/g, ''),
            icone: /^[a-z0-9 -]{1,40}$/i.test(String(r.icone || '')) ? String(r.icone) : '',
            rotulo: texto(r.rotulo, 30), url: r.url
        })),
        urls: {
            agendar: URL_AGENDAR, mapa: urlMapa || null, whatsapp: urlWhatsapp || null,
            roleta: '/client/roleta', provador: '/client/provador', meus: '/client/my-schedules', login: '/login'
        }
    };
}

// ============================================================
// Preparar imagens do salão
//
// banner = saloes.img_salao; se vazio, usa a imagem
// principal da galeria.
//
// A galeria não repete a imagem do banner.
// ============================================================

function prepararImagensSalao(data) {
    const salao = data?.salao || {};

    const todas = Array.isArray(data?.imagens)
        ? data.imagens.filter(imagem => imagem && imagem.url)
        : [];

    const principal = todas.find(imagem => imagem.principal);

    const imgSalao = salao.img_salao || principal?.url || null;

    return {
        logo_url: salao.logo_url || null,
        img_salao: imgSalao,
        imagens: todas.filter(imagem => imagem.url !== imgSalao)
    };
}

// ============================================================
// Próximo agendamento
// ============================================================

function prepararProximoAgendamento(item) {
    if (!item) return null;

    const inicio = new Date(item.inicio);
    const fim = new Date(item.fim);
    const criado = new Date(item.criado_em);

    const inicioValido = !Number.isNaN(inicio.getTime());
    const fimValido = !Number.isNaN(fim.getTime());

    // Go devolve 0001-01-01 quando o agendamento não tem data de criação.
    const criadoValido = !Number.isNaN(criado.getTime()) &&
        criado.getFullYear() > 2000 &&
        (!inicioValido || criado.getTime() < inicio.getTime());

    const dataHoraCurta = data => data.toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    }).replace(',', ' às');

    const dataBase = inicioValido
        ? inicio.toLocaleDateString('en-CA', {
            timeZone: 'America/Sao_Paulo'
        })
        : null;

    return {
        ...item,

        data_fmt: dataBase
            ? formatarData(dataBase)
            : null,

        hora: inicioValido
            ? inicio.toLocaleTimeString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                hour: '2-digit',
                minute: '2-digit'
            })
            : null,

        hora_fim: fimValido
            ? fim.toLocaleTimeString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                hour: '2-digit',
                minute: '2-digit'
            })
            : null,

        status_label: ROTULOS_STATUS[item.status] || item.status,

        inicio_ms: inicioValido ? inicio.getTime() : null,
        fim_ms: fimValido ? fim.getTime() : null,

        // Início da barra de tempo = momento em que o cliente agendou
        criado_ms: criadoValido ? criado.getTime() : null,
        criado_fmt: criadoValido ? dataHoraCurta(criado) : null,
        inicio_fmt: inicioValido ? dataHoraCurta(inicio) : null
    };
}

// ============================================================
// Carregar Home do cliente
// ============================================================

async function carregarHomeCliente(authUserId) {
    try {
        const result = await salaoApi.clientHome(authUserId);

        return {
            result,
            origem: 'GO /client-home'
        };

    } catch (error) {
        console.error(
            'Erro ao carregar /client-home, usando home pública:',
            error.data || error.message
        );

        const result = await salaoApi.home();

        return {
            result,
            origem: 'GO /home (FALLBACK, o /client-home falhou)'
        };
    }
}

// ============================================================
// GET /client/home
// ============================================================

async function home(req, res) {
    try {
        debug('controller', 'CLIENT HOME rodou');

        const cliente = req.session?.cliente || null;
        const logado = Boolean(cliente?.auth_user_id);

        debug('logado', logado);
        debug('session.cliente', cliente);

        let result;
        let origem;

        if (logado) {
            ({ result, origem } = await carregarHomeCliente(
                cliente.auth_user_id
            ));
        } else {
            result = await salaoApi.home();
            origem = 'GO /home (visitante sem login)';
        }

        const data = result.data || {};
        const salao = data.salao || null;

        // ====================================================
        // DEBUG: dados recebidos da API Go
        // ====================================================

        debug('origem dos dados', origem);
        debug('chaves em data', Object.keys(data));

        debug('salao (imagens)', {
            nome: salao?.nome,
            logo_url: salao?.logo_url,
            img_salao: salao?.img_salao
        });

        debug('data.imagens', data.imagens);
        debug('qtd profissionais', (data.profissionais || []).length);
        debug('qtd serviços', (data.servicos || []).length);

        debug('data.servicos', data.servicos);
        debug('proximo_agendamento (cru)', data.proximo_agendamento);

        // ====================================================
        // Preparar dados para a view
        // ====================================================

        const urlMapa = montarUrlMapa(salao);
        const urlWhatsapp = montarUrlWhatsapp(salao);

        const imagensSalao = prepararImagensSalao(data);

        const profissionais = prepararProfissionais(
            data.profissionais
        );

        const servicos = prepararServicos(
            data.servicos
        );

        const proximoAgendamento = prepararProximoAgendamento(
            data.proximo_agendamento
        );

        // ====================================================
        // DEBUG: dados enviados para a view
        // ====================================================

        debug('imagensSalao -> view', imagensSalao);
        debug('profissionais -> view', profissionais);
        debug('servicos -> view', servicos);
        debug('proximoAgendamento -> view', proximoAgendamento);

        // Botão do provador de corte: só se o salão assinou e ainda tem imagens
        let provadorDisponivel = false;
        if (salao?.id) {
            try {
                provadorDisponivel = await salaoApi.provadorDisponivel(salao.id);
            } catch (erroProvador) {
                console.error('Provador: não foi possível consultar:', erroProvador.status || '', erroProvador.message);
            }
        }

        // Roleta de prêmios e desconto do primeiro agendamento (nunca derruba a home)
        const roleta = await roletaUtil.carregar(
            salao?.id || req.session?.salao?.id,
            logado ? cliente.auth_user_id : null
        );

        if (roleta && logado) {
            // o aviso "você ganhou uma assinatura" aparece uma vez só
            roletaUtil.marcarAvisosVistos(cliente.auth_user_id, roleta.avisos);
        }

        // Joinhas (gostei / não gostei) do salão, dos serviços e dos profissionais
        const resumoCurtidas = await curtidasUtil.carregar(
            salao?.id || req.session?.salao?.id,
            logado ? cliente.auth_user_id : null
        );

        const infoSalao = prepararInfoSalao(data.textos);
        const apresentacao = montarApresentacao({
            salao, info: infoSalao, imagensSalao, profissionais, servicos, roleta,
            provadorDisponivel, curtSalao: curtidasUtil.doSalao(resumoCurtidas), urlMapa, urlWhatsapp,
            logado, cliente, proximoAgendamento,
            provadorEstado: estadoProvador(provadorDisponivel, logado, req.session?.cliente?.salao_favorito_id, salao?.id || req.session?.salao?.id)
        });

        const redesLeque = montarRedesLeque(infoSalao, urlMapa, urlWhatsapp);

        return res.render('client/home', {
            styleClient: 'homeStyle.css',
            client: true,

            redesLeque: redesLeque.length
                ? JSON.stringify(redesLeque).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
                : '',

            apresentacaoJson: apresentacao
                ? JSON.stringify(apresentacao).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
                : '',

            roleta,
            curtSalao: curtidasUtil.doSalao(resumoCurtidas),

            logado,
            cliente: logado ? cliente : null,

            textos: data.textos || {},
            info: prepararInfoSalao(data.textos),
            provadorDisponivel,
            provadorEstado: estadoProvador(provadorDisponivel, logado, req.session?.cliente?.salao_favorito_id, salao?.id || req.session?.salao?.id),
            salao,

            imagensSalao,
            profissionais: curtidasUtil.anexar(profissionais, resumoCurtidas?.profissionais, 'id', resumoCurtidas, 'profissional'),
            servicos: curtidasUtil.anexar(servicos, resumoCurtidas?.servicos, 'servico_id', resumoCurtidas, 'servico'),

            proximoAgendamento,

            // Relógio do servidor: a contagem não depende da hora do celular
            agoraMs: Date.now(),

            // Salão favorito
            slugSalao: req.session?.salao?.slug || salao?.slug || null,
            ehFavorito: logado &&
                Number(req.session?.cliente?.salao_favorito_id) > 0 &&
                Number(req.session.cliente.salao_favorito_id) === Number(salao?.id || req.session?.salao?.id),
            avisoFavorito: ['ok', 'removido', 'erro'].includes(req.query.favorito) ? req.query.favorito : null,

            // Botão central "Agendar horário"
            urlAgendar: URL_AGENDAR,

            // Cartão de localização e ações
            urlMapa,
            urlWhatsapp,
            temAcoes: Boolean(urlMapa || urlWhatsapp || logado)
        });

    } catch (error) {
        console.error(
            'Erro ao carregar Home:',
            error.data || error.message
        );

        return res.status(500).send(
            'Erro ao carregar página inicial'
        );
    }
}

// Estado do botão do provador (ele só funciona no salão FAVORITO do cliente):
//   liberado       -> é o favorito: botão aceso, abre o provador
//   outro-favorito -> o cliente tem outro salão favorito: botão apagado, explica
//   sem-favorito   -> não tem favorito: botão apagado, convida a favoritar este
//   deslogado      -> pede para entrar na conta
function estadoProvador(disponivel, logado, favoritoId, salaoId) {
    if (!disponivel) return null;
    if (!logado) return 'deslogado';
    const fav = Number(favoritoId) || 0;
    if (fav > 0 && fav === Number(salaoId)) return 'liberado';
    return fav > 0 ? 'outro-favorito' : 'sem-favorito';
}


module.exports = {
    home
};
