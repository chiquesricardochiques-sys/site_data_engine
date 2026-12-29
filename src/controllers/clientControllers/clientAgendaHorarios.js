const salaoApi = require('../../services/salaoApi.service');
const roletaUtil = require('../../utils/roleta');
const fabsSalao = require('../../utils/fabsSalao');

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;
const REGEX_HORA = /^\d{2}:\d{2}$/;

// ============================================================
// Helpers
// ============================================================

function verificarLogin(req) {
    return Boolean(req.session?.cliente?.auth_user_id);
}

// Próximos agendamentos (pendentes/confirmados) do cliente logado, só com o que o chat mostra.
// Qualquer falha devolve lista vazia: nunca atrapalha a tela de agendar.
async function agendamentosMarcados(req) {
    const authUserId = req.session?.cliente?.auth_user_id;
    if (!authUserId) return [];

    try {
        const r = await salaoApi.meusAgendamentos({ auth_user_id: authUserId });
        const lista = Array.isArray(r?.data?.agendamentos) ? r.data.agendamentos : [];

        return lista
            .filter(a => a && ['pendente', 'confirmado'].includes(a.status) && /^\d{4}-\d{2}-\d{2}$/.test(String(a.data)))
            .slice(0, 10)
            .map(a => ({
                id: Number(a.id) || 0,
                data: String(a.data),
                hora: a.usa_horarios === true ? String(a.hora || '').slice(0, 5) : '',
                profissional: String(a.profissional || ''),
                servicos: (Array.isArray(a.servicos) ? a.servicos : []).map(x => String(x.nome || '')).filter(Boolean).join(', '),
                status: a.status === 'confirmado' ? 'Confirmado' : 'Pendente'
            }));
    } catch (e) {
        return [];
    }
}

function dadosViewAgendamento(req, dados = {}) {
    return {
        styleClient: 'styleSchedule.css',
        client: true,
        logado: verificarLogin(req),
        clienteNome: String(req.session?.cliente?.nome || '').trim().split(/\s+/)[0] || '',
        ...dados
    };
}

// Mensagem de erro que sobrevive ao redirect (lida uma vez só).
function guardarErro(req, mensagem) {
    if (req.session) {
        req.session.erroAgendamento = mensagem;
    }
}

function lerErro(req) {
    const mensagem = req.session?.erroAgendamento || null;

    if (req.session) {
        delete req.session.erroAgendamento;
    }

    return mensagem;
}

// Monta /client/schedule?profissional_id=..&data=..&hora=..&servico_id=..&obs=..
// Serve para voltar à tela (erro ou depois do login) com a escolha preservada.
function urlAgendamento({
    profissional_id,
    data,
    hora,
    obs,
    servico_ids = [],
    usar_plano = false,
    premio_id = 0,
    modo = ''
} = {}) {
    const params = new URLSearchParams();

    if (profissional_id) {
        params.set('profissional_id', String(profissional_id));
    }

    if (data && REGEX_DATA.test(data)) {
        params.set('data', data);
    }

    if (hora && REGEX_HORA.test(hora)) {
        params.set('hora', hora);
    }

    if (obs) {
        params.set('obs', String(obs).slice(0, 300));
    }

    if (modo === 'dia') {
        params.set('modo', 'dia');
    }

    servico_ids.forEach(id => {
        params.append('servico_id', String(id));
    });

    if (usar_plano) {
        params.set('plano', '1');
    }

    if (Number(premio_id) > 0) {
        params.set('premio', String(Number(premio_id)));
    }

    const query = params.toString();

    return `/client/schedule${query ? `?${query}` : ''}`;
}

function normalizarIds(valor) {
    if (!valor) return [];

    const lista = Array.isArray(valor) ? valor : [valor];

    return lista
        .map(Number)
        .filter(id => Number.isInteger(id) && id > 0);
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
    return Number(valor || 0).toFixed(2).replace('.', ',');
}

// id_cliente interno (tabela clientes_auth_vinculos).
// Fica guardado na sessão para não consultar o Go a cada agendamento:
// só o primeiro agendamento de cada login faz a consulta.
async function obterIdClienteSessao(req) {
    const cliente = req.session.cliente;

    if (cliente.id_cliente) {
        return cliente.id_cliente;
    }

    const idCliente = await salaoApi.obterIdCliente(cliente.auth_user_id);

    cliente.id_cliente = idCliente;

    return idCliente;
}

