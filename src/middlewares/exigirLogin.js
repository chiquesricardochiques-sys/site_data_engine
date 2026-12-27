// Telas que só existem para quem está logado.
// Guarda a página de origem (só GET) para voltar depois do login.
function exigirLogin(req, res, next) {
    if (req.session?.cliente?.auth_user_id) {
        return next();
    }

    if (req.method === 'GET') {
        req.session.aposLogin = req.originalUrl;
    }

    return req.session.save(() => res.redirect('/login'));
}

module.exports = exigirLogin;