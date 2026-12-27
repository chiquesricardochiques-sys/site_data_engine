// home
const {home} = require("./clientControllers/clientHome")
// home
const {mostrarDados} = require("./clientControllers/dadosAgendamentoController")

// agendamentos
const { mostrarAgendamento, agendarHorario, horariosAjax, servicosAjax } = require("./clientControllers/clientAgendaHorarios")


// meusAgendamentos
const {
    meusAgendamentos,
    deletarAgendamento,
    historicoAgendamentos
} = require('./clientControllers/clientMeusAgendamentos');
// perfil
const { mostrarPerfil, atualizarPerfil, mostrarAlterarPerfil } = require("./clientControllers/clientPerfil")

// salões (tela inicial multi-salão)
const {
    mostrarSaloes,
    saloesAjax,
    entrarNoSalao,
    trocarSalao,
    favoritarSalao,
    detalhesSalao,
    avaliarAtendimento
} = require("./clientControllers/clientSaloes");


module.exports = {
    mostrarSaloes,
    saloesAjax,
    entrarNoSalao,
    trocarSalao,
    favoritarSalao,
    deletarAgendamento,
    home,
    mostrarAgendamento,
    agendarHorario,
    meusAgendamentos,
    mostrarPerfil,
    mostrarAlterarPerfil,
    atualizarPerfil,
    horariosAjax,
    historicoAgendamentos,
    mostrarDados, 
    servicosAjax,
    detalhesSalao,
    avaliarAtendimento
};

