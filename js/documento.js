/* Modelos visuais do CV e da carta: HTML (ecrã e PDF) e Word (.docx), com o mesmo aspeto.

   Entrada: a lista de blocos [estilo, texto, extra] gerada em cv.js (só com factos verificados).
   Modelos:
   - moderno:   duas colunas; barra lateral escura com contactos, competências, línguas e certificações.
   - executivo: uma coluna, tipo de letra serifado, cabeçalho centrado; sóbrio (banca, consultoria, Big 4).
   - classico:  uma coluna, sem cor de fundo; o mais simples de ler por sistemas de recrutamento (ATS). */

export const MODELOS = {
  moderno: { nome: "Moderno", descricao: "Duas colunas com barra lateral escura: contactos, competências e línguas à esquerda, experiência à direita." },
  executivo: { nome: "Executivo", descricao: "Uma coluna, letra serifada e cabeçalho centrado. Sóbrio, para banca, consultoria e Big 4." },
  classico: { nome: "Clássico", descricao: "Uma coluna, sem fundos de cor. O mais fácil de ler pelos sistemas automáticos de recrutamento (ATS)." },
};
export const MODELO_PADRAO = "moderno";
export const modeloValido = (m) => (MODELOS[m] ? m : MODELO_PADRAO);

const COR = { tinta: "1F2937", acento: "16365C", acento2: "3E6E9E", suave: "5F6B7A", linha: "CBD3DE", lateral: "16365C", lateralTexto: "E8EEF5", lateralTitulo: "9CC0E6" };

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Agrupa os blocos: cabeçalho (nome, título, contactos) e secções com o respetivo conteúdo. */
export function estruturar(blocos) {
  const cab = { nome: "", titulo: "", contactos: [] };
  const seccoes = [];
  const soltos = []; // carta: blocos sem secção
  let atual = null;
  for (const b of blocos) {
    const [estilo, texto, x] = b;
    if (estilo === "nome") cab.nome = texto;
    else if (estilo === "titulo") cab.titulo = texto;
    else if (estilo === "contactos") cab.contactos = x ? x.itens : String(texto).split(" · ");
    else if (estilo === "seccao") { atual = { titulo: texto, blocos: [] }; seccoes.push(atual); }
    else if (atual) atual.blocos.push(b);
    else soltos.push(b);
  }
  const carta = blocos.some((b) => ["assunto", "assinatura", "data"].includes(b[0]));
  return { cab, seccoes, soltos, carta };
}

/** Secções que vão para a barra lateral no modelo moderno: competências, línguas, certificações. */
function separarLateral(seccoes) {
  const lateral = [], principal = [];
  for (const s of seccoes) {
    if (s.blocos.length && s.blocos.every((b) => b[0] === "linha" && b[2])) {
      for (const b of s.blocos) lateral.push({ titulo: b[2].rotulo, itens: b[2].itens || b[2].valor.split(/;\s+|,\s+(?![^()]*\))/).map((v) => v.trim()).filter(Boolean) });
    } else principal.push(s);
  }
  return { lateral, principal };
}

// ---------------------------------------------------------------- HTML

function htmlBlocos(lista) {
  const out = [];
  let ul = false;
  for (const [estilo, texto, x] of lista) {
    if (estilo === "ponto") { if (!ul) { out.push("<ul>"); ul = true; } out.push(`<li>${esc(texto)}</li>`); continue; }
    if (ul) { out.push("</ul>"); ul = false; }
    if (estilo === "entrada" && x) {
      out.push(`<div class="entrada"><div class="l1"><span class="cargo">${esc(x.cargo)}</span>${x.periodo ? `<span class="periodo">${esc(x.periodo)}</span>` : ""}</div>` +
        (x.org || x.local ? `<div class="l2">${x.org ? `<span class="org">${esc(x.org)}</span>` : ""}${x.org && x.local ? '<span class="sep"> · </span>' : ""}${x.local ? `<span class="local">${esc(x.local)}</span>` : ""}</div>` : "") + "</div>");
    } else if (estilo === "linha" && x) out.push(`<div class="linha"><b>${esc(x.rotulo)}:</b> ${esc(x.valor)}</div>`);
    else out.push(`<div class="${estilo}">${esc(texto)}</div>`);
  }
  if (ul) out.push("</ul>");
  return out.join("");
}

