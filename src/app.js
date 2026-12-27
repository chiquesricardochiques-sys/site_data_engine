console.log("executando");

const express = require('express');
const exphbs = require('express-handlebars');
const bodyParser = require('body-parser');
require('dotenv').config();
const session = require('express-session');
const path = require('path');

const helpers = require('./utils/helpers');

const clientRoutes = require('./routes/client.routes');

const publicRoutes = require('./routes/public.routes'); // ajuste o caminho se for outro

// Rotas públicas ficam fora de circulação por enquanto
// const publicRoutes = require('./routes/public.routes');

const app = express();


// ========================================
// SESSÃO
// ========================================

const FileSessionStore = require('./utils/fileSessionStore');

const emProducao = process.env.NODE_ENV === 'production';
const DIAS_SESSAO = Number(process.env.SESSION_DAYS) || 7;
const TTL_SESSAO = DIAS_SESSAO * 24 * 60 * 60 * 1000;

if (emProducao && !process.env.SESSION_SECRET) {
    console.error('SESSION_SECRET é obrigatório em produção.');
    process.exit(1);
}

// Atrás de nginx/Hostinger: necessário para o cookie "secure" funcionar.
if (emProducao) {
    app.set('trust proxy', 1);
}

app.use(session({
    name: 'cr.sid',
    secret: process.env.SESSION_SECRET || "chave123",
    resave: false,
    saveUninitialized: false,
    rolling: true, // quem usa o site renova os 7 dias
    store: new FileSessionStore({
        dir: process.env.SESSION_DIR || path.join(__dirname, '..', 'sessions'),
        ttlMs: TTL_SESSAO
    }),
    cookie: {
        maxAge: TTL_SESSAO,
        httpOnly: true,
        sameSite: 'lax',
        secure: emProducao ? 'auto' : false
    }
}));


// ========================================
// HANDLEBARS
// ========================================

const hbs = exphbs.create({
    defaultLayout: false,
    extname: '.handlebars',

    layoutsDir: path.join(__dirname, 'views/layouts'),

    partialsDir: path.join(__dirname, 'views/partials'),

    helpers: helpers
});

app.engine('handlebars', hbs.engine);

app.set('view engine', 'handlebars');

app.set('views', __dirname + '/views');


// ========================================
// BODY
// ========================================

app.use(express.urlencoded({
    extended: false
}));

app.use(express.json());


// ========================================
// ARQUIVOS ESTÁTICOS
// ========================================

app.use(
    express.static(
        path.join(__dirname, '..', 'public')
    )
);


// ========================================
// CONTADOR DE VISITAS (painel do dono da plataforma)
// ========================================

app.use(require('./middlewares/contadorVisitas'));


// ========================================
// LAYOUT CLIENTE
// ========================================

// Client ID do "Entrar com Google" (vazio = o botão não aparece)
app.use((req, res, next) => {
    res.locals.googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();

    // Para o menu mostrar "Sair" (logado) ou "Entrar" (visitante)
    res.locals.clienteLogado = req.session && req.session.cliente
        ? { nome: req.session.cliente.nome }
        : null;

    next();
});

// Aparência do salão (cores, formato, animação) nas telas do cliente
app.use(require('./middlewares/temaSalao'));

const clientLayout = (req, res, next) => {

    res.locals.layout = 'client';

    next();

};


// ========================================
// ROTAS
// ========================================

// Públicas: lista de salões, /s/:slug, login, cadastro, recuperação de senha
app.use(
    '/',
    clientLayout,
    publicRoutes
);

// HOME PRINCIPAL DO SISTEMA
// Agora "/" é a Home do cliente

app.use(
    '/',
    clientLayout,
    clientRoutes
);


app.use(
    '/client',
    clientLayout,
    clientRoutes
);

// ========================================
// SERVIDOR
// ========================================

async function startServer() {

    const PORT = process.env.PORT || 4000;

    try {

        console.log("Banco inicializado");

    } catch (err) {

        console.error("Erro no banco:", err);

    }

    app.listen(PORT, () => {

        console.log(
            `Servidor rodando na porta HTTP://localhost:${PORT}`
        );

    });

}

startServer();