// Guarda as sessões em disco (1 arquivo por sessão) para o login
// sobreviver a reinício do servidor. Sem dependência extra.
// Os arquivos ficam em ./sessions (ou SESSION_DIR) e NÃO devem ir para o git.
const fs = require('fs');
const path = require('path');
const session = require('express-session');

const ID_VALIDO = /^[A-Za-z0-9_-]{16,128}$/;

class FileSessionStore extends session.Store {
    constructor({ dir, ttlMs, limpezaMs = 60 * 60 * 1000 }) {
        super();
        this.dir = dir;
        this.ttlMs = ttlMs;
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        this.limpar();
        this.timer = setInterval(() => this.limpar(), limpezaMs);
        this.timer.unref();
    }

    arquivo(sid) {
        if (!ID_VALIDO.test(sid)) return null; // impede ../ no nome
        return path.join(this.dir, sid + '.json');
    }

    expira(sess) {
        const e = sess && sess.cookie && sess.cookie.expires;
        return e ? new Date(e).getTime() : Date.now() + this.ttlMs;
    }

    get(sid, cb) {
        const f = this.arquivo(sid);
        if (!f) return cb(null, null);
        fs.readFile(f, 'utf8', (err, txt) => {
            if (err) return cb(err.code === 'ENOENT' ? null : err, null);
            try {
                const { sess, exp } = JSON.parse(txt);
                if (exp <= Date.now()) return this.destroy(sid, () => cb(null, null));
                cb(null, sess);
            } catch (e) {
                this.destroy(sid, () => cb(null, null));
            }
        });
    }

    set(sid, sess, cb = () => {}) {
        const f = this.arquivo(sid);
        if (!f) return cb(new Error('sid inválido'));
        const tmp = f + '.' + process.pid + '.tmp';
        const dados = JSON.stringify({ sess, exp: this.expira(sess) });
        fs.writeFile(tmp, dados, { mode: 0o600 }, (err) => {
            if (err) return cb(err);
            fs.rename(tmp, f, cb); // escrita atômica
        });
    }

    touch(sid, sess, cb = () => {}) {
        this.set(sid, sess, cb);
    }

    destroy(sid, cb = () => {}) {
        const f = this.arquivo(sid);
        if (!f) return cb();
        fs.unlink(f, (err) => cb(err && err.code !== 'ENOENT' ? err : null));
    }

    limpar() {
        fs.readdir(this.dir, (err, nomes) => {
            if (err) return;
            const agora = Date.now();
            for (const n of nomes) {
                const f = path.join(this.dir, n);
                if (n.endsWith('.tmp')) {
                    fs.stat(f, (e, st) => { if (!e && agora - st.mtimeMs > 60000) fs.unlink(f, () => {}); });
                    continue;
                }
                if (!n.endsWith('.json')) continue;
                fs.readFile(f, 'utf8', (e, txt) => {
                    if (e) return;
                    try { if (JSON.parse(txt).exp <= agora) fs.unlink(f, () => {}); }
                    catch { fs.unlink(f, () => {}); }
                });
            }
        });
    }
}

module.exports = FileSessionStore;