const htmlCab = (cab, { contactos = true } = {}) => `<header class="cab"><div class="nome">${esc(cab.nome)}</div>` +
  (cab.titulo ? `<div class="titulo">${esc(cab.titulo)}</div>` : "") +
  (contactos && cab.contactos.length ? `<div class="contactos">${cab.contactos.map((c) => `<span>${esc(c)}</span>`).join("")}</div>` : "") + "</header>";

const htmlSeccoes = (seccoes) => seccoes.map((s) => `<section><h2 class="seccao">${esc(s.titulo)}</h2>${htmlBlocos(s.blocos)}</section>`).join("");

export function htmlDocumento(blocos, modelo = MODELO_PADRAO) {
  modelo = modeloValido(modelo);
  const d = estruturar(blocos);
  if (modelo === "moderno" && !d.carta) {
    const { lateral, principal } = separarLateral(d.seccoes);
    const contactos = d.cab.contactos.length ? `<section><h2>Contactos</h2><ul class="lista">${d.cab.contactos.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></section>` : "";
    return `<div class="cvdoc m-moderno"><aside class="lateral"><div class="mono">${esc(iniciais(d.cab.nome))}</div>${contactos}` +
      lateral.map((s) => `<section><h2>${esc(s.titulo)}</h2><ul class="lista">${s.itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></section>`).join("") +
      `</aside><main class="principal">${htmlCab(d.cab, { contactos: false })}${htmlSeccoes(principal)}</main></div>`;
  }
  return `<div class="cvdoc m-${modelo}${d.carta ? " carta" : ""}">${htmlCab(d.cab)}${htmlBlocos(d.soltos)}${htmlSeccoes(d.seccoes)}</div>`;
}

function iniciais(nome) {
  const p = String(nome || "").trim().split(/\s+/).filter(Boolean);
  return ((p[0] || "")[0] || "") + ((p.length > 1 ? p[p.length - 1] : "")[0] || "");
}

