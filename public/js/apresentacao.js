/* Apresentação do salão: abre em tela cheia, como stories + chat.
   Usa só os dados públicos que a home já mostra. Tudo entra por textContent (sem HTML). */
(function () {
    'use strict';

    var botao = document.getElementById('apAbrir');
    var fonte = document.getElementById('apresentacao-dados');
    if (!botao || !fonte) return;

    var D;
    try { D = JSON.parse(fonte.textContent); } catch (e) { return; }
    if (!D || !D.salao) return;

    var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var esperar = function (ms) { return new Promise(function (r) { setTimeout(r, reduzir ? 0 : ms); }); };

    var raiz = null;      // overlay
    var palco = null;     // onde o slide é desenhado
    var barras = null;    // barrinhas de progresso
    var slides = [];
    var atual = -1;
    var token = 0;        // identifica o slide em exibição (cancela animações do anterior)
    var timer = null, inicioMs = 0, restante = 0, pausado = false, duracaoAtual = 0;

    function el(tag, classe, texto) {
        var e = document.createElement(tag);
        if (classe) e.className = classe;
        if (texto != null) e.textContent = texto;
        return e;
    }

    function img(url, classe, alt) {
        var i = el('img', classe);
        i.src = url; i.alt = alt || ''; i.decoding = 'async';
        return i;
    }

    // ---------- blocos de conversa ----------

    function bolhaBot(palcoSlide, conteudo) {
        var linha = el('div', 'ap-linha');
        if (D.salao.logo) linha.appendChild(img(D.salao.logo, 'ap-avatar', ''));
        else linha.appendChild(el('span', 'ap-avatar ap-avatar-ini', (D.salao.nome || '?').charAt(0).toUpperCase()));
        var b = el('div', 'ap-bolha');
        if (typeof conteudo === 'string') b.textContent = conteudo; else b.appendChild(conteudo);
        linha.appendChild(b);
        palcoSlide.appendChild(linha);
        return linha;
    }

    async function falar(tk, area, conteudo, pausa) {
        if (tk !== token) return false;
        var dig = el('div', 'ap-linha');
        var d = el('div', 'ap-bolha ap-digitando');
        d.innerHTML = '<i></i><i></i><i></i>';
        dig.appendChild(d);
        area.appendChild(dig);
        await esperar(pausa || 650);
        dig.remove();
        if (tk !== token) return false;
        bolhaBot(area, conteudo);
        return true;
    }

    // ---------- slides (cada um devolve a duração em ms) ----------

    function slideIntro() {
        return {
            nome: 'intro',
            ms: 4600,
            desenhar: function (tk) {
                var s = el('div', 'ap-slide ap-intro');
                if (D.salao.capa) s.appendChild(img(D.salao.capa, 'ap-fundo ap-fundo-borrado', ''));
                var centro = el('div', 'ap-intro-centro');
                if (D.salao.logo) centro.appendChild(img(D.salao.logo, 'ap-intro-logo', D.salao.nome));
                else centro.appendChild(el('span', 'ap-intro-logo ap-intro-logo-ini', (D.salao.nome || '?').charAt(0).toUpperCase()));
                var titulo = el('h2', 'ap-intro-nome', '');
                centro.appendChild(titulo);
                centro.appendChild(el('p', 'ap-intro-sub', 'Apresentação'));
                s.appendChild(centro);
                palco.appendChild(s);

                // efeito de máquina de escrever no nome
                var nome = D.salao.nome || '';
                if (reduzir) { titulo.textContent = nome; return; }
                var i = 0;
                (function passo() {
                    if (tk !== token) return;
                    titulo.textContent = nome.slice(0, ++i);
                    if (i < nome.length) setTimeout(passo, 55);
                })();
            }
        };
    }

    function slideSobre() {
        var falas = [];
        falas.push('Oi! Eu sou o ' + D.salao.nome + ' 👋');
        if (D.salao.descricao) falas.push(D.salao.descricao);
        var onde = [D.salao.endereco, D.salao.cidade].filter(Boolean).join(' · ');
        if (onde) falas.push('📍 ' + onde);
        if (D.salao.horario) falas.push('🕘 Atendimento: ' + D.salao.horario);
        if (D.salao.nota) falas.push('⭐ Nota ' + D.salao.nota.media + ' (' + D.salao.nota.total + (D.salao.nota.total === 1 ? ' avaliação)' : ' avaliações)'));
        return {
            nome: 'sobre',
            ms: 1700 * falas.length + 2200,
            desenhar: async function (tk) {
                var s = el('div', 'ap-slide ap-chat');
                s.appendChild(el('p', 'ap-rotulo', 'Sobre o salão'));
                var area = el('div', 'ap-chat-area');
                s.appendChild(area);
                palco.appendChild(s);
                for (var i = 0; i < falas.length; i++) {
                    if (!await falar(tk, area, falas[i], i === 0 ? 500 : 800)) return;
                    await esperar(350);
                }
            }
        };
    }

    function slideFoto(f, n, total) {
        return {
            nome: 'foto',
            ms: 4200,
            desenhar: function () {
                var s = el('div', 'ap-slide ap-foto');
                s.appendChild(img(f.url, 'ap-fundo ap-kenburns', f.descricao || 'Foto do salão'));
                s.appendChild(el('p', 'ap-rotulo ap-rotulo-sobre', 'Conheça o espaço · ' + n + '/' + total));
                if (f.descricao) s.appendChild(el('p', 'ap-legenda', f.descricao));
                palco.appendChild(s);
            }
        };
    }

    function slidePessoa(p, n, total) {
        return {
            nome: 'pessoa',
            ms: 4000,
            desenhar: function () {
                var s = el('div', 'ap-slide ap-pessoa');
                if (p.foto) s.appendChild(img(p.foto, 'ap-fundo ap-kenburns', p.nome));
                else s.appendChild(el('span', 'ap-pessoa-ini', (p.nome || '?').charAt(0).toUpperCase()));
                s.appendChild(el('p', 'ap-rotulo ap-rotulo-sobre', 'Nossa equipe · ' + n + '/' + total));
                var rodape = el('div', 'ap-rodape');
                rodape.appendChild(el('h3', 'ap-titulo', p.nome));
                if (p.especialidade) rodape.appendChild(el('p', 'ap-texto', p.especialidade));
                s.appendChild(rodape);
                palco.appendChild(s);
            }
        };
    }

    function chipPreco(sv) {
        var l = el('span', 'ap-lista-preco');
        if (sv.promo && sv.promo.de) l.appendChild(el('s', '', sv.promo.de));
        l.appendChild(el('strong', '', sv.preco || ''));
        return l;
    }

    // Todos os serviços num slide só: lista que rola sozinha se for maior que a tela
    function slideServicos() {
        var lista = D.servicos || [];
        return {
            nome: 'servicos',
            ms: Math.min(13000, 4200 + lista.length * 800),
            desenhar: function () {
                var s = el('div', 'ap-slide ap-servicos');
                s.appendChild(el('p', 'ap-rotulo', 'Nossos serviços · ' + lista.length));
                var janela = el('div', 'ap-lista');
                var dentro = el('div', 'ap-lista-in');
                lista.forEach(function (sv, i) {
                    var c = el('div', 'ap-item');
                    c.style.animationDelay = (reduzir ? 0 : Math.min(i, 6) * 90) + 'ms';
                    if (sv.foto) c.appendChild(img(sv.foto, 'ap-item-foto', sv.nome));
                    else c.appendChild(el('span', 'ap-item-foto ap-item-sem', '✂'));
                    var txt = el('div', 'ap-item-txt');
                    txt.appendChild(el('strong', '', sv.nome));
                    var sub = [sv.duracao, sv.descricao].filter(Boolean).join(' · ');
                    if (sub) txt.appendChild(el('small', '', sub));
                    c.appendChild(txt);
                    var dir = el('div', 'ap-item-dir');
                    if (sv.promo) dir.appendChild(el('em', 'ap-item-selo', '-' + sv.promo.pct + '%'));
                    dir.appendChild(chipPreco(sv));
                    c.appendChild(dir);
                    dentro.appendChild(c);
                });
                janela.appendChild(dentro);
                s.appendChild(janela);
                palco.appendChild(s);

                // se a lista é maior que o espaço, rola devagar até o fim
                var dist = dentro.scrollHeight - janela.clientHeight;
                if (dist > 4 && !reduzir) {
                    var total = Math.max(1500, this.ms - 2200);
                    dentro.style.setProperty('--dist', '-' + dist + 'px');
                    dentro.style.animation = 'ap-rola ' + total + 'ms linear 1100ms forwards';
                } else if (dist > 4) {
                    janela.style.overflowY = 'auto';
                }
            }
        };
    }

    function slidePromocoes() {
        var promos = (D.servicos || []).filter(function (x) { return x.promo; }).slice(0, 5);
        var temPrimeiro = !!D.descontoPrimeiro;
        var temRoleta = !!D.roleta;
        if (!promos.length && !temPrimeiro && !temRoleta) return null;
        var linhas = promos.length + (temPrimeiro ? 1 : 0) + (temRoleta ? 1 : 0);
        return {
            nome: 'promocoes',
            ms: 3600 + linhas * 1100,
            desenhar: async function (tk) {
                var s = el('div', 'ap-slide ap-chat ap-promos');
                s.appendChild(el('p', 'ap-rotulo', 'Promoções e descontos'));
                var area = el('div', 'ap-chat-area');
                s.appendChild(area);
                palco.appendChild(s);
                if (!await falar(tk, area, 'Aqui você economiza 🏷️', 600)) return;

                var card = el('div', 'ap-ofertas');
                if (temPrimeiro) {
                    var a = el('div', 'ap-oferta ap-oferta-destaque');
                    a.appendChild(el('span', 'ap-oferta-ico', '🎁'));
                    var t = el('div', 'ap-oferta-txt');
                    t.appendChild(el('strong', '', D.descontoPrimeiro.charAt(0).toUpperCase() + D.descontoPrimeiro.slice(1)));
                    t.appendChild(el('small', '', 'Aplicado sozinho, sem cupom'));
                    a.appendChild(t);
                    card.appendChild(a);
                }
                promos.forEach(function (sv) {
                    var o = el('div', 'ap-oferta');
                    o.appendChild(el('span', 'ap-oferta-pct', '-' + sv.promo.pct + '%'));
                    var t = el('div', 'ap-oferta-txt');
                    t.appendChild(el('strong', '', sv.nome));
                    var pr = el('small', '');
                    if (sv.promo.de) pr.appendChild(el('s', '', sv.promo.de + ' '));
                    pr.appendChild(document.createTextNode('por ' + (sv.preco || '')));
                    t.appendChild(pr);
                    o.appendChild(t);
                    card.appendChild(o);
                });
                if (temRoleta) {
                    var r = el('div', 'ap-oferta');
                    r.appendChild(el('span', 'ap-oferta-ico', '🎡'));
                    var t2 = el('div', 'ap-oferta-txt');
                    t2.appendChild(el('strong', '', 'Descontos e serviços grátis na roleta'));
                    t2.appendChild(el('small', '', 'Veja o próximo slide'));
                    r.appendChild(t2);
                    card.appendChild(r);
                }
                Array.prototype.forEach.call(card.children, function (c, i) { c.style.animationDelay = (reduzir ? 0 : i * 140) + 'ms'; });
                if (tk !== token) return;
                bolhaBot(area, card);
            }
        };
    }

    function slideProvador() {
        var passos = [
            ['📸', 'Mande uma selfie', 'Uma foto do rosto, com boa luz.'],
            ['✂️', 'Escolha o estilo', 'Corte, cor, barba ou sobrancelha.'],
            ['✨', 'Veja o resultado', 'A IA mostra como você ficaria, antes de cortar.']
        ];
        return {
            nome: 'provador',
            ms: 9500,
            desenhar: async function (tk) {
                var s = el('div', 'ap-slide ap-chat ap-ia');
                s.appendChild(el('p', 'ap-rotulo', 'Provador de corte com IA'));
                var area = el('div', 'ap-chat-area');
                s.appendChild(area);
                palco.appendChild(s);
                if (!await falar(tk, area, 'Quer ver como fica antes de cortar? Aqui a IA gera a imagem para você 🪄', 700)) return;

                var lista = el('div', 'ap-passos');
                passos.forEach(function (p, i) {
                    var c = el('div', 'ap-passo');
                    c.style.animationDelay = (reduzir ? 0 : 150 + i * 450) + 'ms';
                    c.appendChild(el('span', 'ap-passo-ico', p[0]));
                    var t = el('div', 'ap-oferta-txt');
                    t.appendChild(el('strong', '', (i + 1) + '. ' + p[1]));
                    t.appendChild(el('small', '', p[2]));
                    c.appendChild(t);
                    lista.appendChild(c);
                });
                if (tk !== token) return;
                bolhaBot(area, lista);
                await esperar(2200);
                if (!await falar(tk, area, 'Sua foto não fica guardada. Para usar, é só ter este salão como favorito ⭐', 700)) return;
            }
        };
    }

    function slideRoleta() {
        var r = D.roleta;
        var fat = r.fatias && r.fatias.length ? r.fatias : [];
        return {
            nome: 'roleta',
            ms: 10000,
            desenhar: async function (tk) {
                var s = el('div', 'ap-slide ap-chat ap-rol');
                s.appendChild(el('p', 'ap-rotulo', 'Roleta de prêmios'));
                var area = el('div', 'ap-chat-area');
                s.appendChild(area);
                palco.appendChild(s);

                // roda desenhada com as fatias (visual; o sorteio de verdade é no servidor)
                var n = Math.max(fat.length, 4);
                var passoGraus = 360 / n, cores = [];
                for (var i = 0; i < n; i++) {
                    var vazia = fat[i] && !fat[i].premio;
                    var cor = vazia ? 'var(--t-card, #2a2d31)' : (i % 2 === 0 ? 'var(--t-acento, #ffc107)' : 'var(--t-acento-escuro, #c79100)');
                    cores.push(cor + ' ' + (i * passoGraus) + 'deg ' + ((i + 1) * passoGraus) + 'deg');
                }
                var caixa = el('div', 'ap-roda-caixa');
                var roda = el('div', 'ap-roda');
                roda.style.background = 'repeating-conic-gradient(from -1deg, rgba(0,0,0,.45) 0deg 2deg, transparent 2deg ' + passoGraus + 'deg), conic-gradient(' + cores.join(',') + ')';
                var miolo = el('span', 'ap-roda-miolo', '🎡');
                caixa.appendChild(el('span', 'ap-roda-seta'));
                caixa.appendChild(roda);
                caixa.appendChild(miolo);
                area.appendChild(caixa);

                if (!await falar(tk, area, 'Aqui tem roleta de prêmios 🎡', 700)) return;
                if (r.meta > 0 && !await falar(tk, area, 'A cada ' + r.meta + ' atendimentos concluídos você ganha um giro. É só ter o salão como favorito ⭐', 800)) return;
                var nomes = [];
                fat.forEach(function (f) { if (f.premio && nomes.indexOf(f.nome) < 0) nomes.push(f.nome); });
                if (nomes.length) {
                    var chips = el('div', 'ap-chips');
                    nomes.slice(0, 6).forEach(function (p) { chips.appendChild(el('span', 'ap-chip', p)); });
                    if (!await falar(tk, area, 'Os prêmios:', 600)) return;
                    if (tk !== token) return;
                    bolhaBot(area, chips);
                }
            }
        };
    }

    function botaoRede(r) {
        var a = el('a', 'ap-rede');
        a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.setAttribute('data-rede', r.chave || 'outra');
        if (r.icone) {
            var i = el('i', r.icone);
            i.setAttribute('aria-hidden', 'true');
            a.appendChild(i);
        }
        a.appendChild(el('span', '', r.rotulo));
        return a;
    }

    function slideFinal() {
        return {
            nome: 'final',
            ms: 0, // não avança sozinho
            desenhar: async function (tk) {
                var s = el('div', 'ap-slide ap-chat ap-final');
                if (D.salao.capa) s.appendChild(img(D.salao.capa, 'ap-fundo ap-fundo-borrado', ''));
                var area = el('div', 'ap-chat-area');
                s.appendChild(area);
                palco.appendChild(s);
                if (!await falar(tk, area, 'Foi um prazer te receber! Vamos marcar o seu horário?', 700)) return;

                var acoes = el('div', 'ap-acoes');
                var ag = el('a', 'ap-cta ap-cta-principal', 'Agendar agora');
                ag.href = D.urls.agendar;
                acoes.appendChild(ag);

                var redes = (D.redes || []).slice();
                var tem = function (k) { return redes.some(function (r) { return r.chave === k; }); };
                if (!tem('whatsapp') && D.urls.whatsapp) redes.unshift({ chave: 'whatsapp', icone: 'fa-brands fa-whatsapp', rotulo: 'WhatsApp', url: D.urls.whatsapp });
                if (!tem('google_maps') && D.urls.mapa) redes.push({ chave: 'google_maps', icone: 'fa-solid fa-location-dot', rotulo: 'Como chegar', url: D.urls.mapa });
                if (redes.length) {
                    acoes.appendChild(el('p', 'ap-redes-titulo', 'Fale com a gente e siga nas redes'));
                    var grade = el('div', 'ap-redes');
                    redes.forEach(function (r, i) {
                        var b = botaoRede(r);
                        b.style.animationDelay = (reduzir ? 0 : 120 + i * 90) + 'ms';
                        grade.appendChild(b);
                    });
                    acoes.appendChild(grade);
                }

                var rod = el('div', 'ap-rodape-acoes');
                var de = el('button', 'ap-cta ap-cta-leve', 'Ver de novo');
                de.type = 'button';
                de.addEventListener('click', function () { ir(0); });
                rod.appendChild(de);
                var fe = el('button', 'ap-cta ap-cta-leve', 'Fechar');
                fe.type = 'button';
                fe.addEventListener('click', fechar);
                rod.appendChild(fe);
                acoes.appendChild(rod);
                if (tk === token) { area.appendChild(acoes); }
            }
        };
    }

    function montarSlides() {
        var l = [slideIntro(), slideSobre()];
        (D.fotos || []).forEach(function (f, i, a) { l.push(slideFoto(f, i + 1, a.length)); });
        (D.profissionais || []).forEach(function (p, i, a) { l.push(slidePessoa(p, i + 1, a.length)); });
        if ((D.servicos || []).length) l.push(slideServicos());
        var promo = slidePromocoes();
        if (promo) l.push(promo);
        if (D.roleta) l.push(slideRoleta());
        if (D.provador) l.push(slideProvador());
        l.push(slideFinal());
        return l;
    }

    // ---------- controle ----------

    function limparTimer() { if (timer) { clearTimeout(timer); timer = null; } }

    function agendarAvanco(ms) {
        limparTimer();
        if (!ms) return;
        restante = ms; inicioMs = Date.now();
        if (!pausado) timer = setTimeout(function () { ir(atual + 1); }, restante);
    }

    function pintarBarras() {
        barras.innerHTML = '';
        slides.forEach(function (s, i) {
            var b = el('span', 'ap-barra');
            var f = el('i', '');
            if (i < atual) b.classList.add('feita');
            if (i === atual) {
                b.classList.add('ativa');
                if (s.ms) f.style.animationDuration = s.ms + 'ms';
                else b.classList.add('feita');
            }
            b.appendChild(f);
            barras.appendChild(b);
        });
        raiz.classList.toggle('ap-pausada', pausado);
    }

    function ir(i) {
        if (i < 0) i = 0;
        if (i >= slides.length) i = slides.length - 1;
        token++;
        var tk = token;
        atual = i;
        palco.innerHTML = '';
        raiz.classList.toggle('ap-ultimo', slides[i].nome === 'final');
        var s = slides[i];
        duracaoAtual = s.ms;
        pintarBarras();
        agendarAvanco(s.ms);
        var r = s.desenhar(tk);
        if (r && r.catch) r.catch(function () {});
    }

    function pausar() {
        if (pausado) return;
        pausado = true;
        if (timer) { clearTimeout(timer); timer = null; restante -= Date.now() - inicioMs; }
        if (raiz) raiz.classList.add('ap-pausada');
    }

    function retomar() {
        if (!pausado) return;
        pausado = false;
        if (raiz) raiz.classList.remove('ap-pausada');
        if (duracaoAtual && restante > 0) {
            inicioMs = Date.now();
            timer = setTimeout(function () { ir(atual + 1); }, restante);
        }
    }

    function teclado(e) {
        if (e.key === 'Escape') { fechar(); }
        else if (e.key === 'ArrowRight') { ir(atual + 1); }
        else if (e.key === 'ArrowLeft') { ir(atual - 1); }
        else if (e.key === ' ') { e.preventDefault(); pausado ? retomar() : pausar(); }
    }

    function abrir() {
        slides = montarSlides();
        raiz = el('div', 'ap-raiz');
        raiz.setAttribute('role', 'dialog');
        raiz.setAttribute('aria-modal', 'true');
        raiz.setAttribute('aria-label', 'Apresentação do ' + D.salao.nome);

        barras = el('div', 'ap-barras');
        palco = el('div', 'ap-palco');
        var fechaBtn = el('button', 'ap-fechar', '×');
        fechaBtn.type = 'button';
        fechaBtn.setAttribute('aria-label', 'Fechar apresentação');
        fechaBtn.addEventListener('click', fechar);

        var zonaVoltar = el('div', 'ap-zona ap-zona-voltar');
        var zonaAvancar = el('div', 'ap-zona ap-zona-avancar');

        raiz.appendChild(palco);
        raiz.appendChild(zonaVoltar);
        raiz.appendChild(zonaAvancar);
        raiz.appendChild(barras);
        raiz.appendChild(fechaBtn);
        document.body.appendChild(raiz);
        document.documentElement.classList.add('ap-aberta');

        // toque curto = voltar/avançar; segurar = pausar
        var segurou = false, tSegurar = null;
        function descer() { segurou = false; tSegurar = setTimeout(function () { segurou = true; pausar(); }, 260); }
        function subir(acao) { clearTimeout(tSegurar); if (segurou) { retomar(); } else { acao(); } }
        zonaVoltar.addEventListener('pointerdown', descer);
        zonaAvancar.addEventListener('pointerdown', descer);
        zonaVoltar.addEventListener('pointerup', function () { subir(function () { ir(atual - 1); }); });
        zonaAvancar.addEventListener('pointerup', function () { subir(function () { ir(atual + 1); }); });
        [zonaVoltar, zonaAvancar].forEach(function (z) {
            z.addEventListener('pointerleave', function () { clearTimeout(tSegurar); if (segurou) { segurou = false; retomar(); } });
            z.addEventListener('pointercancel', function () { clearTimeout(tSegurar); if (segurou) { segurou = false; retomar(); } });
        });

        document.addEventListener('keydown', teclado);
        document.addEventListener('visibilitychange', aoMudarAba);

        pausado = false;
        ir(0);
        fechaBtn.focus({ preventScroll: true });
    }

    function aoMudarAba() {
        if (!raiz) return;
        if (document.hidden) pausar(); else retomar();
    }

    function fechar() {
        token++;
        limparTimer();
        document.removeEventListener('keydown', teclado);
        document.removeEventListener('visibilitychange', aoMudarAba);
        if (raiz) { raiz.remove(); raiz = null; }
        document.documentElement.classList.remove('ap-aberta');
        pausado = false;
        botao.focus({ preventScroll: true });
    }

    botao.addEventListener('click', abrir);
})();
