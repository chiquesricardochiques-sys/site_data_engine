const salaoApi = require('../../services/salaoApi.service');
const fabsSalao = require('../../utils/fabsSalao');

const URL_MEUS_AGENDAMENTOS = '/client/my-schedules';

const ROTULOS_STATUS = {
    pendente: 'Pendente',
    confirmado: 'Confirmado',
    cancelado: 'Cancelado',
    concluido: 'Concluído',
    nao_compareceu: 'Não compareceu'
};

const STATUS_VALIDOS = Object.keys(ROTULOS_STATUS);

// Botões de filtro da tela de histórico
const FILTROS_HISTORICO = [
    { valor: '', rotulo: 'Todos' },
    { valor: 'concluido', rotulo: 'Concluídos' },
    { valor: 'cancelado', rotulo: 'Cancelados' },
    { valor: 'nao_compareceu', rotulo: 'Não compareceu' }
];

// ============================================================
// Helpers
// ============================================================

function verificarLogin(req) {
    return Boolean(req.session?.cliente?.auth_user_id);
}

// Mensagem que sobrevive ao redirect e é lida uma vez só.
function guardarMensagem(req, tipo, texto) {
    if (req.session) {
        req.session.mensagemAgendamentos = { tipo, texto };
    }
}

function lerMensagem(req) {
    const mensagem = req.session?.mensagemAgendamentos || null;

    if (req.session) {
        delete req.session.mensagemAgendamentos;
    }

    return {
        success: mensagem?.tipo === 'success'
            ? mensagem.texto
            : null,

        error: mensagem?.tipo === 'error'
            ? mensagem.texto
            : null
    };
}

// "2026-10-19" -> "19/10/2026"
function formatarData(iso) {
    const [ano, mes, dia] = String(iso).split('-');

    return `${dia}/${mes}/${ano}`;
}

function formatarPreco(valor) {
    return Number(valor || 0)
        .toFixed(2)
        .replace('.', ',');
}


// Serviços do agendamento que estavam em promoção na hora de agendar.
function promocoesDoAgendamento(servicos) {
    return (Array.isArray(servicos) ? servicos : [])
        .filter(s => Number(s.promocao_percentual) > 0)
        .map(s => ({
            nome: s.nome,
            pct_fmt: String(Number(Number(s.promocao_percentual).toFixed(2))).replace('.', ',')
        }));
}

// Plano de assinatura usado neste agendamento (null = agendamento comum).
function prepararPlano(plano) {
    if (!plano || !plano.nome) return null;

    const por = Number(plano.usos_por_mes) || 0;
    const usados = Number(plano.usos_no_mes) || 0;

    let pagoAte = '';
    if (plano.pago_ate) {
        const [a, m, d] = String(plano.pago_ate).split('-');
        pagoAte = `${d}/${m}/${a}`;
    }

    return {
        nome: plano.nome,
        descricao: plano.descricao || '',
        preco_fmt: plano.preco
            ? Number(plano.preco).toFixed(2).replace('.', ',')
            : '',
        usos_label: por > 0
            ? `${usados} de ${por} ${por === 1 ? 'uso' : 'usos'} do mês`
            : '',
        servicos: Array.isArray(plano.servicos) ? plano.servicos : [],
        pago_ate_fmt: pagoAte
    };
}

// Horário do salão (Brasil, sem horário de verão): "2026-12-30" + "14:30" -> milissegundos.
// Fixar o fuso evita erro quando o celular está em outro fuso.
function paraMs(data, hora) {
    if (!data || !hora) return null;

    const ms = Date.parse(`${data}T${String(hora).slice(0, 5)}:00-03:00`);

    return Number.isNaN(ms) ? null : ms;
}

