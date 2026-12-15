(() => {
  window.DCLogic = class { constructor(p) { this.props = p || {}; this.state = {}; } setState(s) { Object.assign(this.state, typeof s === 'function' ? s(this.state) : s); } forceUpdate() {} };
  const sc = document.querySelector('script[data-dc-script]');
  let vals = {};
  if (sc) {
    try {
      const props = JSON.parse(sc.dataset.props || '{}');
      const C = new Function(sc.textContent + '\n;return Component;')();
      const c = new C(props);
      vals = c.renderVals();
    } catch (e) { console.log('ERR ' + e); }
  }
  const ev = (expr, scope) => { try { return new Function('__s', 'with(__s){return (' + expr + ')}')(scope); } catch (e) { return undefined; } };
  const strip = s => s.replace(/^\s*\{\{|\}\}\s*$/g, '');
  const one = s => /^\s*\{\{[\s\S]*?\}\}\s*$/.test(s) && (s.match(/\{\{/g) || []).length === 1;
  const show = v => (v == null || typeof v === 'function' || typeof v === 'boolean' || typeof v === 'object') ? '' : String(v);
  const interp = (str, scope) => one(str) ? ev(strip(str), scope) : str.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => show(ev(e, scope)));
  function walk(node, scope) {
    for (const ch of [...node.childNodes]) {
      if (ch.nodeType === 3) { if (ch.nodeValue.includes('{{')) { const v = interp(ch.nodeValue, scope); ch.nodeValue = typeof v === 'string' ? v : show(v); } continue; }
      if (ch.nodeType !== 1) continue;
      let tag = ch.tagName.toLowerCase();
      if (tag === 'template' && ch.dataset.sc) { tag = 'sc-' + ch.dataset.sc; const frag = ch.content; const holder = document.createElement('div'); holder.appendChild(frag); ch._kids = holder; }
      if (tag === 'script' || tag === 'style') continue;
      if (tag === 'sc-if') {
        const v = ev(strip(ch.getAttribute('value') || 'false'), scope);
        if (!v) { ch.remove(); continue; }
        const K = ch._kids || ch; walk(K, scope); ch.replaceWith(...K.childNodes); continue;
      }
      if (tag === 'sc-for') {
        const list = ev(strip(ch.getAttribute('list') || '[]'), scope) || [];
        const as = ch.getAttribute('as') || 'item';
        const out = [];
        (Array.isArray(list) ? list : []).forEach((item, i) => {
          const wrap = document.createElement('div');
          for (const t of (ch._kids || ch).childNodes) wrap.appendChild(t.cloneNode(true));
          const s2 = Object.create(scope); s2[as] = item; s2.index = i;
          walk(wrap, s2); out.push(...wrap.childNodes);
        });
        ch.replaceWith(...out); continue;
      }
      for (const a of [...ch.attributes]) if (a.value.includes('{{')) {
        const v = interp(a.value, scope);
        if (v == null || v === false || typeof v === 'function' || typeof v === 'object') ch.removeAttribute(a.name);
        else if (v === true) ch.setAttribute(a.name, ''); else ch.setAttribute(a.name, String(v));
      }
      walk(ch, scope);
    }
  }
  walk(document.body, vals);
})();
