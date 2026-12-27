// Entrar com Google. Quem confirma a conta é a API de conta (Auth):
// o site só recebe o token do Google, repassa e abre a sessão.

const authService = require('../services/authApi.service');
const {
    iniciarSessaoCliente,
    contaPodeEntrar
} = require('./publicController');

const CLIENT_ID = () => String(process.env.GOOGLE_CLIENT_ID || '').trim();

function paginaLogin(res, status, error) {
    return res.status(status).render('public/login', {
        layout: 'client',
        page: 'login',
        error,
        navbarPublic: true,
        googleClientId: CLIENT_ID()
    });
}

// Evita "login forçado": o POST precisa vir do próprio site.
function mesmaOrigem(req) {
    const origem = req.get('origin') || req.get('referer');

    if (!origem) return true; // alguns navegadores omitem; o token do Google é a prova

    try {
        return new URL(origem).host === req.get('host');
    } catch {
        return false;
    }
}

function mensagemDoErro(error) {
    const codigo = error?.data?.code;

    if (codigo === 'GOOGLE_DISABLED') {
        return 'O login com Google não está disponível agora.';
    }

    if (error?.status === 429) {
        return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
    }

    if (error?.status >= 400 && error?.status < 500 && error?.data?.message) {
        return error.data.message;
    }

    return 'Não foi possível entrar com o Google. Tente novamente.';
}

// POST /auth/google  (o botão do Google envia o "credential")
async function entrarComGoogle(req, res) {
    try {
        if (!CLIENT_ID()) return res.redirect('/login');

        if (!mesmaOrigem(req)) {
            return paginaLogin(res, 403, 'Não foi possível entrar com o Google. Tente novamente.');
        }

        const credential = String(req.body.credential || '');

        if (!credential) {
            return paginaLogin(res, 400, 'Não foi possível entrar com o Google. Tente novamente.');
        }

        const resultado = await authService.loginGoogle(credential);

        // Conta nova: guarda o que o Google confirmou (no servidor) e pede o resto
        if (resultado?.needs_setup && resultado.setup_token) {
            req.session.googleSetup = {
                token: resultado.setup_token,
                nome: resultado.prefill?.nome || '',
                email: resultado.prefill?.email || ''
            };

            return req.session.save(() => res.redirect('/auth/google/completar'));
        }

        const usuario = resultado?.user;

        if (!resultado?.success || !contaPodeEntrar(usuario)) {
            return paginaLogin(res, 403, 'Sua conta precisa estar ativa para entrar.');
        }

        return await iniciarSessaoCliente(req, res, usuario);

    } catch (error) {
        console.error('[GOOGLE] Erro no login:', error.message);

        return paginaLogin(res, error.status && error.status < 500 ? error.status : 500, mensagemDoErro(error));
    }
}

function telaCompletar(res, setup, extra = {}) {
    return res.status(extra.status || 200).render('public/google-completar', {
        styleClient: 'publicRegister.css',
        layout: 'client',
        page: 'login',
        register: true,
        navbarPublic: true,
        nome: extra.nome ?? setup.nome,
        email: setup.email,
        telefone: extra.telefone || '',
        error: extra.error || null
    });
}

// GET /auth/google/completar
function mostrarCompletar(req, res) {
    const setup = req.session.googleSetup;

    if (!setup?.token) return res.redirect('/login');

    return telaCompletar(res, setup);
}

// POST /auth/google/completar
async function completarCadastro(req, res) {
    const setup = req.session.googleSetup;

    if (!setup?.token) return res.redirect('/login');

    const nome = String(req.body.nome || '').trim();
    const telefone = String(req.body.telefone || '').trim();
    const senha = String(req.body.senha || '');
    const confirmar = String(req.body.confirmar_senha || '');

    const refazer = (error, status = 400) =>
        telaCompletar(res, setup, { error, nome, telefone, status });

    if (nome.length < 2) return refazer('Informe seu nome.');
    if (senha.length < 8) return refazer('A senha deve ter pelo menos 8 caracteres.');
    if (senha !== confirmar) return refazer('As senhas não conferem.');

    try {
        const resultado = await authService.completarGoogle({
            setup_token: setup.token,
            nome,
            telefone,
            senha
        });

        const usuario = resultado?.user;

        if (!resultado?.success || !contaPodeEntrar(usuario)) {
            return refazer('Não foi possível concluir o cadastro. Tente novamente.', 500);
        }

        return await iniciarSessaoCliente(req, res, usuario);

    } catch (error) {
        console.error('[GOOGLE] Erro ao completar cadastro:', error.message);

        const codigo = error?.data?.code;

        if (codigo === 'GOOGLE_SETUP_EXPIRED') {
            delete req.session.googleSetup;

            return paginaLogin(res, 400, 'O cadastro expirou. Entre com o Google de novo.');
        }

        if (codigo === 'ACCOUNT_ALREADY_EXISTS') {
            delete req.session.googleSetup;

            return paginaLogin(res, 409, 'Já existe uma conta com este e-mail. Entre com o Google de novo.');
        }

        return refazer(mensagemDoErro(error), error.status && error.status < 500 ? error.status : 500);
    }
}

module.exports = { entrarComGoogle, mostrarCompletar, completarCadastro };
