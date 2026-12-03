
const salaoApi = require('../../services/salaoApi.service');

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

            duracao_fmt: servico.duracao_minutos
                ? `${servico.duracao_minutos} min`
                : null,

            url_agendar: URL_AGENDAR
        }));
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

    const inicioValido = !Number.isNaN(inicio.getTime());
    const fimValido = !Number.isNaN(fim.getTime());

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
        fim_ms: fimValido ? fim.getTime() : null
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

        return res.render('client/home', {
            styleClient: 'homeStyle.css',
            client: true,

            logado,
            cliente: logado ? cliente : null,

            textos: data.textos || {},
            salao,

            imagensSalao,
            profissionais,
            servicos,

            proximoAgendamento,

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

module.exports = {
    home
};
