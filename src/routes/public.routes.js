const express = require('express');
const router = express.Router();
const publicController = require('../controllers/publicController');
const clientController = require('../controllers/clientController');

// ------------------------------------------------------------
// SALÕES (tela inicial multi-salão, sem login e sem salão escolhido)
// ------------------------------------------------------------
router.get('/', clientController.mostrarSaloes);          // buscar / escolher salão
router.get('/cidades/ibge', require('../controllers/clientControllers/clientCidades').cidadesIbge); // cidades por estado
router.get('/saloes/ajax', clientController.saloesAjax);  // busca ao vivo
router.get('/salao/:slug', clientController.detalhesSalao); // detalhes do salão
const assinaturas = require('../controllers/clientControllers/clientAssinaturas');
router.post('/salao/:slug/assinar', assinaturas.assinar);
router.post('/salao/:slug/assinatura/cancelar', assinaturas.cancelar);
router.post('/salao/:slug/favorito', clientController.favoritarSalao);
router.get('/s/:slug', clientController.entrarNoSalao);
router.get('/google/:placeId', require('../controllers/clientControllers/clientGoogle').detalhesGoogle); // salão do Google Maps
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

// Entrar com Google
const googleLogin = require('../controllers/googleLoginController');
router.post('/auth/google', googleLogin.entrarComGoogle);
router.get('/auth/google/completar', googleLogin.mostrarCompletar);
router.post('/auth/google/completar', googleLogin.completarCadastro);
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