function prepararAgendamento(item) {
    const usaHorarios = item.usa_horarios === true;

    const inicioMs = usaHorarios ? paraMs(item.data, item.hora) : null;
    let fimMs = usaHorarios ? paraMs(item.data, item.hora_fim) : null;

    // atendimento que termina depois da meia-noite
    if (inicioMs !== null && fimMs !== null && fimMs <= inicioMs) {
        fimMs += 86400000;
    }

    // Quando o cliente agendou: início da barra de tempo
    const criadoMs = Number(item.criado_ms) > 0 ? Number(item.criado_ms) : null;

    return {
        ...item,

        data: formatarData(item.data),
        dataTime: item.data,

        preco_total_fmt: formatarPreco(item.preco_total),

        status_label:
            ROTULOS_STATUS[item.status] || item.status,

        usa_horarios: usaHorarios,

        // Só mostra horários quando o agendamento utiliza horários fixos.
        hora: usaHorarios ? item.hora : '',
        hora_fim: usaHorarios ? item.hora_fim : '',

        // Informação para a tela.
        horario_flexivel: !usaHorarios,
        mensagem_horario: !usaHorarios
            ? 'Compareça em qualquer horário.'
            : '',

        inicio_ms: inicioMs,
        fim_ms: fimMs,
        criado_ms: criadoMs !== null && (inicioMs === null || criadoMs < inicioMs)
            ? criadoMs
            : null,

        plano: prepararPlano(item.plano),

        promocoes: promocoesDoAgendamento(item.servicos),

        pendente: item.status === 'pendente',
        url_detalhes: `${'my-schedules'}/details/${item.id}`
    };
}


function renderDeslogado(res, dados) {
    return res.render('client/mySchedules', {
        styleClient: 'styleMySchedules.css',
        client: true,
        logado: false,
        agendamentos: [],
        textos: null,
        success: null,
        error: null,
        ...dados
    });
}

// ============================================================
// Listagem
// ============================================================

async function listar(req, res, { historico }) {
    const dadosTela = {
        titulo: historico ? 'Histórico' : 'Meus horários',
        ehHistorico: historico
    };

    if (!verificarLogin(req)) {
        return renderDeslogado(res, dadosTela);
    }

    try {
        // Status inválido na URL é ignorado.
        const statusQuery = String(req.query.status || '');

        const status = STATUS_VALIDOS.includes(statusQuery)
            ? statusQuery
            : null;

        const filtro = {
            auth_user_id: req.session.cliente.auth_user_id,
            status
        };

        const result = historico
            ? await salaoApi.historicoAgendamentos(filtro)
            : await salaoApi.meusAgendamentos(filtro);

        const {
            textos = {},
            agendamentos = []
        } = result.data || {};

        return res.render('client/mySchedules', {
            styleClient: 'styleMySchedules.css',
            client: true,
            logado: true,

            fabs: await fabsSalao.carregar(req).catch(() => null),

            agendamentos: agendamentos.map(
                prepararAgendamento
            ),

            // Relógio do servidor: a contagem não depende da hora do celular
            agoraMs: Date.now(),

            textos,

            filtros: historico
                ? FILTROS_HISTORICO.map(f => ({
                    ...f,
                    ativo: f.valor === (status || '')
                }))
                : null,

            ...lerMensagem(req),
            ...dadosTela
        });

    } catch (error) {
        console.error(
            'Erro ao carregar agendamentos:',
            error
        );

        return res.status(500).send(
            'Erro ao carregar agendamentos'
        );
    }
}

// ============================================================
// GET /my-schedules
// Meus agendamentos
// ============================================================

async function meusAgendamentos(req, res) {
    return listar(req, res, {
        historico: false
    });
}

// ============================================================
// GET /my-schedules/history
// Histórico
// ============================================================

async function historicoAgendamentos(req, res) {
    return listar(req, res, {
        historico: true
    });
}

// ============================================================
// POST /my-schedules/delete
// Cancelar agendamento
// ============================================================

async function deletarAgendamento(req, res) {
    if (!verificarLogin(req)) {
        return res.redirect('/login');
    }

    const { agendamento_id } = req.body;

    try {
        const result = await salaoApi.cancelarAgendamento({
            auth_user_id: req.session.cliente.auth_user_id,
            agendamento_id
        });

        guardarMensagem(
            req,
            'success',
            result.message ||
                'Agendamento cancelado com sucesso!'
        );

    } catch (error) {
        console.error(
            'Erro ao cancelar agendamento:',
            error
        );

        // Erros de negócio.
        if ([400, 404, 409].includes(error.status)) {
            guardarMensagem(
                req,
                'error',
                error.message
            );
        } else {
            guardarMensagem(
                req,
                'error',
                'Erro ao cancelar agendamento.'
            );
        }
    }

    return res.redirect(URL_MEUS_AGENDAMENTOS);
}

module.exports = {
    meusAgendamentos,
    historicoAgendamentos,
    deletarAgendamento
};