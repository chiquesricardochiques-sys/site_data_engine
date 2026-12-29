// Roda no <head>, antes da tela aparecer: aplica as escolhas do cliente (cores, letra, animações) sem piscar.
(function () {
    try {
        var p = JSON.parse(localStorage.getItem('cr_prefs') || '{}') || {};
        var h = document.documentElement;
        var OK = '|areia_terracota|azul_noite|branco_azul|branco_roxo|ceu_claro|floresta|lavanda_noite|preto_branco|preto_dourado|preto_laranja|preto_rosa|preto_turquesa|preto_vermelho|rosa_branco|verde_branco|vinho_rose|';
        // Salão com estilo próprio (paleta diferente de "padrao") mantém o estilo dele.
        // A escolha do cliente vale na busca, no perfil e nos salões com paleta padrão.
        var sal = h.getAttribute('data-paleta') || '';
        var salaoPropria = sal !== '' && sal !== 'padrao';
        if (p.paleta && !salaoPropria && OK.indexOf('|' + p.paleta + '|') > -1) {
            h.setAttribute('data-paleta-salao', h.getAttribute('data-paleta') || '');
            h.setAttribute('data-paleta', p.paleta);
        }
        if (p.letra === 'grande' || p.letra === 'enorme') h.setAttribute('data-letra', p.letra);
        if (p.mov === 'reduzido') h.setAttribute('data-mov', 'reduzido');
    } catch (e) {}
})();