/** CSS dos três modelos. A folha tem 794 px (A4 a 96 ppp); as margens estão dentro da folha. */
export const CSS_DOCUMENTO = `
.cvdoc{box-sizing:border-box;width:794px;min-height:1123px;background:#fff;color:#${COR.tinta};font-family:Calibri,Carlito,"Segoe UI",Arial,sans-serif;font-size:10.4pt;line-height:1.42;text-align:left;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cvdoc *{box-sizing:border-box}
.cvdoc h2{margin:0}.cvdoc ul{margin:3pt 0 0 0;padding:0 0 0 13pt}.cvdoc li{margin-bottom:2.5pt;padding-left:2pt}
.cvdoc .entrada{margin-top:8pt;break-inside:avoid}
.cvdoc .entrada .l1{display:flex;justify-content:space-between;gap:12pt;align-items:baseline}
.cvdoc .entrada .cargo{font-weight:700;font-size:10.8pt}
.cvdoc .entrada .periodo{color:#${COR.suave};font-size:9.2pt;white-space:nowrap}
.cvdoc .entrada .l2{font-size:9.8pt;margin-top:.5pt;color:#${COR.suave}}
.cvdoc .entrada .org{color:#${COR.acento2};font-weight:600}
.cvdoc .texto{margin:0 0 5pt;text-align:justify}
.cvdoc .linha{margin-bottom:3pt}.cvdoc .linha b{color:#${COR.acento}}
.cvdoc section{margin-top:12pt}

/* Clássico */
.cvdoc.m-classico{padding:52px 60px}
.m-classico .cab{padding-bottom:10pt;border-bottom:1.5pt solid #${COR.acento}}
.m-classico .nome{font-size:24pt;font-weight:700;color:#${COR.acento};line-height:1.1}
.m-classico .titulo{font-size:11.5pt;font-weight:600;margin-top:3pt}
.m-classico .contactos{color:#${COR.suave};font-size:9.3pt;margin-top:6pt}
.m-classico .contactos span+span:before{content:"|";margin:0 7pt;color:#${COR.linha}}
.m-classico .seccao{color:#${COR.acento};font-weight:700;font-size:10pt;letter-spacing:1.3pt;text-transform:uppercase;padding-bottom:2.5pt;border-bottom:.75pt solid #${COR.linha};margin-bottom:5pt}

/* Executivo */
.cvdoc.m-executivo{padding:54px 64px;font-family:Cambria,Georgia,"Times New Roman",serif;font-size:10.6pt}
.m-executivo .cab{text-align:center;padding-bottom:12pt;border-bottom:3pt double #${COR.acento}}
.m-executivo .nome{font-size:25pt;font-weight:700;letter-spacing:2.5pt;text-transform:uppercase;color:#${COR.acento}}
.m-executivo .titulo{font-size:12pt;font-style:italic;margin-top:4pt;color:#${COR.acento2}}
.m-executivo .contactos{font-size:9.4pt;color:#${COR.suave};margin-top:7pt;font-family:Calibri,Carlito,Arial,sans-serif}
.m-executivo .contactos span+span:before{content:"•";margin:0 8pt;color:#${COR.acento2}}
.m-executivo .seccao{font-variant:small-caps;font-size:13pt;letter-spacing:1.2pt;color:#${COR.acento};border-bottom:.75pt solid #${COR.acento};padding-bottom:2pt;margin-bottom:5pt}
.m-executivo .entrada .org{font-style:italic;color:#${COR.tinta};font-weight:400}
.m-executivo .entrada .periodo{font-style:italic}
.m-executivo li::marker{color:#${COR.acento2}}

/* Moderno */
.cvdoc.m-moderno{display:grid;grid-template-columns:250px 1fr;font-size:10.2pt}
.m-moderno .lateral{background:#${COR.lateral};color:#${COR.lateralTexto};padding:44px 26px 40px}
.m-moderno .mono{width:74px;height:74px;border-radius:50%;border:2px solid #${COR.lateralTitulo};display:flex;align-items:center;justify-content:center;font-size:22pt;font-weight:700;letter-spacing:1pt;color:#fff;margin:0 0 6pt}
.m-moderno .lateral section{margin-top:18pt}
.m-moderno .lateral h2{font-size:9pt;font-weight:700;letter-spacing:1.6pt;text-transform:uppercase;color:#${COR.lateralTitulo};padding-bottom:4pt;border-bottom:1px solid rgba(255,255,255,.18);margin-bottom:6pt}
.m-moderno .lista{list-style:none;padding:0;margin:0}
.m-moderno .lista li{padding:0;margin-bottom:4pt;font-size:9.6pt;word-break:break-word}
.m-moderno .principal{padding:44px 40px 40px 34px}
.m-moderno .cab{padding-bottom:12pt;border-bottom:1px solid #${COR.linha}}
.m-moderno .nome{font-size:27pt;font-weight:700;line-height:1.05;color:#${COR.acento}}
.m-moderno .titulo{font-size:11pt;font-weight:600;letter-spacing:1.8pt;text-transform:uppercase;color:#${COR.acento2};margin-top:6pt}
.m-moderno .seccao{display:flex;align-items:center;gap:8pt;font-size:10.5pt;font-weight:700;letter-spacing:1.4pt;text-transform:uppercase;color:#${COR.acento};margin-bottom:4pt}
.m-moderno .seccao:before{content:"";width:16pt;height:3pt;border-radius:2pt;background:#${COR.acento2}}
.m-moderno .entrada .periodo{background:#EEF3F9;color:#${COR.acento};border-radius:10pt;padding:1pt 7pt;font-size:8.6pt;font-weight:600}
.m-moderno li::marker{color:#${COR.acento2}}

/* Carta */
.cvdoc.carta .data{margin-top:22pt;color:#${COR.suave}}
.cvdoc.carta .destinatario{margin-top:10pt;font-weight:600}
.cvdoc.carta .assunto{margin:14pt 0 12pt;font-weight:700;color:#${COR.acento}}
.cvdoc.carta .texto{margin-bottom:9pt}
.cvdoc.carta .assinatura{margin-top:22pt;font-weight:600}
@media print{.cvdoc{width:auto;min-height:0}.cvdoc.m-moderno{min-height:296mm}}`;

// ---------------------------------------------------------------- Word