// ============================================================
// AJAX - horários disponíveis (aberto, sem login)
// Responde: { usa_horarios, horarios }
// ============================================================

async function horariosAjax(req, res) {
    const { profissional_id, data } = req.query;

    if (!profissional_id || !data || !REGEX_DATA.test(String(data))) {
        return res.status(400).json({
            erro: 'Informe profissional e data.'
        });
    }

    try {
        const result = await salaoApi.buscarHorarios(
            profissional_id,
            String(data)
        );

        return res.json({
            usa_horarios: result?.data?.usa_horarios ?? 1,
            horarios: result?.data?.horarios ?? []
        });

    } catch (error) {
        console.error('Erro ao buscar horários disponíveis:', error);

        return res.status(error.status === 400 ? 400 : 500).json({
            erro: 'Erro ao carregar horários.'
        });
    }
}

// ============================================================
// GET /schedule - tela de agendamento (aberta, sem login)
// ============================================================

// ------------------------------------------------------------
// Plano de assinatura na tela de agendar.
// Nunca derruba a tela: sem plano ou com a API fora, só não aparece.
//   usar      -> cliente com plano ativo, em dia e com usos: mostra "Usar meu plano"
//   aviso     -> plano ativo mas sem usos / vencido / aguardando confirmação
//   assinar   -> não tem plano, mas o salão oferece: mostra "Assinar um plano"
// ------------------------------------------------------------
async function infoPlano(req) {
    const salao = req.session?.salao;

    if (!salao?.id) return null;

    try {
        const resp = await salaoApi.planosDoSalao(
            salao.id,
            req.session?.cliente?.auth_user_id || null
        );

        const data = resp?.data || {};
        const a = data.assinatura || null;
        const linkPlanos = `/salao/${encodeURIComponent(salao.slug || '')}#planos`;

        if (a && a.status === 'ativa') {
            const ids = (a.servicos_ids || []).map(Number);

            if (a.em_dia && a.usos_restantes > 0) {
                return {
                    modo: 'usar',
                    plano_nome: a.plano_nome,
                    restantes: a.usos_restantes,
                    total: a.usos_por_mes,
                    // vazio = lista desconhecida: a conferência fica só com o servidor
                    idsJson: ids.length ? JSON.stringify(ids) : ''
                };
            }

            return {
                modo: 'aviso',
                texto: a.em_dia
                    ? `Você já usou todos os ${a.usos_por_mes} atendimentos do plano ${a.plano_nome} neste mês.`
                    : `Seu plano ${a.plano_nome} está com o pagamento vencido. Fale com o salão para renovar.`
            };
        }

        if (a && a.status === 'aguardando') {
            return {
                modo: 'aviso',
                texto: `Seu plano ${a.plano_nome} está aguardando a confirmação do pagamento pelo salão.`
            };
        }

        if ((data.planos || []).length > 0) {
            return { modo: 'assinar', link: linkPlanos };
        }

        return null;

    } catch (error) {
        console.error('Erro ao carregar plano na tela de agendar:', error.data || error.message);
        return null;
    }
}

// ------------------------------------------------------------
// Prêmios da roleta e desconto do primeiro agendamento na tela de agendar.
// Nunca derruba a tela: sem benefício (ou com a API fora) só não aparece.
//   primeiro -> desconto automático do 1º agendamento neste salão
//   premios  -> prêmios de desconto/serviço grátis que o cliente pode usar
// ------------------------------------------------------------
async function infoBeneficios(req, premioEscolhido) {
    const salao = req.session?.salao;

    if (!salao?.id) return null;

    const cliente = req.session?.cliente;
    const roleta = await roletaUtil.carregar(
        salao.id,
        cliente?.auth_user_id || null
    );

    if (!roleta) return null;

    const premios = roleta.ativa && roleta.favorito
        ? roleta.premios_usaveis.map(p => ({
            ...p,
            marcado: Number(p.id) === Number(premioEscolhido)
        }))
        : [];

    if (!roleta.primeiro && !premios.length) return null;

    return {
        primeiro: roleta.primeiro,
        premios,
        temMarcado: premios.some(p => p.marcado)
    };
}

