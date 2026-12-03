/* Mapa de calor da Prisma: a zona escolhida destacada entre as vizinhas, com a cor do preço mediano.
   Limites oficiais da CAOP (DGT); preços do INE. O mesmo modelo serve a página (SVG) e o PDF. */
(function () {
  const cache = {};
  const json = url => cache[url] || (cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); }));
  const CLARO = [227, 232, 255], ESCURO = [47, 75, 255], SEM = [236, 238, 242];
  const cor = t => CLARO.map((c, i) => Math.round(c + (ESCURO[i] - c) * t));
  const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');

  function centroide(anel) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const f = anel[j][0] * anel[i][1] - anel[i][0] * anel[j][1];
      a += f; cx += (anel[j][0] + anel[i][0]) * f; cy += (anel[j][1] + anel[i][1]) * f;
    }
    return a ? [cx / (3 * a), cy / (3 * a)] : anel[0];
  }
  const areaAbs = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  const intersecta = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
  const ultimoValor = s => { if (!s) return null; for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return s[i]; return null; };

  async function construir(D, local) {
    const g = D.geo[local];
    const mediana = cod => ultimoValor(D.mediana[cod] && D.mediana[cod].total);
    const curto = n => n.replace(/^União das freguesias d[eoa]s? /, '');
    let formas = [], contorno = null, caixa, titulo;

    if (g.tipo === 'freguesia') {
      const conc = g.concelho, dico = conc.slice(3, 7);
      const m = await json(`data/mapa/f-${dico}.json`);
      const porDicofre = {};
      Object.keys(D.geo).forEach(c => { if (D.geo[c].tipo === 'freguesia' && D.geo[c].concelho === conc) porDicofre[c.slice(3)] = c; });
      formas = Object.entries(m.f).map(([dicofre, aneis]) => {
        const cod = porDicofre[dicofre];
        return {aneis, v: cod ? mediana(cod) : null, sel: cod === local, nome: cod ? curto(D.geo[cod].nome) : ''};
      });
      contorno = m.contorno; caixa = m.b;
      titulo = `${curto(g.nome)} no concelho de ${D.geo[conc].nome}`;
    } else {
      const todos = await json('data/mapa/concelhos.json');
      const dico = local.slice(3, 7), alvo = todos[dico];
      if (!alvo) return null;
      const porDico = {};
      Object.keys(D.geo).forEach(c => { if (D.geo[c].tipo === 'concelho') porDico[c.slice(3, 7)] = c; });
      const [x0, y0, x1, y1] = alvo.b, mx = Math.max(x1 - x0, y1 - y0) * 0.55;
      caixa = [x0 - mx, y0 - mx, x1 + mx, y1 + mx];
      formas = Object.entries(todos).filter(([d, c]) => c.g === alvo.g && intersecta(c.b, caixa)).map(([d, c]) => {
        const cod = porDico[d];
        return {aneis: c.p, v: cod ? mediana(cod) : null, sel: d === dico, nome: cod ? D.geo[cod].nome : ''};
      });
      titulo = `${g.nome} e concelhos vizinhos`;
      var rotulos = true;
    }

    // Enquadramento quadrado, com margem
    const w = caixa[2] - caixa[0], h = caixa[3] - caixa[1], lado = Math.max(w, h) * 1.08;
    const cx = (caixa[0] + caixa[2]) / 2, cy = (caixa[1] + caixa[3]) / 2;
    caixa = [cx - lado / 2, cy - lado / 2, cx + lado / 2, cy + lado / 2];

    const vals = formas.map(f => f.v).filter(v => v != null);
    const min = Math.min(...vals), max = Math.max(...vals);
    formas.forEach(f => { f.cor = f.v == null ? SEM : cor(max > min ? (f.v - min) / (max - min) : 1); });
    formas.sort((a, b) => a.sel - b.sel);  // a zona escolhida é desenhada por cima
    const sel = formas.find(f => f.sel);
    const maior = sel ? sel.aneis.reduce((a, b) => (areaAbs(b) > areaAbs(a) ? b : a)) : null;
    // Nomes dos concelhos, no ponto central da maior parte de cada um, só se ficar dentro do enquadramento
    const etiquetas = rotulos ? formas.map(f => {
      const m = f.aneis.reduce((a, b) => (areaAbs(b) > areaAbs(a) ? b : a));
      const c = centroide(m), dentro = c[0] > caixa[0] + (caixa[2] - caixa[0]) * .08 && c[0] < caixa[2] - (caixa[2] - caixa[0]) * .08 && c[1] > caixa[1] + (caixa[3] - caixa[1]) * .05 && c[1] < caixa[3] - (caixa[3] - caixa[1]) * .05;
      return dentro && !f.sel && f.nome ? {nome: f.nome, p: c} : null;
    }).filter(Boolean) : [];
    return {
      titulo, formas, contorno, caixa, etiquetas, pino: maior ? centroide(maior) : null, valorSel: sel ? sel.v : null,
      legenda: {min, max, de: CLARO, ate: ESCURO, rotulo: `Mediana €/m², todas as casas, 12 meses até ao ${D.trimestres[D.trimestres.length - 1]}`},
    };
  }

  function svg(M) {
    const [x0, y0, x1, y1] = M.caixa, S = 1000 / (x1 - x0);
    const P = ([x, y]) => `${((x - x0) * S).toFixed(1)},${((y1 - y) * S).toFixed(1)}`;
    const caminho = aneis => aneis.map(a => 'M' + a.map(P).join('L') + 'Z').join('');
    const partes = M.formas.map(f => `<path d="${caminho(f.aneis)}" fill="${hex(f.cor)}" stroke="${f.sel ? 'var(--tinta,#16213A)' : '#fff'}" stroke-width="${f.sel ? 7 : 2.5}" stroke-linejoin="round"><title>${f.nome}${f.v ? ': ' + Math.round(f.v).toLocaleString('pt-PT') + ' €/m²' : ''}</title></path>`);
    if (M.contorno) partes.push(`<path d="${caminho(M.contorno)}" fill="none" stroke="#16213A" stroke-width="3" stroke-linejoin="round" opacity=".55"/>`);
    (M.etiquetas || []).forEach(e => {
      const [ex, ey] = P(e.p).split(',');
      partes.push(`<text x="${ex}" y="${ey}" text-anchor="middle" font-size="30" font-weight="700" fill="#16213A" stroke="#fff" stroke-width="7" paint-order="stroke" stroke-linejoin="round" style="font-family:Archivo,system-ui,sans-serif;font-stretch:80%">${e.nome}</text>`);
    });
    if (M.pino) {
      const [px, py] = P(M.pino).split(',').map(Number);
      partes.push(`<g transform="translate(${px} ${py})"><path d="M0 0 C-14 -22 -26 -34 -26 -52 A26 26 0 1 1 26 -52 C26 -34 14 -22 0 0Z" fill="#FFB020" stroke="#16213A" stroke-width="5"/><circle cy="-52" r="9" fill="#16213A"/></g>`);
    }
    return `<svg viewBox="0 0 1000 1000" role="img" aria-label="${M.titulo}">${partes.join('')}</svg>`;
  }

  window.PrismaMapa = {construir, svg, hex};
})();
