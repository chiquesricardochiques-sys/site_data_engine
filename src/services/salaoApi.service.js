
 // ============================================================
 // salaoApi.service.js
 //
 // Único ponto de comunicação do site com a API Go do salão.
 //
 // MULTI-SALÃO:
 // O salão vem do contexto da requisição (AsyncLocalStorage).
 // O request() envia salao_id automaticamente.
 //
 // Variáveis de ambiente:
 // API_URL
 // API_TIMEOUT_MS
 // ============================================================

const { AsyncLocalStorage } = require('node:async_hooks');

// ------------------------------------------------------------
// CONFIGURAÇÃO
// ------------------------------------------------------------

const EM_PRODUCAO = process.env.NODE_ENV === 'production';

const API_URL = (
    process.env.API_URL ||
    (EM_PRODUCAO ? '' : 'http://localhost:8080')
).replace(/\/+$/, '');

if (!API_URL) {
    throw new Error(
        'API_URL não foi configurada nas variáveis de ambiente.'
    );
}

const TIMEOUT_MS = Number(process.env.API_TIMEOUT_MS) > 0
    ? Number(process.env.API_TIMEOUT_MS)
    : 10000;

const STATUS_VALIDOS = [
    'pendente',
    'confirmado',
    'cancelado',
    'concluido',
    'nao_compareceu'
];

// ------------------------------------------------------------
// SALÃO DA REQUISIÇÃO ATUAL
// ------------------------------------------------------------

const contextoSalao = new AsyncLocalStorage();

function executarComSalao(salaoId, fn) {
    return contextoSalao.run({ salaoId }, fn);
}

function salaoAtual() {
    return contextoSalao.getStore()?.salaoId ?? null;
}

// ------------------------------------------------------------
// BASE
// ------------------------------------------------------------

function erroValidacao(mensagem) {
    const error = new Error(mensagem);
    error.status = 400;
    return error;
}

function idPositivo(valor, mensagem) {
    const numero = Number(valor);

    if (!Number.isInteger(numero) || numero <= 0) {
        throw erroValidacao(mensagem);
    }

    return numero;
}

function statusOpcional(status) {
    if (!status) return null;

    if (!STATUS_VALIDOS.includes(status)) {
        throw erroValidacao('Status inválido.');
    }

    return status;
}