async function mostrarAgendamento(req, res) {
    const profissionalQuery = Number(req.query.profissional_id);

    const profissionalValido =
        Number.isInteger(profissionalQuery) && profissionalQuery > 0
            ? profissionalQuery
            : null;

    const dataQuery = String(req.query.data || '');

    const dataValida = REGEX_DATA.test(dataQuery)
        ? dataQuery
        : null;

    try {
        const result = await salaoApi.schedulePage(
            profissionalValido,
            dataValida
        );

        const dados = result?.data || {};

        const {
            textos = {},
            servicos = [],
            profissionais = [],
            currentDate = null,
            horariosDisponiveis = [],
            selectedProfissional = null,
            selectedData = null,
            usa_horarios = 1
        } = dados;

        const servicosSelecionados = normalizarIds(req.query.servico_id);

        // Escolha que voltou do login (ou de um erro): horário e observação
        const horaQuery = REGEX_HORA.test(String(req.query.hora || ''))
            ? String(req.query.hora)
            : '';

        const observacoes = String(req.query.obs || '').slice(0, 300);

        const planoInfo = await infoPlano(req);

        // Agendamentos que o cliente já tem marcados (o modo conversa mostra antes de começar)
        const jaAgendados = await agendamentosMarcados(req);

        const premioQuery = Number(req.query.premio) > 0
            ? Number(req.query.premio)
            : 0;

        const beneficios = await infoBeneficios(req, premioQuery);

        const horariosView = horariosDisponiveis.map(horario => ({
            ...horario,
            selecionado:
                Boolean(horaQuery) &&
                horario.disponivel &&
                horario.hora === horaQuery
        }));

        // Se o horário já foi ocupado nesse meio tempo, não marca nada
        const horaSelecionada = horariosView.some(h => h.selecionado)
            ? horaQuery
            : '';

        // Campos prontos pra view (a tela usa "selecionado" para marcar os cards)
        const servicosView = servicos.map(servico => ({
            ...servico,
            preco_fmt: formatarPreco(servico.preco),
            ...promoView(servico),
            selecionado: servicosSelecionados.includes(servico.id)
        }));

        const profissionaisView = profissionais.map(profissional => ({
            ...profissional,
            rotulo: profissional.especialidade
                ? `${profissional.nome} — ${profissional.especialidade}`
                : profissional.nome,
            selecionado: profissional.id === selectedProfissional
        }));

        return res.render(
            'client/schedule',
            dadosViewAgendamento(req, {
                error: lerErro(req),
                textos,
                servicos: servicosView,
                profissionais: profissionaisView,
                currentDate,
                horariosDisponiveis: horariosView,
                selectedHora: horaSelecionada,
                modoDia: req.query.modo === 'dia',
                observacoes,
                selectedServicos: servicosSelecionados,
                selectedProfissional,
                selectedData,
                usa_horarios,
                semHorarios: Number(usa_horarios) === 0,
                planoInfo,
                beneficios,
                jaAgendadosJson: JSON.stringify(jaAgendados),
                fabs: await fabsSalao.carregar(req).catch(() => null),
                usarPlano: req.query.plano === '1'
            })
        );

    } catch (error) {
        console.error('Erro ao carregar tela de agendamento:', error);

        // Profissional/data da URL inválidos (ou de outro salão):
        // tenta novamente sem parâmetros.
        if (
            (error.status === 400 || error.status === 404) &&
            (profissionalValido || dataValida)
        ) {
            return res.redirect('/client/schedule');
        }

        return res.status(500).send('Erro ao carregar agendamento');
    }
}

// ============================================================
// POST /schedule - confirmar agendamento
//
// Logado: agenda.
// Deslogado: guarda para onde voltar e manda para o login; depois do
// login a tela volta com profissional, data, horário, serviços e
// observação já marcados.
// ============================================================

// async function agendarHorario(req, res) {
//     const {
//         servico_id,
//         profissional_id,
//         data,
//         hora,
//         observacoes
//     } = req.body;

//     const servico_ids = normalizarIds(servico_id);

//     // Para onde voltar (erro ou depois do login), com a escolha preservada
//     const voltar = urlAgendamento({
//         profissional_id,
//         data,
//         hora,
//         obs: observacoes,
//         servico_ids
//     });

