/* Leitura automática da descrição completa de uma vaga.

   Os sites de recrutamento das empresas mais usados (Greenhouse, Lever, SmartRecruiters, Ashby,
   Personio, Recruitee) têm APIs públicas para os próprios anúncios: a app lê a descrição
   diretamente. O LinkedIn e o Indeed não têm API pública e proíbem a recolha automática: aí a
   descrição entra com o marcador "Guardar na Emprego" (um clique na página do anúncio). */
import { htmlParaTexto } from "./importar.js";

const enc = encodeURIComponent;

/** Duas passagens: o Greenhouse devolve o HTML com as entidades escapadas (&lt;p&gt;…). */
const texto = (html) => htmlParaTexto(htmlParaTexto(html || ""));

/** Que API serve este link (ou null). */
export function fonteDescricao(link) {
  let u;
  try { u = new URL(String(link || "").trim()); } catch (e) { return null; }
  const h = u.hostname.toLowerCase(), c = u.pathname.split("/").filter(Boolean);

  // Greenhouse: boards.greenhouse.io/{board}/jobs/{id} ou job-boards(.eu).greenhouse.io/{board}/jobs/{id}
  if (/(^|\.)greenhouse\.io$/.test(h) && c[1] === "jobs" && /^\d+$/.test(c[2] || "")) {
    return { nome: "Greenhouse", url: `https://boards-api.greenhouse.io/v1/boards/${enc(c[0])}/jobs/${c[2]}`,
      ler: (j) => ({ cargo: j.title, localizacao: j.location && j.location.name, descricao: texto(j.content) }) };
  }
  // Lever: jobs.lever.co/{empresa}/{uuid} (e jobs.eu.lever.co)
  if (/^jobs\.(eu\.)?lever\.co$/.test(h) && c.length >= 2) {
    const api = h.includes(".eu.") ? "api.eu.lever.co" : "api.lever.co";
    return { nome: "Lever", url: `https://${api}/v0/postings/${enc(c[0])}/${enc(c[1])}`,
      ler: (j) => ({ cargo: j.text, localizacao: j.categories && j.categories.location,
        descricao: [j.descriptionPlain || texto(j.description), ...(j.lists || []).map((l) => `${l.text}\n${texto(l.content)}`), j.additionalPlain || texto(j.additional)].filter(Boolean).join("\n\n") }) };
  }
  // SmartRecruiters: jobs.smartrecruiters.com/{empresa}/{id}-titulo
  if (/(^|\.)smartrecruiters\.com$/.test(h) && c.length >= 2 && /^\d+/.test(c[1])) {
    return { nome: "SmartRecruiters", url: `https://api.smartrecruiters.com/v1/companies/${enc(c[0])}/postings/${c[1].match(/^\d+/)[0]}`,
      ler: (j) => {
        const s = (j.jobAd && j.jobAd.sections) || {};
        return { cargo: j.name, localizacao: j.location && [j.location.city, j.location.country].filter(Boolean).join(", "),
          descricao: ["companyDescription", "jobDescription", "qualifications", "additionalInformation"].map((k) => s[k] && `${s[k].title || ""}\n${texto(s[k].text)}`.trim()).filter(Boolean).join("\n\n") };
      } };
  }
  // Ashby: jobs.ashbyhq.com/{organizacao}/{uuid}
  if (h === "jobs.ashbyhq.com" && c.length >= 2) {
    return { nome: "Ashby", url: `https://api.ashbyhq.com/posting-api/job-board/${enc(c[0])}`,
      ler: (j) => { const x = (j.jobs || []).find((y) => y.id === c[1] || String(y.jobUrl || "").includes(c[1])); return x ? { cargo: x.title, localizacao: x.location, descricao: x.descriptionPlain || texto(x.descriptionHtml) } : null; } };
  }
  // Recruitee: {empresa}.recruitee.com/o/{slug}
  if (/\.recruitee\.com$/.test(h) && c[0] === "o" && c[1]) {
    return { nome: "Recruitee", url: `https://${h}/api/offers/${enc(c[1])}`,
      ler: (j) => { const o = j.offer || j; return { cargo: o.title, localizacao: o.location, descricao: [texto(o.description), texto(o.requirements)].filter(Boolean).join("\n\n") }; } };
  }
  // Personio: {empresa}.jobs.personio.de/job/{id} (feed XML público)
  if (/\.jobs\.personio\.(de|com)$/.test(h) && c[0] === "job" && /^\d+$/.test(c[1] || "")) {
    return { nome: "Personio", url: `https://${h}/xml`, xml: true,
      ler: (xml) => {
        const bloco = (xml.match(new RegExp(`<position>(?:(?!</position>)[\\s\\S])*?<id>${c[1]}</id>[\\s\\S]*?</position>`)) || [""])[0];
        if (!bloco) return null;
        const tag = (t) => ((bloco.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
        const partes = [...bloco.matchAll(/<jobDescription>[\s\S]*?<name>([\s\S]*?)<\/name>[\s\S]*?<value>([\s\S]*?)<\/value>/g)]
          .map((m) => `${m[1].replace(/<!\[CDATA\[|\]\]>/g, "")}\n${texto(m[2].replace(/<!\[CDATA\[|\]\]>/g, ""))}`);
        return { cargo: tag("name"), localizacao: tag("office"), descricao: partes.join("\n\n") };
      } };
  }
  return null;
}

/** Erro com uma indicação do que fazer. */
export class DescricaoIndisponivel extends Error {}

export const MENSAGEM_MARCADOR = "Abra o anúncio e carregue no marcador “Guardar na Emprego”: a descrição entra nesta vaga automaticamente.";

/** Lê a descrição de uma vaga pela API pública do site de recrutamento. */
export async function lerDescricao(vaga, fetchFn = globalThis.fetch) {
  const link = vaga.link_original || vaga.link_canonico;
  if (/linkedin\.|indeed\./i.test(link || "")) throw new DescricaoIndisponivel(`O ${/linkedin/i.test(link) ? "LinkedIn" : "Indeed"} não permite ler anúncios automaticamente. ${MENSAGEM_MARCADOR}`);
  const f = fonteDescricao(link);
  if (!f) throw new DescricaoIndisponivel(`Este site não tem uma API pública conhecida. ${MENSAGEM_MARCADOR}`);
  let r;
  try { r = await fetchFn(f.url, { headers: { Accept: f.xml ? "application/xml" : "application/json" } }); }
  catch (e) { throw new DescricaoIndisponivel(`O ${f.nome} não respondeu ao browser. ${MENSAGEM_MARCADOR}`); }
  if (!r.ok) throw new DescricaoIndisponivel(`O ${f.nome} respondeu ${r.status} (o anúncio pode ter fechado). ${MENSAGEM_MARCADOR}`);
  const dadosLidos = f.ler(f.xml ? await r.text() : await r.json());
  if (!dadosLidos || !String(dadosLidos.descricao || "").trim()) throw new DescricaoIndisponivel(`O ${f.nome} não devolveu a descrição. ${MENSAGEM_MARCADOR}`);
  return { ...dadosLidos, descricao: dadosLidos.descricao.trim(), fonte_api: f.nome };
}

/** Vagas por completar cuja descrição pode ser lida automaticamente. */
export const podeLerAutomaticamente = (v) => !v.descricao_completa && !!fonteDescricao(v.link_original || v.link_canonico);
