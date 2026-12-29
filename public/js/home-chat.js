/* Home do salão em modo conversa.
   Abre mostrando as fotos do salão, faz a apresentação e depois deixa o cliente escolher o que ver.
   Usa só os dados que a home já tem (mesmo JSON da apresentação). Tudo entra por textContent. */
(function () {
    'use strict';

    var fonte = document.getElementById('apresentacao-dados');
    var pagina = document.querySelector('.client-home');
    if (!fonte || !pagina) return;

    var D;
    try { D = JSON.parse(fonte.textContent); } catch (e) { return; }
    if (!D || !D.salao) return;

    var CHAVE = 'cr_modo_home';
    var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var esperar = function (ms) { return new Promise(function (r) { setTimeout(r, reduzir ? 0 : ms); }); };
    var rodando = 0;
    var iniciou = false;
    var autoplay = null;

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
    function link(texto, href, classe, novaAba) {
        var a = el('a', classe, texto);
        a.href = href;
        if (novaAba) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
        return a;
    }

    // ---------- estrutura ----------

    var toggle = el('label', 'hc-toggle');
    var check = el('input'); check.type = 'checkbox';
    var tTxt = el('span', 'hc-toggle-txt', 'Conversar com o salão');
    var tDica = el('small', '', 'Veja o salão passo a passo, como num chat.');
    toggle.appendChild(check); toggle.appendChild(tTxt); toggle.appendChild(tDica);

    var chat = el('div', 'hc-chat');
    chat.hidden = true;
    var msgs = el('div', 'hc-msgs');
    msgs.setAttribute('aria-live', 'polite');
    var acoes = el('div', 'hc-acoes');
    chat.appendChild(msgs); chat.appendChild(acoes);

    pagina.insertBefore(chat, pagina.firstChild);
    pagina.insertBefore(toggle, pagina.firstChild);

    // ---------- mensagens ----------

    function rolar() {
        var fim = chat.getBoundingClientRect().bottom + window.pageYOffset - window.innerHeight + 110;
        window.scrollTo({ top: Math.max(0, fim), behavior: reduzir ? 'auto' : 'smooth' });
    }

    function avatar() {
        if (D.salao.logo) return img(D.salao.logo, 'hc-avatar', '');
        return el('span', 'hc-avatar hc-avatar-ini', (D.salao.nome || '?').charAt(0).toUpperCase());
    }

    function bolha(tipo, conteudo, larga) {
        var linha = el('div', 'hc-linha hc-linha-' + tipo);
        if (tipo === 'bot') linha.appendChild(avatar());
        var b = el('div', 'hc-bolha hc-' + tipo + (larga ? ' hc-larga' : ''));
        if (typeof conteudo === 'string') b.textContent = conteudo; else b.appendChild(conteudo);
        linha.appendChild(b);
        msgs.appendChild(linha);
        rolar();
        return linha;
    }

    async function bot(id, conteudo, larga, pausa) {
        if (id !== rodando) return false;
        var dig = el('div', 'hc-linha hc-linha-bot');
        dig.appendChild(avatar());
        var d = el('div', 'hc-bolha hc-bot hc-digitando');
        d.innerHTML = '<i></i><i></i><i></i>';
        dig.appendChild(d);
        msgs.appendChild(dig); rolar();
        await esperar(pausa || 480);
        dig.remove();
        if (id !== rodando) return false;
        bolha('bot', conteudo, larga);
        return true;
    }

    function limparAcoes() { acoes.innerHTML = ''; }

    function chip(rotulo, icone, classe) {
        var b = el('button', 'hc-chip' + (classe ? ' ' + classe : ''));
        b.type = 'button';
        b.appendChild(el('span', 'hc-chip-ico', icone));
        b.appendChild(el('span', '', rotulo));
        return b;
    }

    function escolher(opcoes) {
        return new Promise(function (resolve) {
            limparAcoes();
            var grade = el('div', 'hc-menu');
            opcoes.forEach(function (o) {
                o.el.addEventListener('click', function () { limparAcoes(); resolve(o.valor); });
                grade.appendChild(o.el);
            });
            acoes.appendChild(grade);
            rolar();
        });
    }

    function carrossel(itens, auto) {
        var faixa = el('div', 'hc-faixa');
        itens.forEach(function (i) { faixa.appendChild(i); });
        if (auto && itens.length > 1 && !reduzir) {
            var parado = false;
            ['touchstart', 'pointerdown', 'wheel'].forEach(function (ev) { faixa.addEventListener(ev, function () { parado = true; }, { passive: true }); });
            var n = 0;
            var t = setInterval(function () {
                if (!document.body.contains(faixa)) { clearInterval(t); return; }
                if (parado) { clearInterval(t); return; }
                n = (n + 1) % itens.length;
                faixa.scrollTo({ left: itens[n].offsetLeft - faixa.offsetLeft, behavior: 'smooth' });
            }, 2800);
            autoplay = t;
        }
        return faixa;
    }

    // ---------- blocos de conteúdo ----------

    function cartaoCapa() {
        var c = el('div', 'hc-capa');
        if (D.salao.capa) c.appendChild(img(D.salao.capa, 'hc-capa-img', D.salao.nome));
        var rod = el('div', 'hc-capa-rodape');
        rod.appendChild(el('strong', '', D.salao.nome));
        var sub = [D.salao.cidade, D.salao.nota ? '⭐ ' + D.salao.nota.media : ''].filter(Boolean).join(' · ');
        if (sub) rod.appendChild(el('small', '', sub));
        c.appendChild(rod);
        return c;
    }

    function itensGaleria() {
        return (D.fotos || []).map(function (f) {
            var c = el('figure', 'hc-foto');
            c.appendChild(img(f.url, '', f.descricao || 'Foto do salão'));
            if (f.descricao) c.appendChild(el('figcaption', '', f.descricao));
            return c;
        });
    }

    function cartaoInfo() {
        var c = el('div', 'hc-info');
        var onde = [D.salao.endereco, D.salao.cidade].filter(Boolean).join(' · ');
        if (onde) c.appendChild(el('p', '', '📍 ' + onde));
        if (D.salao.horario) c.appendChild(el('p', '', '🕘 ' + D.salao.horario));
        if (D.salao.nota) c.appendChild(el('p', '', '⭐ Nota ' + D.salao.nota.media + ' (' + D.salao.nota.total + (D.salao.nota.total === 1 ? ' avaliação)' : ' avaliações)')));
        return c.children.length ? c : null;
    }

    function precoHtml(sv) {
        var p = el('p', 'hc-preco');
        if (sv.promo && sv.promo.de) p.appendChild(el('s', '', sv.promo.de));
        p.appendChild(el('strong', '', sv.preco || ''));
        if (sv.duracao) p.appendChild(el('small', '', ' · ' + sv.duracao));
        return p;
    }

    function cartaoServico(sv) {
        var c = el('div', 'hc-card');
        var topo = el('div', 'hc-card-foto');
        if (sv.foto) topo.appendChild(img(sv.foto, '', sv.nome)); else topo.appendChild(el('span', 'hc-card-sem', '✂'));
        if (sv.promo) topo.appendChild(el('em', 'hc-selo', '-' + sv.promo.pct + '%'));
        c.appendChild(topo);
        c.appendChild(el('strong', 'hc-card-nome', sv.nome));
        if (sv.descricao) c.appendChild(el('small', 'hc-card-desc', sv.descricao));
        c.appendChild(precoHtml(sv));
        var href = D.urls.agendar + (sv.id ? '?servico_id=' + sv.id : '');
        c.appendChild(link('Agendar', href, 'hc-card-btn'));
        return c;
    }

    function cartaoPessoa(p) {
        var c = el('div', 'hc-card hc-card-pessoa');
        var topo = el('div', 'hc-card-foto hc-card-redonda');
        if (p.foto) topo.appendChild(img(p.foto, '', p.nome)); else topo.appendChild(el('span', 'hc-card-sem', (p.nome || '?').charAt(0).toUpperCase()));
        c.appendChild(topo);
        c.appendChild(el('strong', 'hc-card-nome', p.nome));
        if (p.especialidade) c.appendChild(el('small', 'hc-card-desc', p.especialidade));
        c.appendChild(link('Agendar com ' + p.nome.split(' ')[0], D.urls.agendar + (p.id ? '?profissional_id=' + p.id : ''), 'hc-card-btn'));
        return c;
    }

    function listaOfertas() {
        var l = el('div', 'hc-ofertas');
        function linha(ico, titulo, sub, destaque) {
            var o = el('div', 'hc-oferta' + (destaque ? ' hc-oferta-destaque' : ''));
            o.appendChild(el('span', 'hc-oferta-ico', ico));
            var t = el('div', 'hc-oferta-txt');
            t.appendChild(el('strong', '', titulo));
            if (sub) t.appendChild(el('small', '', sub));
            o.appendChild(t);
            l.appendChild(o);
        }
        if (D.descontoPrimeiro) linha('🎁', D.descontoPrimeiro.charAt(0).toUpperCase() + D.descontoPrimeiro.slice(1), 'Aplicado sozinho, sem cupom', true);
        (D.servicos || []).filter(function (s) { return s.promo; }).slice(0, 6).forEach(function (s) {
            linha('🏷️', s.nome + ' com ' + s.promo.pct + '% de desconto', (s.promo.de ? 'De ' + s.promo.de + ' por ' : 'Por ') + s.preco);
        });
        if (D.roleta) linha('🎡', 'Descontos e serviços grátis na roleta', 'Peça “Roleta de prêmios” no menu');
        return l.children.length ? l : null;
    }

    function cartaoStatus() {
        var c = el('div', 'hc-info');
        var p = D.proximo;
        c.appendChild(el('p', 'hc-info-titulo', 'Seu próximo horário'));
        c.appendChild(el('p', '', '📅 ' + p.data + (p.hora ? ' às ' + p.hora + (p.horaFim ? ' até ' + p.horaFim : '') : '')));
        if (p.profissional) c.appendChild(el('p', '', '✂️ Com ' + p.profissional));
        if (p.status) c.appendChild(el('p', '', '🔔 ' + p.status));
        return c;
    }

    function cartaoRoleta() {
        var r = D.roletaCliente;
        var c = el('div', 'hc-info');
        if (r && r.logado && r.favorito) {
            c.appendChild(el('p', 'hc-info-titulo', r.podeGirar ? 'Você tem ' + r.giros + (r.giros === 1 ? ' giro disponível!' : ' giros disponíveis!') : 'Faltam ' + r.faltam + ' atendimentos para o próximo giro'));
            var tr = el('div', 'hc-progresso');
            var f = el('i'); f.style.width = Math.min(100, r.pct) + '%';
            tr.appendChild(f); c.appendChild(tr);
            c.appendChild(el('p', 'hc-mini', r.progresso + ' de ' + r.meta + ' atendimentos concluídos'));
        } else {
            c.appendChild(el('p', '', 'A cada ' + (D.roleta ? D.roleta.meta : '') + ' atendimentos concluídos você ganha um giro.'));
            c.appendChild(el('p', 'hc-mini', r && r.logado ? 'Marque este salão como favorito ⭐ para girar.' : 'Entre na sua conta e marque o salão como favorito ⭐ para girar.'));
        }
        var nomes = [];
        ((D.roleta && D.roleta.fatias) || []).forEach(function (f) { if (f.premio && nomes.indexOf(f.nome) < 0) nomes.push(f.nome); });
        if (nomes.length) {
            var chips = el('div', 'hc-pills');
            nomes.slice(0, 6).forEach(function (n) { chips.appendChild(el('span', '', n)); });
            c.appendChild(chips);
        }
        return c;
    }

    function cartaoProvador() {
        var c = el('div', 'hc-info');
        [['📸', 'Mande uma selfie'], ['✂️', 'Escolha o estilo'], ['✨', 'Veja o resultado em segundos']].forEach(function (p, i) {
            c.appendChild(el('p', '', p[0] + ' ' + (i + 1) + '. ' + p[1]));
        });
        c.appendChild(el('p', 'hc-mini', 'A sua foto não fica guardada.'));
        return c;
    }

    function redesBotoes() {
        var lista = (D.redes || []).slice();
        var tem = function (k) { return lista.some(function (r) { return r.chave === k; }); };
        if (!tem('whatsapp') && D.urls.whatsapp) lista.unshift({ chave: 'whatsapp', icone: 'fa-brands fa-whatsapp', rotulo: 'WhatsApp', url: D.urls.whatsapp });
        if (!tem('google_maps') && D.urls.mapa) lista.push({ chave: 'google_maps', icone: 'fa-solid fa-location-dot', rotulo: 'Como chegar', url: D.urls.mapa });
        if (!lista.length) return null;
        var g = el('div', 'hc-redes');
        lista.forEach(function (r) {
            var a = link('', r.url, 'hc-rede', true);
            a.setAttribute('data-rede', r.chave || 'outra');
            if (r.icone) { var i = el('i', r.icone); i.setAttribute('aria-hidden', 'true'); a.appendChild(i); }
            a.appendChild(el('span', '', r.rotulo));
            g.appendChild(a);
        });
        return g;
    }

    // ---------- fluxo ----------

    var ROTULOS = { servicos: 'Serviços e preços', equipe: 'Nossa equipe', promos: 'Promoções e descontos', roleta: 'Roleta de prêmios', provador: 'Provador com IA', onde: 'Onde fica e horários', redes: 'Redes e contatos', apresentacao: 'Ver a apresentação', agendar: 'Agendar agora' };

    // o essencial primeiro; o resto fica em "Mais opções"
    function opcoesMenu(expandido) {
        var o = [{ valor: 'agendar', el: chip('Agendar agora', '📆', 'hc-chip-principal') }];
        if ((D.servicos || []).length) o.push({ valor: 'servicos', el: chip('Serviços e preços', '✂️') });
        if ((D.profissionais || []).length) o.push({ valor: 'equipe', el: chip('Nossa equipe', '👥') });
        if (!expandido) {
            o.push({ valor: 'mais', el: chip('Mais opções', '＋', 'hc-chip-mais') });
            return o;
        }
        if (listaOfertas()) o.push({ valor: 'promos', el: chip('Promoções e descontos', '🏷️') });
        o.push({ valor: 'status', el: chip(D.cliente.logado ? 'Meu horário' : 'Minha conta', '📅') });
        if (D.roleta) o.push({ valor: 'roleta', el: chip('Roleta de prêmios', '🎡') });
        if (D.provador) o.push({ valor: 'provador', el: chip('Provador com IA', '🪄') });
        o.push({ valor: 'onde', el: chip('Onde fica e horários', '📍') });
        if (redesBotoes()) o.push({ valor: 'redes', el: chip('Redes e contatos', '💬') });
        o.push({ valor: 'apresentacao', el: chip('Ver a apresentação', '▶️') });
        o.push({ valor: 'menos', el: chip('Mostrar menos', '－', 'hc-chip-mais') });
        return o;
    }

    async function responder(id, v) {
        if (v === 'servicos') {
            if (!await bot(id, 'Estes são os nossos serviços. Deslize para ver todos 👉')) return;
            bolha('bot', carrossel((D.servicos || []).map(cartaoServico)), true);
        } else if (v === 'equipe') {
            if (!await bot(id, 'Conheça quem vai cuidar de você 💈')) return;
            bolha('bot', carrossel((D.profissionais || []).map(cartaoPessoa)), true);
        } else if (v === 'promos') {
            if (!await bot(id, 'Aqui você economiza 🏷️')) return;
            bolha('bot', listaOfertas(), true);
        } else if (v === 'status') {
            if (!D.cliente.logado) {
                if (!await bot(id, 'Entre na sua conta para ver os seus horários, avaliar e usar prêmios.')) return;
                var c = el('div', 'hc-info');
                c.appendChild(link('Entrar na conta', D.urls.login, 'hc-cta'));
                bolha('bot', c);
            } else if (D.proximo) {
                if (!await bot(id, (D.cliente.nome ? D.cliente.nome + ', ' : '') + 'este é o seu próximo horário:')) return;
                var cs = cartaoStatus();
                cs.appendChild(link('Ver meus agendamentos', D.urls.meus, 'hc-cta hc-cta-leve'));
                bolha('bot', cs, true);
            } else {
                if (!await bot(id, (D.cliente.nome ? D.cliente.nome + ', ' : '') + 'você ainda não tem horário marcado. Vamos agendar?')) return;
                var ca = el('div', 'hc-info');
                ca.appendChild(link('Agendar agora', D.urls.agendar, 'hc-cta'));
                ca.appendChild(link('Ver meus agendamentos', D.urls.meus, 'hc-cta hc-cta-leve'));
                bolha('bot', ca);
            }
        } else if (v === 'roleta') {
            if (!await bot(id, 'Aqui tem roleta de prêmios 🎡')) return;
            var cr = cartaoRoleta();
            var rc = D.roletaCliente;
            if (rc && rc.logado && rc.favorito) cr.appendChild(link(rc.podeGirar ? 'Girar a roleta' : 'Abrir a roleta', D.urls.roleta, 'hc-cta'));
            bolha('bot', cr, true);
        } else if (v === 'provador') {
            if (!await bot(id, 'Quer ver como fica antes de cortar? A IA gera a imagem para você 🪄')) return;
            var cp = cartaoProvador();
            if (D.provadorEstado === 'liberado') cp.appendChild(link('Provar um corte agora', D.urls.provador, 'hc-cta'));
            else cp.appendChild(el('p', 'hc-mini', D.provadorEstado === 'deslogado' ? 'Entre na sua conta e marque o salão como favorito ⭐ para usar.' : 'Para usar, marque este salão como favorito ⭐.'));
            bolha('bot', cp, true);
        } else if (v === 'onde') {
            if (!await bot(id, 'É fácil chegar até nós 📍')) return;
            var ci = cartaoInfo() || el('div', 'hc-info');
            if (D.urls.mapa) ci.appendChild(link('Abrir no mapa', D.urls.mapa, 'hc-cta hc-cta-leve', true));
            bolha('bot', ci, true);
        } else if (v === 'redes') {
            if (!await bot(id, 'Fale com a gente e siga nas redes:')) return;
            bolha('bot', redesBotoes(), true);
        } else if (v === 'apresentacao') {
            var ap = document.getElementById('apAbrir');
            if (ap) ap.click();
            return;
        } else if (v === 'agendar') {
            if (!await bot(id, 'Boa! Vamos marcar o seu horário 📆')) return;
            window.location.href = D.urls.agendar;
            return;
        }
        if (id === rodando) await esperar(350);
    }

    async function menuLoop(id) {
        var expandido = false;
        while (id === rodando) {
            var v = await escolher(opcoesMenu(expandido));
            if (id !== rodando) return;
            if (v === 'mais' || v === 'menos') { expandido = v === 'mais'; continue; }
            var rot = Object.assign({}, ROTULOS, { status: D.cliente.logado ? 'Meu horário' : 'Minha conta' });
            bolha('eu', rot[v] || v);
            await responder(id, v);
            if (id !== rodando) return;
            if (v === 'agendar' || v === 'apresentacao') return;
            if (!await bot(id, 'Posso ajudar em mais alguma coisa?', false, 420)) return;
        }
    }

    function temPromoNoSalao() { return (D.servicos || []).some(function (x) { return x.promo; }) || !!D.descontoPrimeiro; }

    // próximo passo pensado para o momento do cliente
    async function proximoPasso(id) {
        var logado = D.cliente.logado;

        if (logado && D.proximo) {
            if (!await bot(id, 'Seu próximo horário já está marcado 👇', false, 500)) return false;
            var cs = cartaoStatus();
            cs.appendChild(link('Ver meus agendamentos', D.urls.meus, 'hc-cta hc-cta-leve'));
            bolha('bot', cs, true);
        } else if (logado) {
            if (!await bot(id, 'Que tal já deixar o seu horário marcado?', false, 500)) return false;
        } else {
            if (!await bot(id, 'Quer agendar? Leva menos de um minuto.', false, 500)) return false;
        }

        // uma oferta de cada vez, a melhor primeiro
        if (D.descontoPrimeiro && !(logado && D.proximo)) {
            if (!await bot(id, '🎁 ' + D.descontoPrimeiro.charAt(0).toUpperCase() + D.descontoPrimeiro.slice(1), false, 450)) return false;
        } else {
            var promo = (D.servicos || []).filter(function (x) { return x.promo; })[0];
            if (promo && !await bot(id, '🏷️ Hoje: ' + promo.nome + ' com ' + promo.promo.pct + '% de desconto', false, 450)) return false;
        }
        return true;
    }

    async function iniciar() {
        var id = ++rodando;
        msgs.innerHTML = ''; limparAcoes();

        // 1) imagens do salão: capa + galeria que passa sozinha
        if (D.salao.capa) bolha('bot', cartaoCapa(), true);
        var gal = itensGaleria();
        if (gal.length) {
            await esperar(500);
            if (id !== rodando) return;
            bolha('bot', carrossel(gal, true), true);
        }

        // 2) apresentação, em poucas mensagens
        var nome = D.cliente.nome;
        var abertura = (nome ? 'Oi, ' + nome + '! ' : 'Oi! ') + 'Seja bem-vindo(a) ao ' + D.salao.nome + ' 👋' + (D.salao.descricao ? '\n' + D.salao.descricao : '');
        if (!await bot(id, abertura, false, 700)) return;
        var info = cartaoInfo();
        if (info && !await bot(id, info, true, 500)) return;

        var extras = [];
        if ((D.servicos || []).some(function (x) { return x.promo; })) extras.push('🏷️ promoções');
        if (D.roleta) extras.push('🎡 roleta de prêmios');
        if (D.provador) extras.push('🪄 provador com IA');
        if (extras.length && !await bot(id, 'Por aqui também tem ' + extras.join(' · ') + '.', false, 450)) return;

        // 3) próximo passo conforme o cliente, e depois a escolha dele
        if (!await proximoPasso(id)) return;
        menuLoop(id);
    }

    // ---------- troca de modo ----------

    function aplicar(ligado, salvar) {
        check.checked = ligado;
        pagina.classList.toggle('hc-modo-chat', ligado);
        chat.hidden = !ligado;
        tTxt.textContent = ligado ? 'Voltar ao modo padrão' : 'Conversar com o salão';
        tDica.textContent = ligado ? 'Veja a tela completa do salão.' : 'Veja o salão passo a passo, como num chat.';
        if (salvar) { try { localStorage.setItem(CHAVE, ligado ? 'chat' : 'padrao'); } catch (e) {} }
        if (ligado) {
            if (!iniciou) { iniciou = true; iniciar(); }
        } else {
            rodando++; iniciou = false; limparAcoes();
            if (autoplay) { clearInterval(autoplay); autoplay = null; }
            window.scrollTo({ top: 0 });
        }
    }

    check.addEventListener('change', function () { aplicar(check.checked, true); });

    var salvo = 'padrao';
    try { salvo = localStorage.getItem(CHAVE) || 'padrao'; } catch (e) {}
    if (salvo === 'chat') aplicar(true, false);
})();