/** Word (.docx) no mesmo modelo. `lib` é a biblioteca docx (no browser, globalThis.docx). Devolve um Blob. */
export async function gerarDocx(blocos, modelo = MODELO_PADRAO, lib = globalThis.docx) {
  if (typeof modelo === "object" && modelo) { lib = modelo; modelo = MODELO_PADRAO; } // assinatura antiga: gerarDocx(blocos, lib)
  if (!lib) throw new Error("O gerador de Word não carregou (sem ligação?).");
  modelo = modeloValido(modelo);
  const { Document, Packer, Paragraph, TextRun, TabStopType, BorderStyle, AlignmentType, Table, TableRow, TableCell, WidthType, ShadingType, HeightRule, VerticalAlign, LevelFormat } = lib;
  const serif = modelo === "executivo";
  const FONTE = serif ? "Cambria" : "Calibri";
  const hp = (n) => Math.round(n * 2);
  const run = (text, o = {}) => new TextRun({ text, font: o.font || FONTE, size: hp(o.size || 10.4), bold: o.bold, italics: o.italics, color: o.color || COR.tinta,
    allCaps: o.caps, smallCaps: o.small, characterSpacing: o.esp });
  const d = estruturar(blocos);
  const moderno = modelo === "moderno" && !d.carta;
  const LARGURA_PAGINA = 11906, MARGEM = moderno ? 0 : 1080;
  const LARG_LATERAL = 3500, LARG_PRINCIPAL = LARGURA_PAGINA - LARG_LATERAL;
  const larguraTexto = moderno ? LARG_PRINCIPAL - 2 * 520 : LARGURA_PAGINA - 2 * MARGEM;

  const paragrafosBlocos = (lista) => {
    const out = [];
    for (const [e, texto, x] of lista) {
      if (e === "entrada" && x) {
        out.push(new Paragraph({ keepNext: true, spacing: { before: 150, after: 0 }, tabStops: [{ type: TabStopType.RIGHT, position: larguraTexto }],
          children: [run(x.cargo, { bold: true, size: 10.8 }), ...(x.periodo ? [run(`\t${x.periodo}`, { size: 9.2, color: moderno ? COR.acento : COR.suave, italics: serif, bold: moderno })] : [])] }));
        if (x.org || x.local) out.push(new Paragraph({ keepNext: true, spacing: { after: 40 }, children: [
          x.org ? run(x.org, { size: 9.8, bold: !serif, italics: serif, color: serif ? COR.tinta : COR.acento2 }) : null,
          x.org && x.local ? run(" · ", { size: 9.8, color: COR.suave }) : null, x.local ? run(x.local, { size: 9.8, color: COR.suave }) : null].filter(Boolean) }));
      } else if (e === "ponto") out.push(new Paragraph({ children: [run(texto)], numbering: { reference: "pontos", level: 0 }, spacing: { after: 40 } }));
      else if (e === "linha" && x) out.push(new Paragraph({ spacing: { after: 50 }, children: [run(`${x.rotulo}: `, { bold: true, color: COR.acento }), run(x.valor)] }));
      else if (e === "assunto") out.push(new Paragraph({ spacing: { before: 220, after: 180 }, children: [run(texto, { bold: true, color: COR.acento })] }));
      else if (e === "data") out.push(new Paragraph({ spacing: { before: 300 }, children: [run(texto, { color: COR.suave })] }));
      else if (e === "destinatario") out.push(new Paragraph({ spacing: { before: 160 }, children: [run(texto, { bold: true })] }));
      else if (e === "assinatura") out.push(new Paragraph({ spacing: { before: 320 }, children: [run(texto, { bold: true })] }));
      else out.push(new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { after: d.carta ? 160 : 100 }, children: [run(texto)] }));
    }
    return out;
  };
  const titulo = (t) => {
    if (moderno) return new Paragraph({ keepNext: true, spacing: { before: 280, after: 80 }, children: [run("▬  ", { color: COR.acento2, size: 9 }), run(t, { bold: true, caps: true, esp: 28, color: COR.acento, size: 10.5 })] });
    if (serif) return new Paragraph({ keepNext: true, spacing: { before: 280, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COR.acento, space: 2 } },
      children: [run(t, { small: true, size: 13, esp: 24, color: COR.acento })] });
    return new Paragraph({ keepNext: true, spacing: { before: 260, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COR.linha, space: 2 } },
      children: [run(t, { bold: true, caps: true, esp: 26, size: 10, color: COR.acento })] });
  };
  const seccoes = (lista) => lista.flatMap((s) => [titulo(s.titulo), ...paragrafosBlocos(s.blocos)]);
  const cabecalho = ({ contactos = true } = {}) => {
    const c = [];
    if (serif) {
      c.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [run(d.cab.nome, { bold: true, size: 25, caps: true, esp: 50, color: COR.acento })] }));
      if (d.cab.titulo) c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60 }, children: [run(d.cab.titulo, { italics: true, size: 12, color: COR.acento2 })] }));
      if (contactos && d.cab.contactos.length) c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 100, after: 120 }, border: { bottom: { style: BorderStyle.DOUBLE, size: 6, color: COR.acento, space: 8 } },
        children: d.cab.contactos.flatMap((t, i) => [i ? run("   •   ", { size: 9.4, color: COR.acento2, font: "Calibri" }) : null, run(t, { size: 9.4, color: COR.suave, font: "Calibri" })]).filter(Boolean) }));
      return c;
    }
    c.push(new Paragraph({ children: [run(d.cab.nome, { bold: true, size: moderno ? 27 : 24, color: COR.acento })] }));
    if (d.cab.titulo) c.push(new Paragraph({ spacing: { before: 60 }, children: [run(d.cab.titulo, moderno ? { bold: true, caps: true, esp: 36, size: 11, color: COR.acento2 } : { bold: true, size: 11.5 })] }));
    if (contactos && d.cab.contactos.length) c.push(new Paragraph({ spacing: { before: 100, after: 120 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: COR.acento, space: 6 } },
      children: d.cab.contactos.flatMap((t, i) => [i ? run("   |   ", { size: 9.3, color: COR.linha }) : null, run(t, { size: 9.3, color: COR.suave })]).filter(Boolean) }));
    else c.push(new Paragraph({ spacing: { after: 60 }, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: COR.linha, space: 8 } }, children: [] }));
    return c;
  };

  let filhos;
  if (moderno) {
    const { lateral, principal } = separarLateral(d.seccoes);
    const tl = (t) => new Paragraph({ spacing: { before: 320, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "3A5A80", space: 3 } },
      children: [run(t, { bold: true, caps: true, esp: 30, size: 9, color: COR.lateralTitulo })] });
    const li = (t) => new Paragraph({ spacing: { after: 70 }, children: [run(t, { size: 9.6, color: COR.lateralTexto })] });
    const colLateral = [
      new Paragraph({ spacing: { after: 60 }, children: [run(iniciais(d.cab.nome), { bold: true, size: 26, color: "FFFFFF", esp: 20 })] }),
      ...(d.cab.contactos.length ? [tl("Contactos"), ...d.cab.contactos.map(li)] : []),
      ...lateral.flatMap((s) => [tl(s.titulo), ...s.itens.map(li)]),
    ];
    const semBordas = { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } };
    filhos = [new Table({ width: { size: LARGURA_PAGINA, type: WidthType.DXA }, columnWidths: [LARG_LATERAL, LARG_PRINCIPAL], borders: { ...semBordas, insideHorizontal: semBordas.top, insideVertical: semBordas.top },
      rows: [new TableRow({ height: { value: 16700, rule: HeightRule.ATLEAST }, children: [
        new TableCell({ width: { size: LARG_LATERAL, type: WidthType.DXA }, shading: { type: ShadingType.CLEAR, color: "auto", fill: COR.lateral }, verticalAlign: VerticalAlign.TOP,
          margins: { top: 720, bottom: 600, left: 420, right: 380 }, borders: semBordas, children: colLateral }),
        new TableCell({ width: { size: LARG_PRINCIPAL, type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, margins: { top: 720, bottom: 600, left: 520, right: 520 }, borders: semBordas,
          children: [...cabecalho({ contactos: false }), ...seccoes(principal)] }),
      ] })] })];
  } else {
    filhos = [...cabecalho(), ...paragrafosBlocos(d.soltos), ...seccoes(d.seccoes)];
  }
  const numbering = { config: [{ reference: "pontos", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 300, hanging: 200 } }, run: { color: COR.acento2, font: FONTE } } }] }] };
  const doc = new Document({ numbering, styles: { default: { document: { run: { font: FONTE } } } },
    sections: [{ properties: { page: { size: { width: LARGURA_PAGINA, height: 16838 }, margin: moderno ? { top: 0, bottom: 0, left: 0, right: 0 } : { top: 960, bottom: 960, left: MARGEM, right: MARGEM } } }, children: filhos }] });
  return Packer.toBlob(doc);
}
