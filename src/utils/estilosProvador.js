// ============================================================
// Catálogo de estilos do provador de corte.
//   nome/descricao -> o que o cliente vê (português)
//   en             -> frase curta (inglês) que vai para a IA
// Para a foto de pré-visualização de cada estilo, coloque o arquivo
//   public/img/estilos/<id>.jpg
// (se não existir, o cartão mostra só o ícone).
// ============================================================

const CATEGORIAS = [
    {
        id: 'corte', titulo: 'Corte', icone: 'fa-scissors', rotulo: 'Haircut',
        estilos: [
            { id: 'degrade-baixo', nome: 'Degradê baixo', descricao: 'Laterais começam a descer perto da orelha.', en: 'low fade with short textured top' },
            { id: 'degrade-medio', nome: 'Degradê médio', descricao: 'Degradê na altura das têmporas.', en: 'mid fade with short textured top' },
            { id: 'degrade-alto', nome: 'Degradê alto', descricao: 'Laterais bem curtas, subindo alto.', en: 'high skin fade with longer top' },
            { id: 'social', nome: 'Social / clássico', descricao: 'Risca de lado, corte limpo e discreto.', en: 'classic short side part, neat and tapered' },
            { id: 'undercut', nome: 'Undercut', descricao: 'Laterais curtas e topo bem mais longo.', en: 'undercut with long swept-back top' },
            { id: 'topete', nome: 'Topete / pompadour', descricao: 'Frente alta e volumosa.', en: 'pompadour with volume at the front and faded sides' },
            { id: 'navalhado', nome: 'Navalhado', descricao: 'Acabamento na navalha, linhas marcadas.', en: 'razor-sharp skin fade with defined hairline' },
            { id: 'americano', nome: 'Americano / crew cut', descricao: 'Curto, mais alto na frente.', en: 'crew cut, short and tapered' },
            { id: 'maquina', nome: 'Máquina zero / raspado', descricao: 'Cabelo bem rente.', en: 'buzz cut, very short' },
            { id: 'cacheado', nome: 'Cacheado definido', descricao: 'Cachos modelados e definidos.', en: 'defined natural curls, medium length' },
            { id: 'chanel', nome: 'Chanel', descricao: 'Na altura do queixo, reto.', en: 'chin-length straight bob' },
            { id: 'camadas', nome: 'Longo em camadas', descricao: 'Comprimento longo com camadas suaves.', en: 'long layered hair' },
            { id: 'franja', nome: 'Franja', descricao: 'Franja cortina ou reta.', en: 'with curtain bangs' }
        ]
    },
    {
        id: 'cor', titulo: 'Cor do cabelo', icone: 'fa-palette', rotulo: 'Hair color',
        estilos: [
            { id: 'cor-preto', nome: 'Preto', descricao: 'Preto natural, bem fechado.', en: 'natural jet black' },
            { id: 'cor-castanho', nome: 'Castanho', descricao: 'Castanho escuro ou médio.', en: 'chestnut brown' },
            { id: 'cor-loiro', nome: 'Loiro', descricao: 'Loiro dourado ou claro.', en: 'golden blonde' },
            { id: 'cor-platinado', nome: 'Platinado', descricao: 'Descolorido, quase branco.', en: 'platinum blonde' },
            { id: 'cor-ruivo', nome: 'Ruivo', descricao: 'Acobreado ou avermelhado.', en: 'copper red' },
            { id: 'cor-grisalho', nome: 'Grisalho', descricao: 'Tom prata/cinza.', en: 'silver grey' },
            { id: 'cor-luzes', nome: 'Luzes / mechas', descricao: 'Mechas mais claras.', en: 'with light highlights' }
        ]
    },
    {
        id: 'sobrancelha', titulo: 'Sobrancelha', icone: 'fa-eye', rotulo: 'Eyebrows',
        estilos: [
            { id: 'sob-natural', nome: 'Natural', descricao: 'Limpa, mantendo o formato.', en: 'natural, cleaned up' },
            { id: 'sob-fina', nome: 'Fina', descricao: 'Mais fina e delicada.', en: 'thin' },
            { id: 'sob-grossa', nome: 'Grossa / preenchida', descricao: 'Cheia e marcada.', en: 'thick and full' },
            { id: 'sob-arqueada', nome: 'Arqueada', descricao: 'Com arco marcado.', en: 'arched' },
            { id: 'sob-reta', nome: 'Reta', descricao: 'Linha reta, sem arco.', en: 'straight' },
            { id: 'sob-risco', nome: 'Com risco', descricao: 'Corte lateral (risquinho).', en: 'with a small shaved slit' }
        ]
    },
    {
        id: 'barba', titulo: 'Barba', icone: 'fa-user', rotulo: 'Beard', soComBarba: true,
        estilos: [
            { id: 'barba-cheia', nome: 'Barba cheia', descricao: 'Cheia e uniforme.', en: 'full beard' },
            { id: 'barba-curta', nome: 'Curta aparada', descricao: 'Baixa e bem aparada.', en: 'short trimmed beard' },
            { id: 'barba-desenhada', nome: 'Desenhada', descricao: 'Contorno marcado na navalha.', en: 'sharp lined-up beard' },
            { id: 'barba-degrade', nome: 'Degradê', descricao: 'Desce do curto para o rente.', en: 'faded beard blending into the sideburns' },
            { id: 'barba-cavanhaque', nome: 'Cavanhaque', descricao: 'Só no queixo e bigode.', en: 'goatee' },
            { id: 'barba-bigode', nome: 'Só bigode', descricao: 'Rosto limpo, com bigode.', en: 'mustache only, rest of the face shaved' }
        ]
    }
];

const POR_ID = {};
for (const c of CATEGORIAS) for (const e of c.estilos) POR_ID[e.id] = { cat: c, estilo: e };

const MAX_DETALHE = 200; // limite do Go

// sel: { corte, cor, sobrancelha, barba } (ids). Só vale o id da categoria certa.
// Devolve o texto para a IA, no máximo MAX_DETALHE letras.
function montarDetalhe(sel, temBarba, livre) {
    const partes = [];

    for (const c of CATEGORIAS) {
        if (c.soComBarba && !temBarba) continue;      // sem barba: nunca adiciona barba
        const achado = POR_ID[sel && sel[c.id]];
        if (!achado || achado.cat.id !== c.id) continue;
        partes.push(c.rotulo + ': ' + achado.estilo.en);
    }

    if (temBarba) {
        partes.push(partes.some(p => p.startsWith('Beard:'))
            ? 'only reshape the existing beard'
            : 'keep the beard as is');
    }

    let texto = partes.join('. ');
    const extra = String(livre || '').replace(/\s+/g, ' ').trim();
    if (extra) texto = texto ? texto + '. ' + extra : extra;

    return Array.from(texto).slice(0, MAX_DETALHE).join('');
}

module.exports = { CATEGORIAS, montarDetalhe, MAX_DETALHE };