//     // ---------------------------------------------------------
//     // Não logado: só aqui o login passa a ser exigido
//     // ---------------------------------------------------------
//     if (!verificarLogin(req)) {
//         if (!profissional_id || !servico_ids.length || !data || !hora) {
//             guardarErro(
//                 req,
//                 'Selecione profissional, serviço, data e horário.'
//             );

//             return res.redirect(voltar);
//         }

//         req.session.aposLogin = voltar;

//         return req.session.save(() => res.redirect('/login'));
//     }

//     // ---------------------------------------------------------
//     // Salão escolhido pelo cliente (vem da sessão)
//     // ---------------------------------------------------------
//     const salao = req.session.salao;

//     if (!salao?.id) {
//         guardarErro(req, 'Selecione um salão antes de agendar.');

//         return res.redirect('/');
//     }

//     const cliente = req.session.cliente;

//     const nome_cliente = String(cliente.nome || '').trim();
//     const telefone_cliente = String(cliente.telefone || '').trim();

//     if (!nome_cliente || !telefone_cliente) {
//         console.error(
//             'Sessão do cliente sem nome ou telefone:',
//             { nome: cliente.nome, telefone: cliente.telefone }
//         );

//         guardarErro(
//             req,
//             'Seu cadastro está sem nome ou telefone. Entre novamente.'
//         );

//         return res.redirect(voltar);
//     }

//     try {
//         // O Go identifica o cliente pelo id interno (id_cliente)
//         const id_cliente = await obterIdClienteSessao(req);

//         const payload = {
//             salao_id: salao.id,
//             auth_user_id: cliente.auth_user_id,
//             id_cliente,
//             nome_cliente,
//             telefone_cliente,
//             servico_ids,
//             profissional_id: Number(profissional_id),
//             data,
//             hora,
//             observacao: observacoes || null
//         };

//         // Remover depois de confirmar que está tudo indo certo
//         console.log('Payload agendamento:', payload);

//         const result = await salaoApi.agendarHorario(payload);

//         if (!result || result.success !== true) {
//             guardarErro(
//                 req,
//                 'Não foi possível concluir o agendamento.'
//             );

//             return res.redirect(voltar);
//         }

//         return res.redirect('/client/my-schedules');

//     } catch (error) {
//         console.error('Erro ao criar agendamento:', error);

//         // 400 / 404 / 409:
//         // mensagem de negócio para o cliente.
//         if ([400, 404, 409].includes(error.status)) {
//             guardarErro(req, error.message);
//         } else {
//             guardarErro(
//                 req,
//                 'Erro ao criar agendamento. Tente novamente.'
//             );
//         }

//         return res.redirect(voltar);
//     }
// }



