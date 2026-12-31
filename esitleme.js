/* Ajandanın kendi deposu: kayıtlar cihazda (IndexedDB) durur, giriş yapılırsa Supabase üzerinden eşitlenir. */
(() => {
  const L = { g(k) { try { return JSON.parse(localStorage.getItem('aj27own:' + k)) } catch { return null } }, s(k, v) { try { v == null ? localStorage.removeItem('aj27own:' + k) : localStorage.setItem('aj27own:' + k, JSON.stringify(v)) } catch {} } };
  const temiz = u => String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
  const A = window.AJANDA_AYAR || {}, sabit = !!(A.url && A.key);
  const cfg = () => sabit ? { url: temiz(A.url), key: A.key.trim(), sabit } : { url: '', key: '', ...L.g('ayar'), sabit };
  let otu = L.g('oturum');

  /* cihaz deposu */
  const db = new Promise((ok, no) => { const q = indexedDB.open('ajanda-2027', 1); q.onupgradeneeded = () => { q.result.createObjectStore('sayfa'); q.result.createObjectStore('meta') }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) });
  db.catch(() => {});
  const is = async (st, mod, fn) => { const d = await db; return new Promise((ok, no) => { const t = d.transaction(st, mod), r = fn(t.objectStore(st)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error) }) };
  navigator.storage?.persist?.().catch(() => {});

  /* sunucu */
  const TR = { invalid_credentials: 'E-posta veya parola yanlış', email_not_confirmed: 'Önce e-postana gelen bağlantıyı onayla', weak_password: 'Parola çok zayıf, daha uzun bir parola seç', user_already_exists: 'Bu e-posta ile hesap var, giriş yap', signup_disabled: 'Yeni hesap açma kapalı', over_email_send_rate_limit: 'Çok fazla deneme oldu, biraz sonra tekrar dene' };
  async function kimlik(yol, govde, met = 'POST', tok) {
    const c = cfg(); if (!/^https?:\/\//.test(c.url) || !c.key) throw new Error('Proje adresini ve anahtarı yaz');
    let r; try { r = await fetch(c.url + '/auth/v1/' + yol, { method: met, headers: { apikey: c.key, 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: govde ? JSON.stringify(govde) : undefined }) } catch { throw new Error('Sunucuya ulaşılamadı. İnternetini ve proje adresini kontrol et') }
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(TR[j.error_code] || j.msg || j.message || 'Giriş yapılamadı'); e.st = r.status; throw e } return j;
  }
  const sakla = j => { otu = { a: j.access_token, r: j.refresh_token, b: Date.now() + (j.expires_in || 3600) * 1000, id: j.user.id, m: j.user.email }; L.s('oturum', otu) };
  let yen;
  const yenile = () => yen ||= kimlik('token?grant_type=refresh_token', { refresh_token: otu.r }).then(sakla, e => { if (e.st >= 400 && e.st < 500 && e.st != 429) { otu = null; L.s('oturum', null) } throw e }).finally(() => yen = null);
  async function api(yol, o = {}, tekrar) {
    if (!otu) throw new Error('Oturum yok'); if (otu.b < Date.now() + 60000) await yenile();
    const c = cfg(), r = await fetch(c.url + '/rest/v1/' + yol, { ...o, headers: { apikey: c.key, Authorization: 'Bearer ' + otu.a, 'Content-Type': 'application/json', ...o.headers } });
    if (r.status == 401 && !tekrar) { await yenile(); return api(yol, o, true) }
    if (!r.ok) throw new Error('Sunucu ' + r.status); return r;
  }
  const sayfa = () => location.origin + location.pathname;
  window.AJ_OWN = {
    config: cfg, setConfig(u, k) { if (!sabit) L.s('ayar', { url: temiz(u), key: String(k || '').trim() }) },
    linked: () => !!otu, mail: () => otu?.m || '',
    async all() { const d = await db; return new Promise((ok, no) => { const a = [], q = d.transaction('sayfa').objectStore('sayfa').openCursor(); q.onsuccess = () => { const c = q.result; if (c) { a.push([c.key, c.value]); c.continue() } else ok(a) }; q.onerror = () => no(q.error) }) },
    put: (k, v) => is('sayfa', 'readwrite', s => s.put(v, k)).catch(() => {}),
    async login(m, p, yeni) { if (!m || !p) throw new Error('E-posta ve parolayı yaz'); const j = await kimlik(yeni ? 'signup?redirect_to=' + encodeURIComponent(sayfa()) : 'token?grant_type=password', { email: m, password: p }); if (!j.access_token) return false; sakla(j); await is('meta', 'readwrite', s => s.delete('imlec')); return true },
    async logout() { const c = cfg(); try { await fetch(c.url + '/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: c.key, Authorization: 'Bearer ' + otu.a } }) } catch {} otu = null; L.s('oturum', null); await is('sayfa', 'readwrite', s => s.clear()).catch(() => {}); await is('meta', 'readwrite', s => s.clear()).catch(() => {}); try { for (const k of Object.keys(localStorage)) if (k.startsWith('aj27:')) localStorage.removeItem(k) } catch {} },
    /* son eşitlemeden beri değişen sayfalar; ok() çağrılınca imleç ilerler */
    async pull() {
      let im = await is('meta', 'readonly', s => s.get('imlec')), rows = [], son = im;
      for (let i = 0; ; i += 500) {
        const f = im ? '&updated_at=gt.' + encodeURIComponent(im) : '', j = await (await api(`ajanda?select=id,data,updated_at&id=neq._uygulama${f}&order=updated_at.asc,id.asc&limit=500&offset=${i}`)).json();
        rows.push(...j); if (j.length < 500) break;
      }
      if (rows.length) son = rows[rows.length - 1].updated_at;
      return { rows, ok: () => { if (son && son != im) is('meta', 'readwrite', s => s.put(son, 'imlec')).catch(() => {}) } };
    },
    /* ajandanın kendisi: herkese açık dosyalarda değil, kullanıcının kendi satırında durur */
    kayitli: () => is('meta', 'readonly', s => s.get('uygulama')),
    async indir() {
      const v = await this.kayitli().catch(() => null), b = await (await api('ajanda?select=s:data->surum&id=eq._uygulama')).json(); if (!b.length) return null;
      if (v && v.surum === b[0].s) return v;
      const [d] = await (await api('ajanda?select=data&id=eq._uygulama')).json(); await is('meta', 'readwrite', s => s.put(d.data, 'uygulama')).catch(() => {}); return d.data;
    },
    async yukle(html) { if (!html.includes('<!--ajanda-uygulama-->')) throw new Error('Bu dosya ajanda-uygulama.html değil'); const d = { html, surum: Date.now() }; await this.push('_uygulama', d); await is('meta', 'readwrite', s => s.put(d, 'uygulama')).catch(() => {}); return d },
    async acikMi() { try { const c = cfg(), r = await fetch(c.url + '/auth/v1/settings', { headers: { apikey: c.key } }); return r.ok && !(await r.json()).disable_signup } catch { return false } },
    sifirla: m => kimlik('recover?redirect_to=' + encodeURIComponent(sayfa()), { email: m }),
    async baglanti() { /* onay ve parola yenileme bağlantısından dönüş */
      const h = new URLSearchParams(location.hash.slice(1)); if (!h.get('access_token') && !h.get('error')) return null; history.replaceState(null, '', sayfa());
      if (h.get('error')) throw new Error('Bağlantının süresi dolmuş, yeniden iste'); const u = await kimlik('user', null, 'GET', h.get('access_token'));
      sakla({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: +h.get('expires_in'), user: u }); return h.get('type');
    },
    parola: p => kimlik('user', { password: p }, 'PUT', otu.a),
    push: (id, data) => api('ajanda?on_conflict=user_id,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify([{ user_id: otu.id, id, data }]) })
  };
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
