const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');
const clientController = require('../controllers/clientController');

// ------------------------------------------------------------
// SALÕES (tela inicial multi-salão, sem login e sem salão escolhido)
// ------------------------------------------------------------
router.get('/', clientController.mostrarSaloes);          // buscar / escolher salão
router.get('/saloes/ajax', clientController.saloesAjax);  // busca ao vivo
router.get('/salao/:slug', clientController.detalhesSalao); // detalhes do salão
router.get('/s/:slug', clientController.entrarNoSalao);   // entra no salão (link/QR)
router.get('/trocar-salao', clientController.trocarSalao);
// ------------------------------------------------------------
// CADASTRO
// ------------------------------------------------------------
router.get('/register', publicController.mostrarCadastro);
router.post('/register', publicController.registrarCliente);

// Confirmação de e-mail
router.get(
    '/verify-email',
    publicController.mostrarVerificacaoEmail
);

router.post(
    '/verify-email',
    publicController.validarEmail
);

// ------------------------------------------------------------
// LOGIN
// ------------------------------------------------------------
router.get('/login', publicController.mostrarLogin);
router.post('/login', publicController.loginCliente);
router.get('/logout', publicController.logoutCliente);

// ------------------------------------------------------------
// RECUPERAÇÃO DE SENHA
// ------------------------------------------------------------

// Esqueci minha senha: exibe o formulário
router.get(
    '/forgot-password',
    publicController.mostrarEsqueciSenha
);

// Envia e-mail, nova senha e confirmação para a API
router.post(
    '/forgot-password',
    publicController.solicitarRecuperacao
);

// Mostra a tela para digitar o código
router.get(
    '/verify-recovery',
    publicController.mostrarValidacaoRecuperacao
);

// Valida o código recebido
router.post(
    '/verify-recovery',
    publicController.validarRecuperacao
);

module.exports = router;