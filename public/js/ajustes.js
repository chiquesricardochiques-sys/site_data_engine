// Ajustes do cliente: cores do site, modo das telas, conforto (letra e movimento).
// Tudo fica guardado no aparelho (localStorage). O que vale antes da tela aparecer está no <head> (ajustes-boot).
(function () {
    'use strict';
    var CHAVE = 'cr_prefs';
    var H = document.documentElement;

    // [chave, nome, fundo, card, acento, texto]
    var PALETAS = [
        ['branco_azul', 'Branco e azul', '#f1f5fb', '#e9f0fa', '#1d4ed8', '#0f172a'],
        ['preto_dourado', 'Preto e dourado', '#0a0a09', '#1c1a15', '#d4af37', '#f6efdc'],
        ['rosa_branco', 'Rosa e branco', '#ffffff', '#fbdbe9', '#d81b78', '#3b1226'],
        ['branco_roxo', 'Branco e roxo', '#ffffff', '#e6dafe', '#7c3aed', '#21103d'],
        ['verde_branco', 'Verde e branco', '#ffffff', '#d5f2e1', '#15803d', '#0b2e1c'],
        ['preto_rosa', 'Preto e rosa', '#0b0709', '#231419', '#ff3d94', '#fbeaf2'],
        ['preto_branco', 'Preto e branco', '#000000', '#1a1a1a', '#ffffff', '#ffffff'],
        ['preto_vermelho', 'Preto e vermelho', '#0b0606', '#221111', '#ef4444', '#fdecec'],
        ['azul_noite', 'Azul noite', '#060b18', '#142038', '#38bdf8', '#e8f0ff'],
        ['vinho_rose', 'Vinho e rosé', '#12070b', '#2c121c', '#e8a0b4', '#fbe9ee'],
        ['floresta', 'Floresta', '#060d08', '#142418', '#a3e635', '#e9f7ec'],
        ['preto_laranja', 'Preto e laranja', '#0a0705', '#20150d', '#f97316', '#fff1e3'],
        ['lavanda_noite', 'Lavanda noite', '#0d0a1a', '#20193a', '#a78bfa', '#efeaff'],
        ['preto_turquesa', 'Preto e turquesa', '#050b0b', '#112525', '#2dd4bf', '#e6fbfa'],
        ['areia_terracota', 'Areia e terracota', '#faf5ee', '#f1e6d6', '#c2410c', '#3a2416'],
        ['ceu_claro', 'Céu claro', '#f0f9ff', '#e0f2fe', '#0284c7', '#082f49']
    ];

    function ler() { try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') || {}; } catch (e) { return {}; } }
    function gravar(p) { try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch (e) {} }
    function modo(chave) { try { return localStorage.getItem(chave) === 'chat' ? 'chat' : 'padrao'; } catch (e) { return 'padrao'; } }
    function gravarModo(chave, v) { try { localStorage.setItem(chave, v); } catch (e) {} }

    function el(tag, classe, texto) { var e = document.createElement(tag); if (classe) e.className = classe; if (texto != null) e.textContent = texto; return e; }

    // ---------- aplicar na tela ----------
    // o salão tem estilo próprio? (paleta dele diferente de "padrao")
    function salaoPropria() {
        var o = H.hasAttribute('data-paleta-salao') ? H.getAttribute('data-paleta-salao') : (H.getAttribute('data-paleta') || '');
        return o !== '' && o !== 'padrao';
    }
    function aplicarPaleta(chave) {
        if (salaoPropria()) return;     // não sobrepõe o estilo do salão
        if (chave) {
            if (!H.hasAttribute('data-paleta-salao')) H.setAttribute('data-paleta-salao', H.getAttribute('data-paleta') || '');
            H.setAttribute('data-paleta', chave);
        } else if (H.hasAttribute('data-paleta-salao')) {
            var orig = H.getAttribute('data-paleta-salao');
            if (orig) H.setAttribute('data-paleta', orig); else H.removeAttribute('data-paleta');
            H.removeAttribute('data-paleta-salao');
        }
    }
    function aplicarLetra(v) { if (v === 'grande' || v === 'enorme') H.setAttribute('data-letra', v); else H.removeAttribute('data-letra'); }
    function aplicarMov(v) { if (v === 'reduzido') H.setAttribute('data-mov', 'reduzido'); else H.removeAttribute('data-mov'); }

    // ---------- janela ----------
    var fundo, folha, fechar, ultimoFoco, abertoCom = null;

    function seg(opcoes, atual, aoMudar) {
        var box = el('div', 'aj-seg'); box.setAttribute('role', 'radiogroup');
        opcoes.forEach(function (o) {
            var b = el('button', 'aj-seg-b', o[1]); b.type = 'button'; b.setAttribute('role', 'radio');
            b.setAttribute('aria-checked', String(o[0] === atual));
            b.addEventListener('click', function () {
                Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-checked', 'false'); });
                b.setAttribute('aria-checked', 'true');
                aoMudar(o[0]);
            });
            box.appendChild(b);
        });
        return box;
    }

    function secao(titulo, dica) {
        var s = el('section', 'aj-sec');
        s.appendChild(el('h3', 'aj-tit', titulo));
        if (dica) s.appendChild(el('p', 'aj-dica', dica));
        return s;
    }

    function montar() {
        fundo = el('div', 'aj-fundo'); fundo.hidden = true;
        folha = el('section', 'aj-folha'); folha.hidden = true;
        folha.setAttribute('role', 'dialog'); folha.setAttribute('aria-modal', 'true'); folha.setAttribute('aria-labelledby', 'ajTitulo');

        var topo = el('div', 'aj-topo');
        var t = el('h2', 'aj-titulo', 'Ajustes'); t.id = 'ajTitulo';
        fechar = el('button', 'aj-fechar', '✕'); fechar.type = 'button'; fechar.setAttribute('aria-label', 'Fechar ajustes');
        topo.appendChild(t); topo.appendChild(fechar);
        folha.appendChild(topo);

        var corpo = el('div', 'aj-corpo');
        var prefs = ler();

        // cores
        var propria = salaoPropria();
        var sc = secao('Cores do site', propria
            ? 'Este salão tem estilo próprio, então aqui ele mantém as cores dele. Sua escolha vale na busca, no perfil e nos salões com visual padrão.'
            : 'Só muda aqui no seu aparelho. O salão continua com as cores dele para os outros clientes.');
        var grade = el('div', 'aj-paletas');
        function botaoPaleta(chave, nome, f, c, a, tx) {
            var b = el('button', 'aj-pal'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.chave = chave;
            var prev = el('span', 'aj-prev');
            if (chave) {
                prev.style.background = f;
                var barra = el('i', 'aj-prev-card'); barra.style.background = c;
                var l1 = el('i', 'aj-prev-linha'); l1.style.background = tx;
                var dot = el('i', 'aj-prev-ponto'); dot.style.background = a;
                prev.appendChild(barra); prev.appendChild(l1); prev.appendChild(dot);
            } else { prev.classList.add('aj-prev-salao'); prev.textContent = 'Salão'; }
            b.appendChild(prev);
            b.appendChild(el('span', 'aj-pal-nome', nome));
            b.addEventListener('click', function () {
                var p = ler(); if (chave) p.paleta = chave; else delete p.paleta; gravar(p);
                aplicarPaleta(chave); marcar();
            });
            grade.appendChild(b);
        }
        botaoPaleta('', 'Padrão do salão');
        PALETAS.forEach(function (p) { botaoPaleta(p[0], p[1], p[2], p[3], p[4], p[5]); });
        function marcar() {
            var atual = ler().paleta || '';
            Array.prototype.forEach.call(grade.children, function (b) { b.setAttribute('aria-checked', String(b.dataset.chave === atual)); });
        }
        marcar();
        sc.appendChild(grade);
        corpo.appendChild(sc);

        // modos
        var sm = secao('Como você prefere ver', 'Escolha uma vez e o site lembra.');
        var l1 = el('div', 'aj-linha'); l1.appendChild(el('span', 'aj-rot', 'Tela do salão'));
        l1.appendChild(seg([['padrao', 'Padrão'], ['chat', 'Conversa']], modo('cr_modo_home'), function (v) { gravarModo('cr_modo_home', v); }));
        var l2 = el('div', 'aj-linha'); l2.appendChild(el('span', 'aj-rot', 'Agendamento'));
        l2.appendChild(seg([['padrao', 'Padrão'], ['chat', 'Conversa']], modo('cr_modo_agendar'), function (v) { gravarModo('cr_modo_agendar', v); }));
        sm.appendChild(l1); sm.appendChild(l2);
        corpo.appendChild(sm);

        // conforto
        var sf = secao('Conforto');
        var l3 = el('div', 'aj-linha'); l3.appendChild(el('span', 'aj-rot', 'Tamanho da letra'));
        l3.appendChild(seg([['normal', 'Normal'], ['grande', 'Grande'], ['enorme', 'Maior']], prefs.letra || 'normal', function (v) {
            var p = ler(); if (v === 'normal') delete p.letra; else p.letra = v; gravar(p); aplicarLetra(v);
        }));
        var l4 = el('div', 'aj-linha'); l4.appendChild(el('span', 'aj-rot', 'Animações'));
        l4.appendChild(seg([['normal', 'Normais'], ['reduzido', 'Reduzidas']], prefs.mov || 'normal', function (v) {
            var p = ler(); if (v === 'normal') delete p.mov; else p.mov = v; gravar(p); aplicarMov(v);
        }));
        sf.appendChild(l3); sf.appendChild(l4);
        corpo.appendChild(sf);

        var rest = el('button', 'aj-restaurar', 'Voltar tudo ao padrão'); rest.type = 'button';
        rest.addEventListener('click', function () {
            try { localStorage.removeItem(CHAVE); localStorage.removeItem('cr_modo_home'); localStorage.removeItem('cr_modo_agendar'); } catch (e) {}
            aplicarPaleta(''); aplicarLetra(''); aplicarMov('');
            fechar_(true); abrir(true);
        });
        corpo.appendChild(rest);
        folha.appendChild(corpo);

        document.body.appendChild(fundo); document.body.appendChild(folha);
        fundo.addEventListener('click', function () { fechar_(); });
        fechar.addEventListener('click', function () { fechar_(); });
        document.addEventListener('keydown', function (e) {
            if (folha.hidden) return;
            if (e.key === 'Escape') { fechar_(); return; }
            if (e.key === 'Tab') { // mantém o foco dentro da janela
                var f = folha.querySelectorAll('button'); if (!f.length) return;
                var a = f[0], z = f[f.length - 1];
                if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
                else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
            }
        });
    }

    function abrir(semFoco) {
        if (folha) { folha.remove(); fundo.remove(); folha = null; }   // remonta para refletir o estado atual
        montar();
        ultimoFoco = document.activeElement;
        abertoCom = { home: modo('cr_modo_home'), ag: modo('cr_modo_agendar') };
        fundo.hidden = false; folha.hidden = false;
        document.body.classList.add('aj-aberto');
        requestAnimationFrame(function () { fundo.classList.add('on'); folha.classList.add('on'); });
        if (!semFoco) fechar.focus();
    }

    function fechar_(manter) {
        if (!folha) return;
        fundo.classList.remove('on'); folha.classList.remove('on');
        document.body.classList.remove('aj-aberto');
        var f = folha, b = fundo;
        setTimeout(function () { f.hidden = true; b.hidden = true; }, 260);
        if (manter) return;
        if (ultimoFoco && ultimoFoco.focus) { try { ultimoFoco.focus(); } catch (e) {} }
        // se mudou o modo da tela em que está, recarrega para valer na hora
        var caminho = location.pathname.replace(/\/+$/, '');
        var mudouHome = abertoCom && abertoCom.home !== modo('cr_modo_home') && (caminho === '' || caminho === '/client' || caminho === '/client/home');
        var mudouAg = abertoCom && abertoCom.ag !== modo('cr_modo_agendar') && caminho === '/client/schedule';
        if (mudouHome || mudouAg) location.reload();
    }

    document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('[data-abrir-ajustes]');
        if (!a) return;
        e.preventDefault(); abrir();
    });
    window.crAbrirAjustes = abrir;
})();
