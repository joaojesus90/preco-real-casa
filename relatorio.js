/* Relatório PDF da Prisma Capital Imóveis, gerado no próprio telemóvel.
   Desenho vetorial com jsPDF: texto nítido, ficheiro leve, sem servidor. */
(function () {
  const COR = {
    tinta: [22, 33, 58], prisma: [47, 75, 255], prismaClaro: [124, 140, 255], luz: [255, 176, 32],
    luzClara: [255, 236, 196], nevoa: [91, 101, 119], risco: [216, 221, 229], papel: [242, 244, 247],
    selo: [200, 16, 46], justo: [26, 127, 90],
  };
  const FONTES = ['cond', 'condsemi', 'regular', 'semi', 'wide'];
  let pronto = null;

  function carregarScript(src) {
    return new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => falha(new Error('Falhou ' + src));
      document.head.appendChild(s);
    });
  }
  async function binario(url) {
    const buf = await (await fetch(url)).arrayBuffer();
    let s = ''; const b = new Uint8Array(buf);
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return s;  // TTF em texto binário (o jsPDF reconhece o cabeçalho 00 01 00 00)
  }
  function preparar() {
    if (!pronto) {
      pronto = Promise.all([
        window.jspdf ? null : carregarScript('vendor/jspdf.umd.min.js'),
        Promise.all(FONTES.map(f => binario(`fonts/pdf/archivo-${f}.ttf`))),
      ]).then(([, fontes]) => fontes).catch(e => { pronto = null; throw e; });
    }
    return pronto;
  }

  async function gerar(M) {
    const fontes = await preparar();
    const doc = new window.jspdf.jsPDF({unit: 'mm', format: 'a4', compress: true});
    // Espaços não separáveis (milhares em pt-PT) passam a espaço normal, para o jsPDF medir e quebrar bem.
    const limpa = t => Array.isArray(t) ? t.map(limpa) : String(t).replace(/[\u00a0\u202f]/g, ' ');
    const textoOriginal = doc.text.bind(doc), dividirOriginal = doc.splitTextToSize.bind(doc), largOriginal = doc.getTextWidth.bind(doc);
    doc.text = (t, ...r) => textoOriginal(limpa(t), ...r);
    doc.splitTextToSize = (t, ...r) => dividirOriginal(limpa(t), ...r);
    doc.getTextWidth = t => largOriginal(limpa(t));
    FONTES.forEach((f, i) => { doc.addFileToVFS(`a-${f}.ttf`, fontes[i]); doc.addFont(`a-${f}.ttf`, f, 'normal'); });
    doc.setProperties({title: `Análise de preço: ${M.zona}`, author: 'Prisma Capital Imóveis', subject: 'Preço real das escrituras', creator: 'Prisma Capital Imóveis, Preço Real'});

    const L = 16, R = 194, W = R - L, FUNDO = 282;
    const fonte = (f, tam, cor = COR.tinta) => { doc.setFont(f, 'normal'); doc.setFontSize(tam); doc.setTextColor(...cor); };
    const preencher = c => doc.setFillColor(...c);
    const traco = (c, w = 0.25) => { doc.setDrawColor(...c); doc.setLineWidth(w); };
    const nf = new Intl.NumberFormat('pt-PT', {maximumFractionDigits: 0, useGrouping: 'always'});
    const n = v => nf.format(v).replace(/ | /g, ' ');
    const eur = v => n(v) + ' €';
    let y = 0;
    const espaco = h => { if (y + h > FUNDO) { rodape(); doc.addPage(); y = 18; } };

    function simbolo(x, yy, t) {
      const p = (px, py) => [x + px * t / 100, yy + py * t / 100];
      const poli = (pts, cor) => {
        preencher(cor);
        const [x0, y0] = p(...pts[0]);
        doc.lines(pts.slice(1).map((q, i) => { const a = p(...pts[i]), b = p(...q); return [b[0] - a[0], b[1] - a[1]]; }), x0, y0, [1, 1], 'F', true);
      };
      poli([[50, 6], [94, 44], [94, 94], [50, 94]], COR.tinta);
      poli([[50, 6], [6, 44], [6, 94], [50, 94]], COR.prisma);
      poli([[50, 58], [64, 94], [36, 94]], COR.luz);
    }
    function mapa(m, B) {
      const [x0, y0, x1, y1] = m.caixa, S = B.l / (x1 - x0);
      const P = ([x, yy]) => [B.x + (x - x0) * S, B.y + (y1 - yy) * S];
      preencher(COR.papel); doc.roundedRect(B.x, B.y, B.l, B.l, 3, 3, 'F');
      doc.saveGraphicsState();
      doc.roundedRect(B.x, B.y, B.l, B.l, 3, 3, null); doc.clip(); doc.discardPath();
      const poli = (anel, estilo) => {
        const pts = anel.map(P);
        doc.lines(pts.slice(1).map((q, i) => [q[0] - pts[i][0], q[1] - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], estilo, true);
      };
      m.formas.forEach(f => {
        preencher(f.cor);
        if (f.sel) traco(COR.tinta, 0.55); else traco([255, 255, 255], 0.18);
        f.aneis.forEach(a => poli(a, 'FD'));
      });
      if (m.contorno) { traco(COR.tinta, 0.25); m.contorno.forEach(a => poli(a, 'S')); }
      (m.etiquetas || []).forEach(e => { const [ex, ey] = P(e.p); fonte('condsemi', 5.6); doc.text(e.nome, ex, ey, {align: 'center'}); });
      if (m.pino) {
        const [px, py] = P(m.pino);
        preencher(COR.luz); traco(COR.tinta, 0.35);
        doc.triangle(px - 1.6, py - 3.2, px + 1.6, py - 3.2, px, py, 'FD');
        doc.circle(px, py - 4, 2.1, 'FD');
        preencher(COR.tinta); doc.circle(px, py - 4, 0.7, 'F');
      }
      doc.restoreGraphicsState();
      // Legenda
      const ly = B.y + B.l + 3.5, passos = 24, lw = B.l - 18;
      for (let i = 0; i < passos; i++) {
        const t = i / (passos - 1);
        preencher(m.legenda.de.map((c, k) => Math.round(c + (m.legenda.ate[k] - c) * t)));
        doc.rect(B.x + 9 + i * lw / passos, ly, lw / passos + 0.15, 1.8, 'F');
      }
      fonte('condsemi', 6.5); doc.text(n(m.legenda.min), B.x, ly + 1.6); doc.text(n(m.legenda.max), B.x + B.l, ly + 1.6, {align: 'right'});
      fonte('regular', 5.8, COR.nevoa);
      doc.text(doc.splitTextToSize('Mediana €/m² das escrituras (todas as casas). Limites: DGT, CAOP.', B.l), B.x, ly + 5);
    }
    function rodape() {
      const pag = doc.getNumberOfPages();
      fonte('regular', 7, COR.nevoa);
      doc.text('Fonte: INE, Estatísticas de Preços da Habitação ao nível local (escrituras, dados da Autoridade Tributária) e Inquérito à Avaliação Bancária na Habitação.', L, 289);
      doc.text(`Documento informativo, não substitui uma avaliação profissional. Página ${pag}.`, L, 292.5);
      fonte('semi', 7, COR.prisma);
      doc.textWithLink('Ver análise interativa', R, 292.5, {url: M.url, align: 'right'});
    }

    // Cabeçalho
    simbolo(L, 13, 14);
    fonte('cond', 25); doc.text('PRISMA', L + 17, 23.2);
    fonte('wide', 7.6); doc.text('Capital Imóveis', L + 17.4, 27.6);
    fonte('semi', 9.5); doc.text('Análise de preço', R, 20.5, {align: 'right'});
    fonte('regular', 8.5, COR.nevoa); doc.text(M.data, R, 25.5, {align: 'right'});
    traco(COR.risco, 0.3); doc.line(L, 33, R, 33);

    // Mapa no canto superior direito (quando existe)
    const MAPA = M.mapa ? {x: R - 56, y: 39, l: 56} : null;
    const WT = MAPA ? W - MAPA.l - 8 : W;
    if (MAPA) mapa(M.mapa, MAPA);

    // Local e pressupostos
    y = 45;
    fonte('cond', 26);
    const titulo = doc.splitTextToSize(M.zona, WT);
    doc.text(titulo, L, y); y += (titulo.length - 1) * 10 + 6.5;
    fonte('regular', 10, COR.nevoa);
    const sub = doc.splitTextToSize(M.pressupostos, WT);
    doc.text(sub, L, y); y += sub.length * 4.6 + 6;

    // Veredito
    if (M.ped) {
      fonte('regular', 10.5, COR.nevoa); doc.text('O preço pedido está', L, y); y += 20;
      const cor = M.dif > 5 ? COR.selo : M.dif < -5 ? COR.justo : COR.tinta;
      fonte('cond', 60, cor); doc.text(M.difTexto, L - 1, y);
      const larg = doc.getTextWidth(M.difTexto);
      fonte('semi', 12.5);
      const frase = doc.splitTextToSize(M.frase, WT - larg - 6);
      doc.text(frase, L + larg + 6, y - 13);
      y += 7;
    } else {
      fonte('regular', 11, COR.nevoa); doc.text(M.ref ? `Valor de referência para ${n(M.area)} m²` : 'Mediana das escrituras por m²', L, y); y += 22;
      fonte('cond', 66); const big = M.ref ? `${n(M.ref / 1000)} mil €` : `${n(M.v)} €/m²`; doc.text(big, L - 1, y);
      y += 6; fonte('semi', 11.5); const f = doc.splitTextToSize(M.frase, WT); doc.text(f, L, y); y += f.length * 5 + 4;
    }

    if (MAPA) y = Math.max(y, MAPA.y + MAPA.l + 11);
    // Três números
    const caixas = M.ped
      ? [['Valor de referência', eur(M.ref)], ['Preço pedido', eur(M.pedido)], ['Diferença', (M.pedido - M.ref > 0 ? '+' : M.pedido - M.ref < 0 ? '−' : '') + eur(Math.abs(M.pedido - M.ref))]]
      : [['Mediana por m²', n(M.v) + ' €/m²'], ['Área', M.area ? n(M.area) + ' m²' : 'não indicada'], ['Valor de referência', M.ref ? eur(M.ref) : 'indica a área']];
    const cw = (W - 8) / 3;
    caixas.forEach(([l, v], i) => {
      const x = L + i * (cw + 4);
      preencher(i === 0 ? COR.tinta : COR.papel); doc.roundedRect(x, y, cw, 17, 2.5, 2.5, 'F');
      fonte('regular', 8.5, i === 0 ? [200, 207, 222] : COR.nevoa); doc.text(l, x + 4, y + 5.8);
      fonte('cond', 16, i === 0 ? [255, 255, 255] : COR.tinta); doc.text(v, x + 4, y + 13.4);
    });
    y += 17 + 12;

    // A fita métrica
    espaco(40);
    const vals = [M.v, M.ped, M.q && M.q[0], M.q && M.q[2]].filter(Boolean);
    let lo = Math.min(...vals) * 0.82, hi = Math.max(...vals) * 1.1;
    const passo = hi - lo > 3000 ? 1000 : 500;
    lo = Math.floor(lo / passo) * passo; hi = Math.ceil(hi / passo) * passo;
    const X = v => L + (v - lo) / (hi - lo) * W;
    const ty = y + 8, th = 13;
    // marcador da mediana (por cima)
    fonte('cond', 12); doc.text(n(M.v), X(M.v), y - 2, {align: 'center'});
    fonte('regular', 7, COR.nevoa); doc.text(M.marcador, X(M.v), y + 1.5, {align: 'center'});
    preencher(COR.luz); doc.rect(L, ty, W, th, 'F');
    traco(COR.tinta, 0.35);
    for (let v = lo, k = 0; v <= hi + 1; v += passo / 5, k++) {
      const x = X(v), maior = k % 5 === 0;
      doc.line(x, ty, x, ty + (maior ? 5 : 2.8));
      if (maior && v > lo && v < hi) { fonte('condsemi', 7.5); doc.text(n(v), x, ty + 8.6, {align: 'center'}); }
    }
    if (M.q) { preencher(COR.tinta); doc.rect(X(M.q[0]), ty + th - 2.2, X(M.q[2]) - X(M.q[0]), 2.2, 'F'); }
    traco(COR.tinta, 0.8); doc.line(X(M.v), y + 3, X(M.v), ty + th);
    y = ty + th;
    if (M.ped) {
      preencher(COR.selo); doc.triangle(X(M.ped) - 2.2, y + 5, X(M.ped) + 2.2, y + 5, X(M.ped), y + 1.6, 'F');
      fonte('cond', 12, COR.selo); doc.text(n(M.ped), X(M.ped), y + 10.5, {align: 'center'});
      fonte('regular', 7, COR.nevoa); doc.text('pedido', X(M.ped), y + 13.8, {align: 'center'});
      y += 16;
    } else y += 5;
    if (M.q) {
      preencher(COR.luz); doc.rect(L, y + 1.2, 6, 2.2, 'F'); preencher(COR.tinta); doc.rect(L, y + 3.4, 6, 1.2, 'F');
      fonte('regular', 8.5, COR.nevoa);
      const leg = doc.splitTextToSize(`Metade das casas vendidas em ${M.concelho} em ${M.qPeriodo} custou entre ${n(M.q[0])} €/m² e ${n(M.q[2])} €/m² (novas e usadas). Valores na fita em €/m².`, W - 9);
      doc.text(leg, L + 9, y + 4); y += leg.length * 3.8 + 5;
    }
    M.notas.forEach(t => {
      fonte('regular', 8.5); const l = doc.splitTextToSize(t, W - 8);
      espaco(l.length * 3.8 + 6);
      preencher(COR.luzClara); doc.roundedRect(L, y, W, l.length * 3.8 + 4.5, 2, 2, 'F');
      doc.text(l, L + 4, y + 5); y += l.length * 3.8 + 6.5;
    });

    // Parte de baixo: valores à esquerda, evolução e notas à direita (uma só página, sempre que cabe)
    const linhasF = M.linhas.filter(([a]) => !/^Referência para/.test(a));
    const notasTxt = [
      'Medianas de escrituras reais (IMT e IMI da Autoridade Tributária), publicadas pelo INE: metade das casas foi vendida abaixo e metade acima.',
      'É o valor típico da zona, não o desta casa. Andar, vista, estado, garagem e exposição podem mudar o preço.',
      'O valor de escritura pode ficar abaixo do que foi realmente pago, sobretudo em compras sem crédito.',
      'O INE só publica valores com pelo menos 33 vendas. A área é a área bruta privativa da caderneta predial.',
    ];
    const pts = M.serie.map((v, i) => [i, v]).filter(p => p[1] != null);

    function factos(x, w, y0, medir) {
      let yy = y0;
      linhasF.forEach(([a, b, c]) => {
        fonte('regular', 7.3, COR.nevoa);
        const sub = doc.splitTextToSize(c, w * 0.62);
        const h = 7.8 + (sub.length - 1) * 2.9;
        if (!medir) {
          traco(COR.risco, 0.25); doc.line(x, yy, x + w, yy);
          fonte('regular', 9, COR.nevoa); doc.text(doc.splitTextToSize(a, w * 0.46), x, yy + 5.2);
          fonte('condsemi', 11); doc.text(b, x + w, yy + 5.2, {align: 'right'});
          fonte('regular', 7.3, COR.nevoa); doc.text(sub, x + w, yy + 8.6, {align: 'right'});
        }
        yy += h + 1.5;
      });
      return yy;
    }
    function evolucao(x, w, y0, medir) {
      if (pts.length < 2) return y0;
      const gh = 24, base = y0 + 9 + gh;
      if (medir) return base + 8;
      fonte('semi', 10.5); doc.text('Evolução nos últimos dois anos', x, y0 + 3);
      fonte('regular', 7.5, COR.nevoa); doc.text(`Mediana dos 12 meses anteriores, casas ${M.serieCasas}, €/m²`, x, y0 + 7);
      const vs = pts.map(p => p[1]), mn = Math.min(...vs), mx = Math.max(...vs), rg = mx - mn || 1;
      const gx = i => x + 1.5 + i * (w - 3) / (M.serie.length - 1), gyv = v => y0 + 12 + (1 - (v - mn) / rg) * (gh - 6);
      const area = pts.map(p => [gx(p[0]), gyv(p[1])]);
      const cam = [[area[0][0], base], ...area, [area[area.length - 1][0], base]];
      preencher(COR.luzClara);
      doc.lines(cam.slice(1).map((q, i) => [q[0] - cam[i][0], q[1] - cam[i][1]]), cam[0][0], cam[0][1], [1, 1], 'F', true);
      traco(COR.tinta, 0.7);
      for (let i = 1; i < area.length; i++) doc.line(area[i - 1][0], area[i - 1][1], area[i][0], area[i][1]);
      preencher(COR.luz); const u = area[area.length - 1]; doc.circle(u[0], u[1], 1.3, 'FD');
      fonte('condsemi', 8.5); doc.text(n(pts[0][1]), area[0][0], area[0][1] - 2.2);
      doc.text(n(pts[pts.length - 1][1]), u[0] - 2, u[1] - 1.2, {align: 'right'});
      fonte('regular', 7, COR.nevoa);
      const tri = s => s.replace(/(\d)\.º Trimestre de (\d{4})/, '$1.º trim. $2');
      doc.text(tri(M.trimestres[0]), x, base + 3.8); doc.text(tri(M.trimestres[M.trimestres.length - 1]), x + w, base + 3.8, {align: 'right'});
      return base + 8;
    }
    function comoLer(x, w, y0, medir) {
      fonte('regular', 7.3, COR.nevoa);
      const ls = notasTxt.map(t => doc.splitTextToSize(t, w - 3.5));
      let yy = y0 + 4.5;
      if (!medir) { fonte('semi', 9.5); doc.text('Como ler estes números', x, y0); fonte('regular', 7.3, COR.nevoa); }
      ls.forEach(l => { if (!medir) { doc.text('•', x, yy); doc.text(l, x + 3.5, yy); } yy += l.length * 3.1 + 1; });
      return yy;
    }

    y += 1;
    const wE = 94, xD = L + wE + 8, wD = R - xD;
    const altE = factos(L, wE, y, true), altD = comoLer(xD, wD, evolucao(xD, wD, y, true) + 2, true);
    if (Math.max(altE, altD) <= FUNDO) {
      factos(L, wE, y, false);
      comoLer(xD, wD, evolucao(xD, wD, y, false) + 2, false);
    } else {
      // Não cabe ao lado: segue em coluna única, com mudança de página quando é preciso
      espaco(altE - y); y = factos(L, W, y, false);
      espaco(44); y = evolucao(L, W, y + 4, false);
      espaco(30); comoLer(L, W, y + 2, false);
    }

    rodape();
    return doc.output('blob');
  }

  window.PrismaPDF = {preparar, gerar};
})();
