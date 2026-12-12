const express = require('express');

const router = express.Router();

const clientController = require('../controllers/clientController');
const salaoSelecionado = require('../middlewares/salaoSelecionado');
const exigirLogin = require('../middlewares/exigirLogin');


const salaoApi = require('../services/salaoApi.service');



// ------------------------------------------------------------
// PERFIL: precisa de login (é da conta, não depende do salão)
// ------------------------------------------------------------
router.get('/profile', exigirLogin, clientController.mostrarPerfil);
router.get('/profile/edit', exigirLogin, clientController.mostrarAlterarPerfil);
router.post('/profile', exigirLogin, clientController.atualizarPerfil);

// ------------------------------------------------------------
// ABERTAS: precisam só do salão escolhido (sem login)
// Sem salão na sessão, o middleware manda para "/" (lista de salões)
// ------------------------------------------------------------

// Home do salão (informações + profissionais)
router.get(['/', '/home'], salaoSelecionado, clientController.home);

// AJAX
router.get('/ajax/horarios', salaoSelecionado, clientController.horariosAjax);
router.post('/schedule/servicos', salaoSelecionado, clientController.servicosAjax);

// Tela de agendar
router.get('/schedule', salaoSelecionado, clientController.mostrarAgendamento);

// O POST decide sozinho: logado agenda; deslogado vai para o login
// e volta com a escolha preservada.
router.post('/schedule', salaoSelecionado, clientController.agendarHorario);

// ------------------------------------------------------------
// PRIVADAS: login + salão
// ------------------------------------------------------------
router.get('/my-schedules', exigirLogin, clientController.meusAgendamentos);
router.get('/my-schedules/history', exigirLogin, clientController.historicoAgendamentos);
router.post('/my-schedules/delete', exigirLogin, clientController.deletarAgendamento);


router.get(
    '/my-schedules/details/:id',
    exigirLogin,
    (req, res, next) => {
        const salaoId = req.session?.salao?.id;

        return salaoApi.executarComSalao(
            salaoId,
            () => clientController.mostrarDados(req, res, next)
        );
    }
);


module.exports = router;