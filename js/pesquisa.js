/* Pesquisa de vagas.

   1) Links de pesquisa prontos, por área, país e plataforma. Abrem a pesquisa no próprio site
      (LinkedIn, Indeed, plataformas nacionais…): é o utilizador que navega, por isso respeita os termos
      de utilização de cada plataforma. Onde o formato do endereço de pesquisa do site não é estável,
      usa-se uma pesquisa Google limitada a esse site ("via Google").
   2) Pesquisa automática pela API oficial do Jooble (chave gratuita do utilizador).

   O LinkedIn não tem API pública de pesquisa de vagas e proíbe recolha automática: as vagas do
   LinkedIn entram pelos alertas de e-mail (Gmail) ou pelos links acima. */
import { MERCADOS, PAISES } from "./paises.js";
import { sinonimos } from "./texto.js";

export const PERIODOS = { dia: { rotulo: "Últimas 24 h", dias: 1 }, semana: { rotulo: "Última semana", dias: 7 }, mes: { rotulo: "Último mês", dias: 30 } };

const NOME_EN = { PT: "Portugal", BE: "Belgium", LU: "Luxembourg", NL: "Netherlands", DE: "Germany", DK: "Denmark", CH: "Switzerland" };
const enc = encodeURIComponent;
const aspas = (t) => (/\s/.test(t) ? `"${t}"` : t);

/** Expressão booleana com os sinónimos da área: Valuation OR "Avaliação de empresas". */
export function expressao(area, excluir = [], estilo = "linkedin") {
  const sins = sinonimos(area);
  const ou = sins.length > 1 ? `(${sins.map(aspas).join(" OR ")})` : aspas(sins[0] || "");
  const ex = (excluir || []).filter(Boolean);
  if (!ex.length) return ou;
  return estilo === "google" ? `${ou} ${ex.map((x) => "-" + aspas(x)).join(" ")}` : `${ou} NOT (${ex.map(aspas).join(" OR ")})`;
}

const TPR = { dia: "r86400", semana: "r604800", mes: "r2592000" };
const QDR = { dia: "d", semana: "w", mes: "m" };

const linkedin = (q, loc, periodo) => `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}&location=${enc(loc)}&f_TPR=${TPR[periodo] || TPR.semana}`;
const indeed = (cc, q, loc, periodo) => `https://${cc.toLowerCase()}.indeed.com/jobs?q=${enc(q)}&l=${enc(loc)}&fromage=${(PERIODOS[periodo] || PERIODOS.semana).dias}`;
const googleJobs = (q, loc) => `https://www.google.com/search?q=${enc(`${q} ${loc}`)}&ibp=htl;jobs`;
const googleSite = (site, q, loc, periodo) => `https://www.google.com/search?q=${enc(`site:${site} ${q} ${loc}`.trim())}&tbs=qdr:${QDR[periodo] || "w"}`;

/** Plataformas nacionais por país: [nome, função que gera o link, tipo]. */
const NACIONAIS = {
  PT: [["Net-Empregos", (q, l, p) => googleSite("net-empregos.com", q, "", p), "google"], ["Expresso Emprego", (q, l, p) => googleSite("expressoemprego.pt", q, "", p), "google"],
    ["SAPO Emprego", (q, l, p) => googleSite("emprego.sapo.pt", q, "", p), "google"]],
  BE: [["StepStone.be", (q, l, p) => googleSite("stepstone.be", q, "", p), "google"], ["Jobat", (q, l, p) => googleSite("jobat.be", q, "", p), "google"]],
  LU: [["Jobs.lu", (q, l, p) => googleSite("jobs.lu", q, "", p), "google"], ["Moovijob", (q, l, p) => googleSite("moovijob.com", q, "", p), "google"]],
  NL: [["Nationale Vacaturebank", (q, l, p) => googleSite("nationalevacaturebank.nl", q, "", p), "google"], ["Werk.nl", (q, l, p) => googleSite("werk.nl", q, "", p), "google"]],
  DE: [["StepStone.de", (q, l, p) => googleSite("stepstone.de", q, "", p), "google"], ["XING Jobs", (q, l, p) => googleSite("xing.com/jobs", q, "", p), "google"]],
  DK: [["Jobindex", (q) => `https://www.jobindex.dk/jobsoegning?q=${enc(q)}`, "direto"], ["The Hub", (q, l, p) => googleSite("thehub.io", q, "", p), "google"]],
  CH: [["jobs.ch", (q) => `https://www.jobs.ch/en/vacancies/?term=${enc(q)}`, "direto"], ["JobScout24", (q, l, p) => googleSite("jobscout24.ch", q, "", p), "google"]],
};

