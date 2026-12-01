/* Outras formas de juntar vagas (além do Gmail e do Jooble) e preenchimento de formulários.

   - Marcador "Guardar na Emprego": no site de uma vaga, lê só a página aberta, quando o utilizador
     carrega nele, e abre a app com os dados para confirmar. Não percorre sites nem corre sozinho.
   - Partilhar (telemóvel): a app instalada aparece no menu "Partilhar" (Android).
   - Colar: um link, o texto partilhado por outra app, o anúncio inteiro ou células do Excel.
   - Ficheiro CSV: folhas próprias e a exportação de dados do LinkedIn (vagas guardadas e candidaturas).
   - Marcador "Preencher candidatura": preenche os campos habituais do formulário de candidatura
     no site da empresa com os dados do perfil validado. Não anexa ficheiros nem submete, e não corre
     no LinkedIn nem no Indeed, cujas regras proíbem automação. */
import * as dados from "./dados.js";
import { chaveNormalizada, fontePorLink, linkCanonico } from "./parsers.js";
import { paisDe } from "./paises.js";
import { anosExperiencia } from "./perfil.js";
import { guardarVaga } from "./recolha.js";
import { hojeISO, normalizar, somarDias } from "./texto.js";
import { CANDIDATADO, DESCARTADA, ENTREVISTA, OFERTA, POR_CANDIDATAR, REJEITADO } from "./tracker.js";

/** Acima deste tamanho, o texto é tratado como a descrição completa do anúncio. */
const MIN_COMPLETA = 600;

// ---------------------------------------------------------------- HTML e JSON-LD (schema.org JobPosting)

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", euro: "€", bull: "•" };

