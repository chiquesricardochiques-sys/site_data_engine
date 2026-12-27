// ---------- Redes sociais e contato (textos do salão) ----------

// Só http, https e mailto: nunca "javascript:" ou outro esquema digitado no cadastro.
function linkSeguro(url) {
    const v = String(url || '').trim();
    if (!v) return '';

    const m = v.match(/^([a-z][a-z0-9+.-]*):/i);
    if (m && !['http', 'https', 'mailto'].includes(m[1].toLowerCase())) return '';

    return v;
}

function comHttps(valor) {
    const v = String(valor || '').trim();
    if (!v) return '';
    return /^https?:\/\//i.test(v) ? v : `https://${v.replace(/^\/+/, '')}`;
}

function prepararRedes(textos) {
    const t = textos || {};
    const semArroba = v => String(v || '').trim().replace(/^@+/, '');
    const eUrl = v => /^https?:\/\//i.test(String(v || '').trim()) || /^(www\.|[\w-]+\.[a-z]{2,})/i.test(String(v || '').trim());

    const lista = [];

    function add(chave, rotulo, icone, href) {
        const url = linkSeguro(href);
        if (url) lista.push({ chave, rotulo, icone, url });
    }

    if (t.instagram) {
        add('instagram', 'Instagram', 'fa-brands fa-instagram',
            eUrl(t.instagram) ? comHttps(t.instagram)
                : `https://www.instagram.com/${encodeURIComponent(semArroba(t.instagram))}`);
    }

    if (t.facebook) {
        add('facebook', 'Facebook', 'fa-brands fa-facebook',
            eUrl(t.facebook) ? comHttps(t.facebook)
                : `https://www.facebook.com/${encodeURIComponent(semArroba(t.facebook))}`);
    }

    if (t.tiktok) {
        add('tiktok', 'TikTok', 'fa-brands fa-tiktok',
            eUrl(t.tiktok) ? comHttps(t.tiktok)
                : `https://www.tiktok.com/@${encodeURIComponent(semArroba(t.tiktok))}`);
    }

    if (t.youtube) {
        add('youtube', 'YouTube', 'fa-brands fa-youtube',
            eUrl(t.youtube) ? comHttps(t.youtube)
                : `https://www.youtube.com/@${encodeURIComponent(semArroba(t.youtube))}`);
    }

    if (t.site) add('site', 'Site', 'fa-solid fa-globe', comHttps(t.site));

    if (t.google_maps) {
        add('google_maps', 'Como chegar', 'fa-solid fa-location-dot',
            eUrl(t.google_maps) ? comHttps(t.google_maps)
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t.google_maps)}`);
    }

    const zap = String(t.whatsapp || '').replace(/\D/g, '');
    if (zap) add('whatsapp', 'WhatsApp', 'fa-brands fa-whatsapp', `https://wa.me/${zap}`);

    if (t.email && /^[^\s@]+@[^\s@]+$/.test(String(t.email).trim())) {
        add('email', 'E-mail', 'fa-solid fa-envelope', `mailto:${String(t.email).trim()}`);
    }

    return lista;
}

// Tudo que o salão cadastrou em "textos", pronto para a view.
// Chave vazia = campo some (a view só mostra o que existe).
function prepararInfoSalao(textos) {
    const t = textos || {};
    const limpo = v => String(v == null ? '' : v).trim();

    const info = {
        descricao: limpo(t.descricao),
        sobre: limpo(t.sobre),
        horario: limpo(t.horario_atendimento),
        politicaAgendamento: limpo(t.politica_agendamento),
        politicaCancelamento: limpo(t.politica_cancelamento),
        redes: prepararRedes(t)
    };

    info.temSobre = !!(info.descricao || info.sobre);
    info.temPoliticas = !!(info.politicaAgendamento || info.politicaCancelamento);
    info.tem = info.temSobre || !!info.horario || info.redes.length > 0 || info.temPoliticas;

    return info;
}

module.exports = { prepararRedes, prepararInfoSalao, linkSeguro, comHttps };