/**
 * Links de pesquisa para uma área num país.
 * @returns [{plataforma, url, tipo: "direto" | "google", nota?}]
 */
export function linksPesquisa(area, pais, { periodo = "semana", excluir = [], cidade = "" } = {}) {
  const termo = sinonimos(area)[0] || area;
  const loc = cidade || NOME_EN[pais] || pais;
  const out = [
    { plataforma: "LinkedIn", url: linkedin(expressao(area, excluir, "linkedin"), loc, periodo), tipo: "direto" },
    { plataforma: `Indeed ${pais}`, url: indeed(pais, termo, cidade || "", periodo), tipo: "direto" },
    ...(NACIONAIS[pais] || []).map(([nome, f, tipo]) => ({ plataforma: nome, url: f(termo, loc, periodo), tipo })),
    { plataforma: "Big 4", url: googleJobs(`${termo} (Deloitte OR PwC OR EY OR KPMG)`, loc), tipo: "google", nota: "Google Jobs" },
    { plataforma: "Google Jobs", url: googleJobs(expressao(area, excluir, "google"), loc), tipo: "google" },
  ];
  if (pais !== "PT") out.push({ plataforma: "EURES", url: `https://europa.eu/eures/portal/jv-se/search?lang=pt&keywordsEverywhere=${enc(termo)}`, tipo: "direto", nota: "portal europeu de emprego" });
  return out;
}

/** Combinações área × país (e cidade, em Portugal) de um mercado. */
export function pesquisasDoMercado(cfg, mercado) {
  const m = (cfg.mercados || {})[mercado];
  if (!m) return [];
  const paises = m.paises && m.paises.length ? m.paises : MERCADOS[mercado].paises;
  const cidades = (m.cidades || []).map((c) => sinonimos(c)[0]);
  const out = [];
  for (const area of cfg.areas_alvo || []) {
    for (const pais of paises) {
      const locais = pais === "PT" && cidades.length ? cidades : [""];
      for (const cidade of locais) {
        out.push({ area, pais, cidade, titulo: `${sinonimos(area)[0]} · ${cidade || PAISES[pais].nome}`,
          links: linksPesquisa(area, pais, { periodo: cfg.pesquisa.periodo, excluir: cfg.pesquisa.excluir, cidade }) });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- Jooble (API oficial)

const limparHtml = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Converte um resultado do Jooble numa vaga (formato de guardarVaga). */
export function vagaDoJooble(j, pais) {
  return {
    cargo: limparHtml(j.title), empresa: limparHtml(j.company), localizacao: limparHtml(j.location) || (PAISES[pais] ? PAISES[pais].nome : ""),
    link: j.link || null, descricao: limparHtml(j.snippet) + (j.salary ? `\nSalário indicado: ${limparHtml(j.salary)}` : ""), descricao_completa: false,
    fonte: "Jooble", data_publicacao: j.updated ? String(j.updated).slice(0, 10) : null, origem: "jooble", pais,
  };
}

/**
 * Pesquisa no Jooble. `fetchFn` permite testar sem rede.
 * Devolve [vagas]. Lança um erro com explicação em português se falhar.
 */
export async function pesquisarJooble(cfg, { area, pais, cidade = "", pagina = 1 }, fetchFn = globalThis.fetch) {
  const chave = (cfg.pesquisa.jooble_chave || "").trim();
  if (!chave) throw new Error("Falta a chave da API do Jooble (Definições → Pesquisa). É gratuita em jooble.org/api/about.");
  const base = (cfg.pesquisa.jooble_endpoint || "https://jooble.org/api/").replace(/\/?$/, "/");
  let r;
  try {
    r = await fetchFn(base + encodeURIComponent(chave), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keywords: sinonimos(area)[0] || area, location: cidade || NOME_EN[pais] || pais, page: String(pagina) }),
    });
  } catch (e) {
    throw new Error("O pedido ao Jooble não passou (sem ligação, ou o browser bloqueou o pedido por CORS). Use os links de pesquisa, que funcionam sempre.");
  }
  if (r.status === 403 || r.status === 401) throw new Error("O Jooble recusou a chave da API. Confirme-a nas Definições.");
  if (!r.ok) throw new Error(`O Jooble respondeu com o erro ${r.status}.`);
  const dadosJ = await r.json();
  const excluir = (cfg.pesquisa.excluir || []).map((x) => x.toLowerCase()).filter(Boolean);
  return (dadosJ.jobs || []).map((j) => vagaDoJooble(j, pais)).filter((v) => v.cargo && !excluir.some((x) => v.cargo.toLowerCase().includes(x)));
}