/** HTML simples -> texto com parágrafos e listas. */
export function htmlParaTexto(html) {
  return String(html || "")
    .replace(/<\s*(br|\/p|\/div|\/h\d|\/li|\/ul|\/ol|\/tr)\b[^>]*>/gi, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] === "#") { const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
      return ENTIDADES[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

const tipoInclui = (o, tipo) => o && (Array.isArray(o["@type"]) ? o["@type"] : [o["@type"]]).some((t) => String(t || "").toLowerCase() === tipo);

/** Procura um JobPosting num bloco JSON-LD (objeto, lista ou @graph). */
export function encontrarJobPosting(json) {
  const fila = [json];
  while (fila.length) {
    const o = fila.shift();
    if (!o || typeof o !== "object") continue;
    if (Array.isArray(o)) { fila.push(...o); continue; }
    if (tipoInclui(o, "jobposting")) return o;
    if (o["@graph"]) fila.push(o["@graph"]);
  }
  return null;
}

const nomeDe = (x) => (x == null ? "" : typeof x === "string" ? x : x.name || "");

function localDe(jp) {
  const locais = Array.isArray(jp.jobLocation) ? jp.jobLocation : jp.jobLocation ? [jp.jobLocation] : [];
  const partes = locais.map((l) => {
    const a = (l && l.address) || l || {};
    if (typeof a === "string") return a;
    return [a.addressLocality, a.addressRegion !== a.addressLocality ? a.addressRegion : null, nomeDe(a.addressCountry)].filter(Boolean).join(", ");
  }).filter(Boolean);
  const remoto = String(jp.jobLocationType || "").toUpperCase().includes("TELECOMMUTE");
  return [partes[0] || "", remoto ? "Remoto" : ""].filter(Boolean).join(" · ") || (remoto ? "Remoto" : "");
}

/** JobPosting (schema.org) -> campos da vaga. */
export function deJobPosting(jp) {
  const descricao = htmlParaTexto(jp.description || "");
  return {
    cargo: htmlParaTexto(jp.title || "").replace(/\s+/g, " "),
    empresa: nomeDe(jp.hiringOrganization).trim(),
    localizacao: localDe(jp),
    link: typeof jp.url === "string" ? jp.url : "",
    descricao,
    // O JSON-LD traz o anúncio inteiro: basta não ser um resumo curto.
    descricao_completa: descricao.length >= 200,
    data_publicacao: /^\d{4}-\d{2}-\d{2}/.test(jp.datePosted || "") ? jp.datePosted.slice(0, 10) : null,
  };
}

// ---------------------------------------------------------------- títulos de página

/** Separa "Cargo - Empresa - Local | Site" e formatos próprios do LinkedIn e do Indeed. */
export function deTituloPagina(titulo) {
  let t = String(titulo || "").replace(/\s+/g, " ").trim();
  if (!t) return {};
  // LinkedIn: "Deloitte hiring Senior Analyst in Lisbon, Portugal | LinkedIn"
  const li = t.match(/^(.+?) (?:hiring|está a contratar|contrata|recrute|sucht|zoekt) (.+?) (?:in|em|en|à|a|bei) (.+?)(?:\s*\|\s*LinkedIn)?$/i);
  if (li) return { empresa: li[1].trim(), cargo: li[2].trim(), localizacao: li[3].trim() };
  t = t.replace(/^\(\d+\)\s*/, "") // "(3) Cargo | LinkedIn" (notificações)
    .replace(/\s*[|–—-]\s*(LinkedIn|Indeed(\.com)?|Glassdoor|StepStone|Jobs\.ch|Jobindex|Monster|EURES|Net-Empregos|ITJobs|Welcome to the Jungle)\s*$/i, "")
    .replace(/\s*[|–—-]\s*(job|vaga|emprego|offre d'emploi|stellenangebot|vacature)s?\s*$/i, "");
  const partes = t.split(/\s+[|–—-]\s+|\s+@\s+| \| /).map((p) => p.trim()).filter(Boolean);
  if (partes.length === 1) return { cargo: partes[0] };
  const out = { cargo: partes[0] };
  for (const p of partes.slice(1)) {
    if (!out.localizacao && (paisDe(p) || /remot|hybrid|híbrid/i.test(p))) out.localizacao = p;
    else if (!out.empresa) out.empresa = p;
  }
  return out;
}

// ---------------------------------------------------------------- página guardada pelo marcador

/** Dados recolhidos pelo marcador (ver capturarPagina) -> campos da vaga. */
export function dePagina(p) {
  let jp = null;
  for (const bloco of p.ld || []) {
    try { jp = encontrarJobPosting(JSON.parse(bloco)); } catch (e) { jp = null; }
    if (jp) break;
  }
  const base = jp ? deJobPosting(jp) : {};
  const titulo = deTituloPagina(p.og_titulo || p.titulo);
  const cargoH1 = String(p.h1 || "").replace(/\s+/g, " ").trim();
  const descricao = base.descricao || String(p.selecao || "").trim() || String(p.texto || "").trim() || String(p.og_desc || "").trim();
  const v = {
    cargo: base.cargo || (cargoH1 && cargoH1.length <= 140 ? cargoH1 : "") || titulo.cargo || "",
    empresa: base.empresa || String(p.empresa || "").trim() || titulo.empresa || "",
    localizacao: base.localizacao || String(p.local || "").replace(/\s+/g, " ").trim() || titulo.localizacao || "",
    link: (/linkedin\./i.test(p.url || "") && linkCanonico(p.url)) || p.url || base.link || "",
    descricao,
    descricao_completa: base.descricao ? base.descricao_completa : descricao.length >= MIN_COMPLETA,
    data_publicacao: base.data_publicacao || null,
  };
  v.fonte = fontePorLink(v.link);
  return v;
}

/** Se a vaga lida pelo marcador já existe (mesmo link ou mesma empresa, cargo e local), completa-a:
 *  descrição mais longa, empresa, local e data em falta. Devolve {id, atualizada} ou null se for nova. */
export function completarExistente(estado, v) {
  const id = dados.encontrarDuplicado(estado, linkCanonico(v.link), chaveNormalizada(v.empresa, v.cargo, v.localizacao));
  if (!id) return null;
  const x = dados.obterVaga(estado, id);
  const campos = {};
  const nova = String(v.descricao || "").trim();
  if (nova && (nova.length > (x.descricao || "").length || !x.descricao_completa)) {
    campos.descricao = nova.length >= (x.descricao || "").length ? nova : x.descricao;
    campos.descricao_completa = !!v.descricao_completa || nova.length >= MIN_COMPLETA || !!x.descricao_completa;
  }
  for (const k of ["empresa", "localizacao", "data_publicacao"]) if (!x[k] && v[k]) campos[k] = v[k];
  if (Object.keys(campos).length) dados.atualizarVaga(estado, id, campos);
  return { id, atualizada: !!campos.descricao };
}

/** Lê o pedido "#importar=…" que o marcador junta ao endereço da app. */
export function lerHash(hash) {
  const m = String(hash || "").match(/^#importar=(.+)$/s);
  if (!m) return null;
  try { return JSON.parse(decodeURIComponent(m[1])); } catch (e) { return null; }
}

// ---------------------------------------------------------------- texto colado ou partilhado

const URL_RX = /https?:\/\/[^\s<>"')\]]+/i;
const ROTULOS = {
  empresa: /^(empresa|company|employer|entreprise|unternehmen|bedrijf|organiza[cç][aã]o)\s*[:–-]\s*(.+)$/i,
  localizacao: /^(local(iza[cç][aã]o)?|location|lieu|standort|arbeitsort|ort|locatie|cidade|city)\s*[:–-]\s*(.+)$/i,
  cargo: /^(cargo|fun[cç][aã]o|posi[cç][aã]o|position|job title|title|role|poste|stelle|functie)\s*[:–-]\s*(.+)$/i,
};

/** Texto partilhado pelas apps (ex.: "Check out this job at Deloitte: Senior Analyst https://…"). */
function deFrasePartilha(t) {
  const m = t.match(/(?:job|vaga|emprego|oportunidade|offre|emploi|stelle|job offer|vacature)\s+(?:at|na|no|em|da|do|chez|bei|bij)\s+(.+?)\s*[:–-]\s*(.+?)\s*(?:https?:\/\/|$)/i);
  return m ? { empresa: m[1].trim(), cargo: m[2].trim() } : null;
}

/** Texto colado (link, frase partilhada ou anúncio) -> campos da vaga. */
export function deTexto(texto) {
  const t = String(texto || "").replace(/\r/g, "").trim();
  const link = (t.match(URL_RX) || [""])[0].replace(/[.,;]+$/, "");
  // JSON-LD colado diretamente.
  if (/^[[{]/.test(t)) {
    try { const jp = encontrarJobPosting(JSON.parse(t)); if (jp) { const v = deJobPosting(jp); return { ...v, fonte: fontePorLink(v.link) }; } } catch (e) { /* não é JSON */ }
  }
  const semLink = t.replace(URL_RX, "").trim();
  const linhas = semLink.split("\n").map((l) => l.trim()).filter(Boolean);
  const v = { cargo: "", empresa: "", localizacao: "", link, descricao: "", descricao_completa: false };

  const frase = deFrasePartilha(t);
  if (frase) Object.assign(v, frase);
  for (const l of linhas.slice(0, 15)) {
    for (const [campo, rx] of Object.entries(ROTULOS)) {
      const m = l.match(rx);
      if (m && !v[campo]) v[campo] = m[m.length - 1].trim();
    }
  }
  if (!v.cargo && linhas.length) {
    const primeira = linhas.find((l) => l.length <= 140 && !Object.values(ROTULOS).some((rx) => rx.test(l)));
    if (primeira) {
      const tit = linhas.length === 1 ? deTituloPagina(primeira) : { cargo: primeira };
      v.cargo = tit.cargo || primeira;
      if (!v.empresa && tit.empresa) v.empresa = tit.empresa;
      if (!v.localizacao && tit.localizacao) v.localizacao = tit.localizacao;
      // Anúncio colado: as linhas curtas logo a seguir ao cargo costumam ser a empresa e o local.
      const i = linhas.indexOf(primeira);
      for (const l of linhas.slice(i + 1, i + 4)) {
        if (l.length > 70 || Object.values(ROTULOS).some((rx) => rx.test(l))) continue;
        if (!v.localizacao && (paisDe(l) || /remot|hybrid|híbrid/i.test(l))) v.localizacao = l;
        else if (!v.empresa && !/[.!?]$/.test(l) && linhas.length > 3) v.empresa = l;
      }
    }
  }
  if (linhas.length > 2) { v.descricao = semLink; v.descricao_completa = semLink.length >= MIN_COMPLETA; }
  v.fonte = fontePorLink(link);
  return v;
}

/** Parâmetros recebidos pelo menu "Partilhar" do telemóvel (Web Share Target). */
export function dePartilha({ titulo = "", texto = "", link = "" } = {}) {
  const v = deTexto([texto, link].filter(Boolean).join("\n"));
  if (!v.link && link) v.link = link;
  if (titulo) {
    const t = deTituloPagina(titulo);
    if (!v.cargo || v.cargo === v.link) v.cargo = t.cargo || "";
    if (!v.empresa && t.empresa) v.empresa = t.empresa;
    if (!v.localizacao && t.localizacao) v.localizacao = t.localizacao;
  }
  v.fonte = fontePorLink(v.link);
  return v;
}

// ---------------------------------------------------------------- tabelas (CSV, Excel colado)

/** Lê CSV/TSV (aspas, vírgulas ou pontos e vírgulas, quebras de linha dentro de aspas). */
export function lerTabela(texto) {
  const t = String(texto || "").replace(/^﻿/, "");
  const primeira = t.split(/\r?\n/)[0] || "";
  const conta = (c) => primeira.split(c).length - 1;
  const sep = [["\t", conta("\t")], [";", conta(";")], [",", conta(",")]].sort((a, b) => b[1] - a[1])[0][0];
  const linhas = [];
  let linha = [], campo = "", aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"' && campo === "") aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); campo = "";
      if (linha.some((c) => c.trim())) linhas.push(linha);
      linha = [];
    } else campo += ch;
  }
  linha.push(campo);
  if (linha.some((c) => c.trim())) linhas.push(linha);
  return linhas;
}

const COLUNAS = {
  cargo: /^(job title|title|position|role|cargo|funcao|posicao|vaga|titulo|titulo da vaga|poste|intitule|stellentitel|stelle|functie)$/,
  empresa: /^(company name|company|employer|empresa|entidade|organizacao|entreprise|unternehmen|firma|bedrijf)$/,
  localizacao: /^(location|job location|localizacao|local|cidade|city|lieu|standort|ort|locatie)$/,
  link: /^(job url|url|link|link da vaga|endereco|job link)$/,
  descricao: /^(description|job description|descricao|descricao da vaga)$/,
  data_candidatura: /^(application date|applied|applied on|date applied|data de candidatura|data candidatura|candidatura em)$/,
  data_guardada: /^(saved date|date saved|guardada em)$/,
  data_publicacao: /^(date posted|posted|data de publicacao|publicada em)$/,
  estado: /^(status|estado|fase|stage)$/,
  notas: /^(notes|notas|observacoes|comentarios)$/,
  pais: /^(country|pais)$/,
};

const ESTADO_TEXTO = [
  [/entrevist|interview/, ENTREVISTA], [/oferta|offer|proposta/, OFERTA], [/rejeit|recusad|rejected|declined|not selected/, REJEITADO],
  [/descart|arquiv|archiv|withdrawn|desist/, DESCARTADA], [/candidat|applied|aplicad|enviad|submitted/, CANDIDATADO],
];

/** "2026-11-03", "03/11/2026", "11/3/26, 10:15 AM" (exportação do LinkedIn: mês/dia/ano). */
export function lerData(s, { mesPrimeiro = false } = {}) {
  const t = String(s || "").trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (!m) return null;
  let [a, b] = [Number(m[1]), Number(m[2])];
  let ano = Number(m[3]); if (ano < 100) ano += 2000;
  let dia = mesPrimeiro ? b : a, mes = mesPrimeiro ? a : b;
  if (mes > 12 && dia <= 12) [dia, mes] = [mes, dia];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Linhas de uma tabela (com cabeçalho) -> itens a importar. */
export function daTabela(linhas) {
  if (!linhas.length) return { itens: [], ignoradas: 0, tipo: null, colunas: [] };
  const cab = linhas[0].map((c) => normalizar(c));
  const idx = {};
  for (const [campo, rx] of Object.entries(COLUNAS)) { const i = cab.findIndex((c) => rx.test(c)); if (i >= 0) idx[campo] = i; }
  // Exportação de dados do LinkedIn ("Saved Jobs.csv" e "Job Applications.csv"): datas em mês/dia/ano.
  const linkedin = cab.includes("job url") && (cab.includes("saved date") || cab.includes("application date"));
  const tipo = idx.data_candidatura != null && cab.includes("application date") ? "linkedin_candidaturas" : linkedin ? "linkedin_guardadas" : "tabela";
  const val = (l, campo) => (idx[campo] != null ? String(l[idx[campo]] || "").trim() : "");
  const itens = [];
  let ignoradas = 0;
  for (const l of linhas.slice(1)) {
    const cargo = val(l, "cargo");
    if (!cargo) { ignoradas++; continue; }
    const link = val(l, "link");
    const descricao = val(l, "descricao");
    const dataCand = lerData(val(l, "data_candidatura"), { mesPrimeiro: linkedin });
    const txtEstado = normalizar(val(l, "estado"));
    let estado = POR_CANDIDATAR;
    for (const [rx, e] of ESTADO_TEXTO) if (rx.test(txtEstado)) { estado = e; break; }
    if (estado === POR_CANDIDATAR && dataCand) estado = CANDIDATADO;
    const localizacao = val(l, "localizacao") || val(l, "pais");
    itens.push({
      vaga: { cargo, empresa: val(l, "empresa"), localizacao, link, descricao, descricao_completa: descricao.length >= MIN_COMPLETA,
        fonte: fontePorLink(link), data_publicacao: lerData(val(l, "data_publicacao"), { mesPrimeiro: linkedin }) || lerData(val(l, "data_guardada"), { mesPrimeiro: linkedin }),
        origem: "importacao" },
      estado, data_candidatura: dataCand, notas: val(l, "notas"),
    });
  }
  return { itens, ignoradas, tipo, colunas: Object.keys(idx) };
}

const ORDEM = [POR_CANDIDATAR, CANDIDATADO, ENTREVISTA, REJEITADO, OFERTA];

/** Guarda os itens importados. As vagas repetidas não são duplicadas; se a tabela disser que já se
 *  candidatou a uma vaga que estava "Por candidatar", a vaga passa a "Candidatado" (ou à fase indicada). */
export function importarItens(estado, cfg, itens, hoje = hojeISO()) {
  const res = { novas: [], atualizadas: 0, duplicadas: 0 };
  for (const it of itens) {
    const [id, nova] = guardarVaga(estado, it.vaga);
    const v = dados.obterVaga(estado, id);
    if (nova) res.novas.push(id); else res.duplicadas++;
    const avancar = it.estado !== POR_CANDIDATAR && (nova || (v.estado === POR_CANDIDATAR && ORDEM.indexOf(it.estado) > 0));
    const campos = {};
    if (avancar) {
      const data = it.data_candidatura || hoje;
      campos.estado = it.estado;
      campos.historico = [...(v.historico || []), { de: v.estado, para: it.estado, data }];
      if (it.estado !== DESCARTADA) campos.data_candidatura = data;
      if ([CANDIDATADO, ENTREVISTA].includes(it.estado)) campos.data_followup = somarDias(data, Number(cfg.tracker.dias_followup || 10));
      if (!nova) res.atualizadas++;
    }
    if (it.notas && !v.notas) campos.notas = it.notas;
    if (Object.keys(campos).length) dados.atualizarCandidatura(estado, id, campos);
  }
  return res;
}

// ---------------------------------------------------------------- marcadores (bookmarklets)

/* As duas funções seguintes correm na página do site de emprego, não na app: o marcador leva o
   código delas. Por isso não podem usar nada de fora (nem imports, nem constantes deste ficheiro). */

/** Lê a página da vaga aberta e abre a app com os dados (só quando o utilizador carrega no marcador). */
export function capturarPagina(APP, d, w) {
  var ld = [];
  d.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
    var t = s.textContent || "";
    if (/JobPosting/i.test(t)) ld.push(t.slice(0, 40000));
  });
  var meta = function (n) { var m = d.querySelector('meta[property="' + n + '"],meta[name="' + n + '"]'); return m ? m.getAttribute("content") || "" : ""; };
  var tx = function (e) { return e ? String(e.innerText || e.textContent || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim() : ""; };
  var txt = function (sel) { return tx(d.querySelector(sel)); };
  var selecao = String(w.getSelection ? w.getSelection() : "").trim();
  // Descrição: 1) zonas conhecidas (LinkedIn, Indeed, ATS); 2) o bloco a seguir a "About the job" / "Descrição";
  // 3) o bloco com mais texto em parágrafos e listas.
  var descricao = function () {
    var zonas = ["#job-details", ".jobs-description__content", ".jobs-description-content__text", ".jobs-box__html-content", ".show-more-less-html__markup",
      "#jobDescriptionText", '[data-testid="jobDescriptionText"]', '[data-automation-id="jobPostingDescription"]', ".job-description", '[itemprop="description"]',
      '[class*="job-description"]', '[class*="jobDescription"]', '[class*="JobDescription"]', ".posting-page", "#content .job", ".job__description"];
    for (var i = 0; i < zonas.length; i++) { var t = txt(zonas[i]); if (t.length > 200) return t; }
    var rx = /^(about the job|about the role|job description|description du poste|descri[cç][aã]o( d[ao] (vaga|fun[cç][aã]o|emprego|oferta))?|acerca d[ao] (emprego|vaga)|sobre a vaga|stellenbeschreibung|ihre aufgaben|functieomschrijving|om jobbet|the role|a fun[cç][aã]o)\s*:?$/i;
    var cabs = d.querySelectorAll("h1, h2, h3, h4, strong, b, span, div, p");
    for (var k = 0; k < cabs.length && k < 4000; k++) {
      var c = cabs[k];
      if (c.children && c.children.length > 2) continue;
      if (!rx.test(String(c.textContent || "").trim())) continue;
      var bloco = c.parentElement, n = 0;
      while (bloco && tx(bloco).length < 300 && n++ < 5) bloco = bloco.parentElement;
      var t2 = tx(bloco);
      if (t2.length >= 300 && t2.length < 30000) return t2;
    }
    var melhor = null, max = 0;
    d.querySelectorAll("article, section, div").forEach(function (e) {
      var soma = 0;
      for (var q = 0; q < e.children.length; q++) { var f = e.children[q]; if (/^(P|UL|OL|LI|H2|H3|H4|BR)$/.test(f.tagName)) soma += String(f.textContent || "").length; }
      if (soma > max) { max = soma; melhor = e; }
    });
    return max > 300 ? tx(melhor) : txt("main");
  };
  var p = {
    v: 2, url: w.location.href, titulo: d.title, h1: txt("h1"), og_titulo: meta("og:title"), og_desc: meta("og:description") || meta("description"),
    ld: ld, selecao: selecao.slice(0, 20000),
    empresa: txt('.job-details-jobs-unified-top-card__company-name, .topcard__org-name-link, [data-testid="inlineHeader-companyName"], [data-company-name], [itemprop="hiringOrganization"]'),
    local: txt('.job-details-jobs-unified-top-card__primary-description-container .tvm__text, .topcard__flavor--bullet, [data-testid="inlineHeader-companyLocation"], [data-testid="job-location"], [itemprop="jobLocation"]'),
    texto: selecao ? "" : descricao().slice(0, 25000),
  };
  var u = APP + "#importar=" + encodeURIComponent(JSON.stringify(p));
  var janela = w.open(u, "_blank");
  if (!janela) w.location.href = u;
  return p;
}

/** Preenche os campos habituais de um formulário de candidatura. Não anexa ficheiros nem submete. */
export function preencherFormulario(D, d, w) {
  var host = String(w.location.hostname || "");
  if (/(^|\.)(linkedin|indeed)\./i.test(host)) {
    w.alert("Emprego: o LinkedIn e o Indeed não permitem preenchimento automático. Use as respostas para copiar do kit da vaga.");
    return { preenchidos: 0, bloqueado: true };
  }
  var REGRAS = [
    ["nome_proprio", /first.?name|given.?name|fname|vorname|pr[eé]nom|primeiro.?nome|voornaam|nome.?pr[oó]prio/i, "given-name"],
    ["apelido", /last.?name|family.?name|surname|lname|nachname|nom.?de.?famille|apelido|sobrenome|achternaam|[uú]ltimo.?nome|^nom$/i, "family-name"],
    ["email", /e-?mail|courriel/i, "email"],
    ["telefone", /phone|telefone|telem[oó]vel|t[eé]l[eé]phone|telefon|mobile|celular|gsm/i, "tel"],
    ["linkedin", /linked.?in/i, ""],
    ["cidade", /\bcity\b|cidade|localidade|ville|stadt|\bort\b|woonplaats|plaats/i, "address-level2"],
    ["pais", /country|pa[ií]s|pays|\bland\b/i, "country-name"],
    ["empresa_atual", /current.?(company|employer)|most.?recent.?(company|employer)|empresa.?atual|entidade.?patronal|employeur.?actuel|aktueller.?arbeitgeber|huidige.?werkgever/i, "organization"],
    ["cargo_atual", /current.?(job.?)?(title|position|role)|most.?recent.?(title|position)|cargo.?atual|fun[cç][aã]o.?atual|poste.?actuel|aktuelle.?position/i, "organization-title"],
    ["salario", /salar|remunera|pretens|gehalt|r[eé]mun[eé]ration|compensation|salaris/i, ""],
    ["disponibilidade", /notice.?period|availab|disponib|earliest.?start|start.?date|k[uü]ndigungsfrist|pr[eé]avis|opzegtermijn/i, ""],
    ["anos", /years?.?of.?(professional.?|relevant.?)?experience|anos.?de.?experi|ann[eé]es.?d.?exp|jahre.?berufserfahrung|jaren.?ervaring/i, ""],
    ["nome", /full.?name|^name$|your.?name|nome.?completo|^nome$|nom.?complet|vollst[aä]ndiger.?name|volledige.?naam|\bname\b|\bnome\b/i, "name"],
  ];
  var CARTA = /cover.?letter|motiva|carta|lettre|anschreiben|why.?(do|are).?you|porqu[eê]/i;
  var NAO_NOME = /compan|empresa|school|escola|univers|refer|employer|manager|emergen|user|file|ficheiro|recruit|job/i;
  var texto = function (el, doc) {
    var t = [el.name, el.id, el.getAttribute("autocomplete"), el.getAttribute("placeholder"), el.getAttribute("aria-label"), el.getAttribute("data-automation-id")];
    if (el.id) { var l = doc.querySelector('label[for="' + el.id.replace(/"/g, '\\"') + '"]'); if (l) t.push(l.textContent); }
    var pai = el.closest && el.closest("label"); if (pai) t.push(pai.textContent);
    var lb = el.getAttribute("aria-labelledby");
    if (lb) lb.split(/\s+/).forEach(function (i) { var x = doc.getElementById(i); if (x) t.push(x.textContent); });
    return t.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  };
  var definir = function (el, v, win) {
    if (v && v.tagName) { v.selected = true; }
    else {
      var proto = Object.getPrototypeOf(el), desc = null;
      while (proto && !desc) { desc = Object.getOwnPropertyDescriptor(proto, "value"); proto = Object.getPrototypeOf(proto); }
      if (desc && desc.set) desc.set.call(el, v); else el.value = v;
    }
    var Ev = win.Event || Event;
    ["input", "change", "blur"].forEach(function (n) { el.dispatchEvent(new Ev(n, { bubbles: true })); });
  };
  var res = { preenchidos: 0, ficheiros: 0, campos: [] };
  var tratar = function (doc, win) {
    doc.querySelectorAll("input, textarea, select").forEach(function (el) {
      var tag = el.tagName.toLowerCase(), tipo = String(el.getAttribute("type") || "text").toLowerCase();
      if (tipo === "file") { res.ficheiros++; el.style.outline = "2px dashed #c97d12"; return; }
      if (el.disabled || el.readOnly || ["hidden", "password", "checkbox", "radio", "submit", "button", "image", "reset", "date"].indexOf(tipo) >= 0) return;
      if (tag !== "select" && String(el.value || "").trim()) return;
      var desc = texto(el, doc), ac = String(el.getAttribute("autocomplete") || "").toLowerCase(), chave = null;
      if (tag === "textarea") { if (CARTA.test(desc) && D.carta) chave = "carta"; }
      else {
        for (var i = 0; i < REGRAS.length && !chave; i++) {
          var r = REGRAS[i];
          if (!D[r[0]]) continue;
          if (r[2] && ac.split(/\s+/).indexOf(r[2]) >= 0) chave = r[0];
          else if (r[1].test(desc) && !(r[0] === "nome" && NAO_NOME.test(desc))) chave = r[0];
        }
        if (!chave && tipo === "email" && D.email) chave = "email";
        if (!chave && tipo === "tel" && D.telefone) chave = "telefone";
      }
      if (!chave) return;
      var valor = String(D[chave]);
      if (tag === "select") {
        if (el.selectedIndex > 0) return;
        var alvo = valor.toLowerCase(), op = null;
        for (var j = 0; j < el.options.length && !op; j++) { var o = el.options[j]; if (String(o.textContent).trim().toLowerCase() === alvo || String(o.value).toLowerCase() === alvo) op = o; }
        if (!op) return;
        valor = op;
      }
      definir(el, valor, win);
      el.style.outline = "2px solid #18925f";
      res.preenchidos++; res.campos.push(chave);
    });
  };
  tratar(d, w);
  d.querySelectorAll("iframe").forEach(function (f) { try { if (f.contentDocument) tratar(f.contentDocument, f.contentWindow); } catch (e) { /* outro domínio */ } });
  var aviso = d.createElement("div");
  aviso.setAttribute("style", "position:fixed;top:16px;right:16px;z-index:2147483647;max-width:340px;padding:14px 16px;border-radius:12px;background:#111;color:#fff;font:14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.3)");
  aviso.textContent = "Emprego: " + res.preenchidos + " campo(s) preenchido(s), a verde." + (res.ficheiros ? " Anexe o CV no(s) campo(s) a laranja." : "") + " Reveja tudo antes de submeter: a submissão é sempre sua.";
  d.body.appendChild(aviso);
  w.setTimeout(function () { aviso.remove(); }, 9000);
  return res;
}

/** Código do marcador (javascript:…) que chama `fn` com os argumentos dados (em JSON). */
export function codigoMarcador(fn, ...args) {
  const codigo = `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")},document,window);void 0`;
  return "javascript:" + encodeURIComponent(codigo);
}

const PAIS_EN = { PT: "Portugal", BE: "Belgium", LU: "Luxembourg", NL: "Netherlands", DE: "Germany", DK: "Denmark", CH: "Switzerland" };

/** Dados do perfil validado e das Definições usados pelo marcador "Preencher candidatura". */
export function dadosPreenchimento(perfil, cfg) {
  const dp = perfil.dados_pessoais || {};
  const cand = cfg.candidatura || {};
  const partes = String(dp.nome || "").trim().split(/\s+/).filter(Boolean);
  const ordem = (e) => (e.data_fim === "atual" ? "9999" : e.data_fim || e.data_inicio || "");
  const atual = [...(perfil.experiencia || [])].sort((a, b) => ordem(b).localeCompare(ordem(a)))[0];
  const emCurso = atual && atual.data_fim === "atual";
  const cidade = String(dp.localizacao || "").split(",")[0].trim();
  const cc = paisDe(dp.localizacao);
  const D = {
    nome: partes.join(" "), nome_proprio: partes[0] || "", apelido: partes.slice(1).join(" "),
    email: dp.email || "", telefone: dp.telefone || "", linkedin: dp.linkedin || "", cidade, pais: cc ? PAIS_EN[cc] : "",
    empresa_atual: emCurso ? atual.empresa || "" : "", cargo_atual: emCurso ? atual.cargo || "" : "",
    anos: perfil.experiencia && perfil.experiencia.length ? String(Math.floor(anosExperiencia(perfil))) : "",
    salario: cand.pretensao_salarial || "", disponibilidade: cand.disponibilidade || "", carta: cand.nota_motivacao || "",
  };
  return Object.fromEntries(Object.entries(D).filter(([, v]) => String(v).trim()));
}

