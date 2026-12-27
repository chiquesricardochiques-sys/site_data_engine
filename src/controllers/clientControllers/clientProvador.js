// ============================================================
// PROVADOR DE CORTE COM IA
//   GET  /client/provador         tela (precisa de login + salão com o provador ativo)
//   POST /client/provador/gerar   recebe a foto, devolve a imagem (a foto não é guardada)
// ============================================================

const multer = require('multer');
const salaoApi = require('../../services/salaoApi.service');
const { CATEGORIAS, montarDetalhe } = require('../../utils/estilosProvador');

const MAX_FOTO = 8 * 1024 * 1024;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
    storage: multer.memoryStorage(), // nada em disco
    limits: { fileSize: MAX_FOTO, files: 1, fields: 12 },
    fileFilter(req, file, cb) {
        cb(null, TIPOS.includes(file.mimetype));
    }
}).single('foto');

// O provador só vale no salão FAVORITO do cliente.
function ehFavorito(req) {
    const fav = Number(req.session?.cliente?.salao_favorito_id) || 0;
    return fav > 0 && fav === Number(req.session?.salao?.id);
}

async function mostrarProvador(req, res) {
    const salao = req.session?.salao;

    if (!ehFavorito(req)) return res.redirect('/client/home');

    try {
        const disponivel = await salaoApi.provadorDisponivel(salao.id);
        if (!disponivel) return res.redirect('/client/home');

        const home = await salaoApi.home();
        const servicos = (home?.data?.servicos || [])
            .filter(s => s && s.servico_id)
            .map(s => ({ id: s.servico_id, nome: s.nome }));

        return res.render('client/provador', {
            styleClient: 'provador.css',
            client: true,
            logado: true,
            cliente: req.session.cliente,
            salao: { nome: salao.nome },
            servicos,
            categorias: CATEGORIAS
        });
    } catch (erro) {
        console.error('Provador: erro ao abrir a tela:', erro.status || '', erro.message);
        return res.redirect('/client/home');
    }
}

function gerar(req, res) {
    upload(req, res, async (erroUpload) => {
        const json = (status, mensagem) =>
            res.status(status).json({ success: false, message: mensagem });

        if (erroUpload) {
            return json(400, erroUpload.code === 'LIMIT_FILE_SIZE'
                ? 'Foto grande demais (máximo 8 MB).'
                : 'Não foi possível ler a foto.');
        }

        if (!req.file) {
            return json(400, 'Envie uma foto em JPEG, PNG ou WebP.');
        }

        const salao = req.session?.salao;
        const cliente = req.session?.cliente;

        if (!salao?.id || !cliente?.auth_user_id) {
            return json(401, 'Entre na sua conta para usar o provador.');
        }

        if (!ehFavorito(req)) {
            return json(403, 'O provador só funciona no seu salão favorito. Defina este salão como favorito para usar.');
        }

        const servicoId = Number(req.body?.servico_id) || 0;
        const temBarba = req.body?.tem_barba === '1';
        const detalhe = montarDetalhe({
            corte: req.body?.corte,
            cor: req.body?.cor,
            sobrancelha: req.body?.sobrancelha,
            barba: req.body?.barba
        }, temBarba, req.body?.detalhe);

        if (!servicoId && !detalhe) {
            return json(400, 'Escolha um estilo, um serviço ou descreva o que quer.');
        }

        try {
            const { buffer, mime } = await salaoApi.provadorGerar({
                salaoId: salao.id,
                authUserId: cliente.auth_user_id,
                servicoId,
                detalhe,
                foto: req.file.buffer,
                mimeFoto: req.file.mimetype
            });

            res.set('Content-Type', mime);
            res.set('Cache-Control', 'no-store');
            return res.send(buffer);
        } catch (erro) {
            console.error('Provador: falha ao gerar:', erro.status || '', erro.message);
            const status = [400, 403, 422, 429, 503].includes(erro.status) ? erro.status : 502;
            return json(status, status === 502
                ? 'Não foi possível gerar a imagem agora. Tente de novo.'
                : erro.message);
        }
    });
}

module.exports = { mostrarProvador, gerar };