// POST na API Go.
// Injeta o salão selecionado automaticamente quando existir.
async function request(endpoint, body = {}) {
    const salaoId = salaoAtual();

    
    let response;

    try {
        response = await fetch(`${API_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({
                ...(salaoId ? { salao_id: salaoId } : {}),
                ...body
            }),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
    } catch (cause) {
        const error = new Error('Não foi possível falar com a API.');
        error.status = 503;
        error.cause = cause;
        throw error;
    }

    const responseText = await response.text();

    let data = null;

    if (responseText) {
        try {
            data = JSON.parse(responseText);
        } catch {
            data = { message: responseText };
        }
    }

    if (!response.ok || !data || data.success !== true) {
        const error = new Error(
            data?.message ||
            data?.error ||
            `Erro na API Go: HTTP ${response.status}`
        );

        error.status = response.ok ? 502 : response.status;
        error.data = data;

        throw error;
    }

    return data;
}

// ============================================================
// SALÕES
// ============================================================

async function buscarSaloes({
    busca = '',
    cidade = '',
    estado = '',
    latitude = null,
    longitude = null,
    auth_user_id = null,
    limite = 20,
    offset = 0
} = {}) {
    return request('/saloes/buscar', {
        busca,
        cidade,
        estado,
        latitude,
        longitude,
        auth_user_id,
        limite,
        offset
    });
}

async function cidadesSaloes() {
    return request('/saloes/cidades');
}

async function salaoPorSlug(slug) {
    const texto = String(slug || '').trim().toLowerCase();

    if (!texto) {
        throw erroValidacao('Salão inválido.');
    }

    return request('/saloes/por-slug', { slug: texto });
}

async function detalhesSalao(slug) {
    const texto = String(slug || '').trim().toLowerCase();

    if (!texto) {
        throw erroValidacao('Salão inválido.');
    }

    return request('/saloes/detalhes', { slug: texto });
}

async function avaliarAtendimento({
    auth_user_id,
    agendamento_id,
    nota,
    comentario = ''
}) {
    const n = Number(nota);

    if (!Number.isInteger(n) || n < 1 || n > 5) {
        throw erroValidacao('A nota deve ser de 1 a 5.');
    }

    return request('/saloes/avaliar', {
        auth_user_id: idPositivo(
            auth_user_id,
            'Usuário inválido. Faça login novamente.'
        ),
        agendamento_id: idPositivo(
            agendamento_id,
            'Agendamento inválido.'
        ),
        nota: n,
        comentario: String(comentario || '').trim().slice(0, 500)
    });
}

// ============================================================
// HOME
// ============================================================

// Home pública do salão selecionado.
async function home() {
    return request('/home');
}

// Home do cliente logado.
//
// API Go: POST /client-home
//
// Envia:
//   salao_id   -> automaticamente pelo request()
//   id_cliente -> obtido pelo vínculo Auth <-> cliente
//
// Retorno:
//   data.textos
//   data.salao
//   data.imagens
//   data.profissionais
//   data.servicos
//   data.proximo_agendamento
async function clientHome(auth_user_id) {
    const authUserID = idPositivo(
        auth_user_id,
        'Usuário inválido. Faça login novamente.'
    );

    const idCliente = await obterIdCliente(authUserID);

    return request('/client-home', {
        id_cliente: idCliente
    });
}

// ============================================================
// AGENDAMENTO
// ============================================================

async function buscarHorarios(profissional_id, data) {
    if (!data) {
        throw erroValidacao('Data é obrigatória.');
    }

    return request('/horarios-disponiveis', {
        profissional_id: idPositivo(
            profissional_id,
            'Profissional inválido.'
        ),
        data
    });
}

async function schedulePage(profissional_id = null, data = null) {
    const body = {};

    if (profissional_id) {
        body.profissional_id = idPositivo(
            profissional_id,
            'Profissional inválido.'
        );
    }

    if (data) {
        body.data = data;
    }

    return request('/schedule-page', body);
}

// ============================================================
// RELAÇÃO DO CLIENTE
// ============================================================

async function obterIdCliente(auth_user_id) {
    const resposta = await adicionarRelacaoCliente(auth_user_id);

    return idPositivo(
        resposta?.data?.id_cliente,
        'Não foi possível identificar seu cadastro. Faça login novamente.'
    );
}

// ============================================================
// AGENDAR HORÁRIO
// ============================================================

// async function agendarHorario({
//     salao_id = null,
//     auth_user_id,
//     id_cliente = null,
//     nome_cliente,
//     telefone_cliente,
//     servico_ids,
//     profissional_id,
//     data,
//     hora,
//     observacao = null,
//     observacoes = null
// }) {
//     if (!Array.isArray(servico_ids) || servico_ids.length === 0) {
//         throw erroValidacao('Selecione pelo menos um serviço.');
//     }

//     const servicos = servico_ids
//         .map(Number)
//         .filter(id => Number.isInteger(id) && id > 0);

//     if (servicos.length !== servico_ids.length) {
//         throw erroValidacao('Serviços selecionados são inválidos.');
//     }

//     const profissionalID = idPositivo(
//         profissional_id,
//         'Profissional inválido.'
//     );

//     if (!data) {
//         throw erroValidacao('Selecione uma data.');
//     }

//     const horaFinal = String(hora || '').trim();

//     if (!/^\d{2}:\d{2}$/.test(horaFinal)) {
//         throw erroValidacao('Horário inválido.');
//     }

//     const nomeCliente = String(nome_cliente || '').trim();
//     const telefoneCliente = String(telefone_cliente || '').trim();

//     if (!nomeCliente) {
//         throw erroValidacao('Nome do cliente é obrigatório.');
//     }

//     if (!telefoneCliente) {
//         throw erroValidacao('Telefone do cliente é obrigatório.');
//     }

//     const idCliente = id_cliente
//         ? idPositivo(id_cliente, 'Cliente inválido. Faça login novamente.')
//         : await obterIdCliente(auth_user_id);

//     const obs = String(observacao ?? observacoes ?? '').trim();

//     return request('/agendar', {
//         ...(salao_id
//             ? { salao_id: idPositivo(salao_id, 'Salão inválido.') }
//             : {}),
//         id_cliente: idCliente,
//         nome_cliente: nomeCliente,
//         telefone_cliente: telefoneCliente,
//         servico_ids: servicos,
//         profissional_id: profissionalID,
//         data,
//         hora: horaFinal,
//         observacao: obs || null
//     });
// }



async function agendarHorario({
    salao_id = null,
    auth_user_id,
    id_cliente = null,
    nome_cliente,
    telefone_cliente,
    servico_ids,
    profissional_id,
    data,
    hora,
    usa_horarios = true,
    observacao = null,
    observacoes = null
}) {
    // Serviços
    if (!Array.isArray(servico_ids) || servico_ids.length === 0) {
        throw erroValidacao('Selecione pelo menos um serviço.');
    }

    const servicos = servico_ids
        .map(Number)
        .filter(id => Number.isInteger(id) && id > 0);

    if (servicos.length !== servico_ids.length) {
        throw erroValidacao('Serviços selecionados são inválidos.');
    }

    // Profissional
    const profissionalID = idPositivo(
        profissional_id,
        'Profissional inválido.'
    );

    // Data
    if (!data || !/^\d{4}-\d{2}-\d{2}$/.test(String(data))) {
        throw erroValidacao('Selecione uma data válida.');
    }

    // Horário: obrigatório somente para profissionais que utilizam horários
    const utilizaHorarios = Boolean(usa_horarios);
    const horaFinal = String(hora || '').trim();

    if (utilizaHorarios && !/^\d{2}:\d{2}$/.test(horaFinal)) {
        throw erroValidacao('Selecione um horário válido.');
    }

    // Cliente
    const nomeCliente = String(nome_cliente || '').trim();
    const telefoneCliente = String(telefone_cliente || '').trim();

    if (!nomeCliente) {
        throw erroValidacao('Nome do cliente é obrigatório.');
    }

    if (!telefoneCliente) {
        throw erroValidacao('Telefone do cliente é obrigatório.');
    }

    const idCliente = id_cliente
        ? idPositivo(
            id_cliente,
            'Cliente inválido. Faça login novamente.'
        )
        : await obterIdCliente(auth_user_id);

    const obs = String(observacao ?? observacoes ?? '').trim();

    return request('/agendar', {
        ...(salao_id
            ? { salao_id: idPositivo(salao_id, 'Salão inválido.') }
            : {}),
        id_cliente: idCliente,
        nome_cliente: nomeCliente,
        telefone_cliente: telefoneCliente,
        servico_ids: servicos,
        profissional_id: profissionalID,
        data,

        // Não envia hora para profissional sem controle de horários.
        ...(utilizaHorarios ? { hora: horaFinal } : {}),

        observacao: obs || null
    });
}



// ============================================================
// MEUS AGENDAMENTOS
// ============================================================

async function meusAgendamentos({
    auth_user_id,
    status = null
}) {
    return request('/my-schedules', {
        auth_user_id: idPositivo(
            auth_user_id,
            'Usuário inválido. Faça login novamente.'
        ),
        cenario: 'meus_agendamentos',
        status: statusOpcional(status)
    });
}

async function historicoAgendamentos({
    auth_user_id,
    status = null
}) {
    return request('/historico-agendamentos', {
        auth_user_id: idPositivo(
            auth_user_id,
            'Usuário inválido. Faça login novamente.'
        ),
        status: statusOpcional(status)
    });
}

async function cancelarAgendamento({
    auth_user_id,
    agendamento_id
}) {
    return request('/deletar-agendamento', {
        auth_user_id: idPositivo(
            auth_user_id,
            'Usuário inválido. Faça login novamente.'
        ),
        agendamento_id: idPositivo(
            agendamento_id,
            'Agendamento inválido.'
        )
    });
}

// ============================================================
// RELAÇÃO AUTH <-> CLIENTE
// ============================================================

async function verificarRelacaoCliente(auth_user_id) {
    return request('/auth/cliente/verificar', {
        auth_user_id: idPositivo(
            auth_user_id,
            'Usuário inválido. Faça login novamente.'
        )
    });
}

async function adicionarRelacaoCliente(auth_user_id, telefone = null) {
    const body = {
        auth_user_id: idPositivo(
            auth_user_id,
            'Usuário inválido. Faça login novamente.'
        )
    };

    const telefoneLimpo = String(telefone ?? '').trim();

    if (telefoneLimpo) {
        body.telefone = telefoneLimpo;
    }

    return request('/auth/cliente/adicionar', body);
}

// ============================================================
// DADOS DO AGENDAMENTO
// ============================================================

// async function dadosAgendamento({
//     auth_user_id,
//     id_cliente = null,
//     agendamento_id
// }) {
//     const idCliente = id_cliente
//         ? idPositivo(id_cliente, 'Cliente inválido. Faça login novamente.')
//         : await obterIdCliente(auth_user_id);

//     return request('/dados-agendamento', {
//         id_cliente: idCliente,
//         agendamento_id: idPositivo(
//             agendamento_id,
//             'Agendamento inválido.'
//         )
//     });
// }


async function dadosAgendamento({
    auth_user_id,
    id_cliente = null,
    agendamento_id
}) {
    const idCliente = id_cliente
        ? idPositivo(
            id_cliente,
            'Cliente inválido. Faça login novamente.'
        )
        : await obterIdCliente(auth_user_id);

    return request('/dados-agendamento', {
        id_cliente: idCliente,
        agendamento_id: idPositivo(
            agendamento_id,
            'Agendamento inválido.'
        )
    });
}
// ============================================================
// SERVIÇOS DO PROFISSIONAL
// ============================================================

async function servicosProfissional(profissional_id) {
    return request('/servicos-profissional', {
        profissional_id: idPositivo(
            profissional_id,
            'Profissional inválido.'
        )
    });
}

// ============================================================
// EXPORTAÇÕES
// ============================================================

module.exports = {
    executarComSalao,

    // Salões
    buscarSaloes,
    cidadesSaloes,
    salaoPorSlug,
    detalhesSalao,
    avaliarAtendimento,

    // Home
    home,
    clientHome,

    // Agendamento
    buscarHorarios,
    schedulePage,
    servicosProfissional,
    agendarHorario,

    // Meus agendamentos
    meusAgendamentos,
    historicoAgendamentos,
    cancelarAgendamento,
    dadosAgendamento,

    // Relação do cliente
    verificarRelacaoCliente,
    adicionarRelacaoCliente,
    obterIdCliente
};