async function agendarHorario(req, res) {
    const {
        servico_id,
        profissional_id,
        data,
        hora,
        observacoes
    } = req.body;

    const servico_ids = normalizarIds(servico_id);
    const usar_plano = req.body.usar_plano === 'on' || req.body.usar_plano === '1';
    const premio_id = Number(req.body.premio_id) > 0
        ? Number(req.body.premio_id)
        : 0;

    const modoDia = req.body.modo_horario === 'dia';

    const voltar = urlAgendamento({
        profissional_id,
        data,
        hora,
        obs: observacoes,
        servico_ids,
        usar_plano,
        premio_id,
        modo: modoDia ? 'dia' : ''
    });

    // Validação inicial
    if (!profissional_id || !Number.isInteger(Number(profissional_id)) ||
        Number(profissional_id) <= 0) {
        guardarErro(req, 'Selecione um profissional válido.');
        return res.redirect(voltar);
    }

    if (!servico_ids.length) {
        guardarErro(req, 'Selecione pelo menos um serviço.');
        return res.redirect(voltar);
    }

    if (!data || !REGEX_DATA.test(String(data))) {
        guardarErro(req, 'Selecione uma data válida.');
        return res.redirect(voltar);
    }

    let usaHorarios;
    let horariosDisponiveis = [];

    // Consulta a configuração real do profissional no servidor
    try {
        const resposta = await salaoApi.buscarHorarios(
            profissional_id,
            data
        );

        const dados = resposta?.data || {};

        usaHorarios = Number(dados.usa_horarios) !== 0;
        horariosDisponiveis = dados.horarios || [];

    } catch (error) {
        console.error('Erro ao validar horários:', error);

        guardarErro(
            req,
            'Não foi possível verificar a disponibilidade. Tente novamente.'
        );

        return res.redirect(voltar);
    }

    const horaFinal = String(hora || '').trim();

    // Profissional com grade, mas o cliente pediu só o dia (o Go confere se o profissional deixa)
    const semHorario = usaHorarios && modoDia;

    // Profissional que utiliza horários
    if (usaHorarios && !semHorario) {
        if (!REGEX_HORA.test(horaFinal)) {
            guardarErro(req, 'Selecione um horário.');
            return res.redirect(voltar);
        }

        // Confere se a hora realmente está disponível
        const horarioValido = horariosDisponiveis.some(h =>
            h.hora === horaFinal && h.disponivel === true
        );

        if (!horarioValido) {
            guardarErro(
                req,
                'Este horário não está mais disponível. Escolha outro.'
            );

            return res.redirect(voltar);
        }
    }

    // Profissional sem controle de horários:
    // ignora qualquer horário enviado pelo navegador.
    const horaAgendamento = usaHorarios && !semHorario ? horaFinal : null;

    // Login só é exigido depois das validações
    if (!verificarLogin(req)) {
        req.session.aposLogin = urlAgendamento({
            profissional_id,
            data,
            hora: horaAgendamento,
            obs: observacoes,
            servico_ids,
            usar_plano,
            premio_id,
            modo: semHorario ? 'dia' : ''
        });

        return req.session.save(() => res.redirect('/login'));
    }

    // Salão
    const salao = req.session.salao;

    if (!salao?.id) {
        guardarErro(req, 'Selecione um salão antes de agendar.');
        return res.redirect('/');
    }

    const cliente = req.session.cliente;

    const nome_cliente = String(cliente.nome || '').trim();
    const telefone_cliente = String(cliente.telefone || '').trim();

    if (!nome_cliente || !telefone_cliente) {
        guardarErro(
            req,
            'Seu cadastro está sem nome ou telefone. Entre novamente.'
        );

        return res.redirect(voltar);
    }

    try {
        const id_cliente = await obterIdClienteSessao(req);

        const payload = {
            salao_id: salao.id,
            auth_user_id: cliente.auth_user_id,
            id_cliente,
            nome_cliente,
            telefone_cliente,
            servico_ids,
            profissional_id: Number(profissional_id),
            data,
            hora: horaAgendamento,
            usa_horarios: usaHorarios && !semHorario,
            sem_horario: semHorario,
            observacao: observacoes || null,
            usar_plano,
            premio_id
        };

        const result = await salaoApi.agendarHorario(payload);

        if (!result || result.success !== true) {
            guardarErro(
                req,
                'Não foi possível concluir o agendamento.'
            );

            return res.redirect(voltar);
        }

        return res.redirect('/client/my-schedules');

    } catch (error) {
        console.error('Erro ao criar agendamento:', error);

        if ([400, 404, 409].includes(error.status)) {
            guardarErro(req, error.message);
        } else {
            guardarErro(
                req,
                'Erro ao criar agendamento. Tente novamente.'
            );
        }

        return res.redirect(voltar);
    }
}



// ============================================================
// AJAX - serviços do profissional selecionado (aberto, sem login)
// Responde: { success: true, servicos: [...] }
// ============================================================

async function servicosAjax(req, res) {
    const { profissional_id } = req.body;

    const profissionalId = Number(profissional_id);

    if (!Number.isInteger(profissionalId) || profissionalId <= 0) {
        return res.status(400).json({
            success: false,
            erro: 'Informe um profissional válido.'
        });
    }

    try {
        const result = await salaoApi.servicosProfissional(profissionalId);

        // O request() devolve o body inteiro: { success, data: { servicos } }
        const servicos = result?.data?.servicos ?? [];

        // Formata o preço para exibição correta (ex: 50,00)
        const servicosView = servicos.map(servico => ({
            ...servico,
            preco_fmt: formatarPreco(servico.preco),
            ...promoView(servico)
        }));

        return res.json({
            success: true,
            servicos: servicosView
        });

    } catch (error) {
        console.error('Erro ao buscar serviços do profissional via AJAX:', error);

        return res.status(500).json({
            success: false,
            erro: 'Erro ao carregar serviços.'
        });
    }
}

module.exports = {
    horariosAjax,
    mostrarAgendamento,
    agendarHorario,
    servicosAjax
};