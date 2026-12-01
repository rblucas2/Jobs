// Outras formas de importar vagas e o marcador de preenchimento de formulários.
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML as linkedom } from "linkedom";
import * as dados from "../js/dados.js";
import * as I from "../js/importar.js";
import { cfg, comPerfil, estado, perfil } from "./comum.js";

const JSONLD = JSON.stringify({
  "@context": "https://schema.org", "@graph": [{ "@type": "Organization", name: "X" }, {
    "@type": "JobPosting", title: "Senior Associate &ndash; Valuation", datePosted: "2026-11-20T08:00:00Z",
    description: "<p>We are looking for a <b>Senior Associate</b>.</p><ul><li>DCF</li><li>IFRS 13</li></ul>" + "<p>texto</p>".repeat(120),
    hiringOrganization: { "@type": "Organization", name: "Acme Advisory" },
    jobLocation: [{ "@type": "Place", address: { addressLocality: "Luxembourg", addressCountry: "LU" } }],
  }],
});

test("JSON-LD JobPosting -> vaga (com @graph, entidades e listas)", () => {
  const v = I.deJobPosting(I.encontrarJobPosting(JSON.parse(JSONLD)));
  assert.equal(v.cargo, "Senior Associate – Valuation");
  assert.equal(v.empresa, "Acme Advisory");
  assert.equal(v.localizacao, "Luxembourg, LU");
  assert.equal(v.data_publicacao, "2026-11-20");
  assert.match(v.descricao, /Senior Associate\.\n• DCF\n• IFRS 13/);
  assert.ok(v.descricao_completa);
});

test("títulos de página do LinkedIn, Indeed e genéricos", () => {
  assert.deepEqual(I.deTituloPagina("Deloitte hiring Senior Analyst in Lisbon, Portugal | LinkedIn"),
    { empresa: "Deloitte", cargo: "Senior Analyst", localizacao: "Lisbon, Portugal" });
  assert.deepEqual(I.deTituloPagina("Analista de Valuation - KPMG - Porto | Indeed.com"), { cargo: "Analista de Valuation", empresa: "KPMG", localizacao: "Porto" });
  assert.deepEqual(I.deTituloPagina("(3) FP&A Analyst | LinkedIn"), { cargo: "FP&A Analyst" });
});

test("marcador Guardar: captura a página e a app converte-a", () => {
  const { document, window } = linkedom(`<html><head><title>Senior Associate | Acme</title>
    <meta property="og:title" content="Senior Associate - Acme Advisory">
    <script type="application/ld+json">${JSONLD}</script></head><body><h1>Senior Associate</h1><main>Descrição curta</main></body></html>`);
  let aberto = null;
  const w = { location: { href: "https://careers.acme.lu/jobs/123?src=x" }, getSelection: () => "", open: (u) => { aberto = u; return {}; } };
  I.capturarPagina("https://app.example/Jobs/", document, w);
  assert.ok(aberto.startsWith("https://app.example/Jobs/#importar="));
  const p = I.lerHash(aberto.slice(aberto.indexOf("#")));
  const v = I.dePagina(p);
  assert.equal(v.empresa, "Acme Advisory");
  assert.equal(v.link, "https://careers.acme.lu/jobs/123?src=x");
  assert.ok(v.descricao_completa);
  void window;
});

test("marcador Guardar sem JSON-LD: usa h1, seleção e o título da página", () => {
  const v = I.dePagina({ url: "https://www.linkedin.com/jobs/view/4012345678/", titulo: "Deloitte hiring Senior Analyst in Lisbon, Portugal | LinkedIn",
    h1: "Senior Analyst", selecao: "Responsabilidades: ...", ld: [] });
  assert.equal(v.cargo, "Senior Analyst");
  assert.equal(v.empresa, "Deloitte");
  assert.equal(v.localizacao, "Lisbon, Portugal");
  assert.equal(v.fonte, "LinkedIn");
  assert.equal(v.descricao, "Responsabilidades: ...");
  assert.ok(!v.descricao_completa);
  assert.equal(I.lerHash("#outra"), null);
  assert.equal(I.lerHash("#importar=%%%"), null);
});

test("texto partilhado e texto colado", () => {
  let v = I.dePartilha({ texto: "Check out this job at PwC: Valuation Manager https://www.linkedin.com/jobs/view/4011111111" });
  assert.equal(v.empresa, "PwC");
  assert.equal(v.cargo, "Valuation Manager");
  assert.equal(v.link, "https://www.linkedin.com/jobs/view/4011111111");
  assert.equal(v.fonte, "LinkedIn");

  v = I.dePartilha({ titulo: "Analista Financeiro - Sonae - Porto", link: "https://pt.indeed.com/viewjob?jk=abc123" });
  assert.equal(v.cargo, "Analista Financeiro");
  assert.equal(v.empresa, "Sonae");
  assert.equal(v.localizacao, "Porto");
  assert.equal(v.fonte, "Indeed");

  const anuncio = ["Controller Financeiro", "Grupo Exemplo", "Lisboa, Portugal (Híbrido)", "", "Sobre a função", "x".repeat(700)].join("\n");
  v = I.deTexto(anuncio);
  assert.equal(v.cargo, "Controller Financeiro");
  assert.equal(v.empresa, "Grupo Exemplo");
  assert.equal(v.localizacao, "Lisboa, Portugal (Híbrido)");
  assert.ok(v.descricao_completa);

  v = I.deTexto("Cargo: Auditor Sénior\nEmpresa: EY\nLocal: Zürich\nRequisitos...");
  assert.deepEqual([v.cargo, v.empresa, v.localizacao], ["Auditor Sénior", "EY", "Zürich"]);
});

test("CSV: aspas, separadores e quebras de linha", () => {
  const t = '﻿Cargo;Empresa;Notas\n"Analista; FP&A";Acme;"linha 1\nlinha 2"\r\n;;\nAuditor;"A ""B""";\n';
  assert.deepEqual(I.lerTabela(t), [["Cargo", "Empresa", "Notas"], ["Analista; FP&A", "Acme", "linha 1\nlinha 2"], ["Auditor", 'A "B"', ""]]);
  assert.deepEqual(I.lerTabela("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
});

test("datas: ISO, dia/mês/ano e mês/dia/ano (LinkedIn)", () => {
  assert.equal(I.lerData("2026-11-03"), "2026-11-03");
  assert.equal(I.lerData("03/11/2026"), "2026-11-03");
  assert.equal(I.lerData("11/3/26, 10:15 AM", { mesPrimeiro: true }), "2026-11-03");
  assert.equal(I.lerData("25/12/2026", { mesPrimeiro: true }), "2026-12-25"); // dia > 12: troca
  assert.equal(I.lerData("ontem"), null);
});

test("exportação de candidaturas do LinkedIn: vagas entram como Candidatado", () => {
  const csv = "Application Date,Contact Email,Contact Phone Number,Company Name,Job Title,Job Url,Resume Name,Question And Answers\n" +
    "\"11/3/26, 10:15 AM\",,,KPMG,Valuation Analyst,https://www.linkedin.com/jobs/view/4000000001/,cv.pdf,\n" +
    ",,,Sem cargo,,,,\n";
  const r = I.daTabela(I.lerTabela(csv));
  assert.equal(r.tipo, "linkedin_candidaturas");
  assert.equal(r.itens.length, 1);
  assert.equal(r.ignoradas, 1);
  const e = estado(), c = cfg();
  const res = I.importarItens(e, c, r.itens, "2026-11-29");
  const v = dados.obterVaga(e, res.novas[0]);
  assert.equal(v.estado, "Candidatado");
  assert.equal(v.data_candidatura, "2026-11-03");
  assert.equal(v.data_followup, "2026-11-13");
  assert.equal(v.fonte, "LinkedIn");
  assert.deepEqual(v.historico, [{ de: "Por candidatar", para: "Candidatado", data: "2026-11-03" }]);
});

test("importar de novo não duplica e atualiza a fase de uma vaga já guardada", () => {
  const e = estado(), c = cfg();
  const guardadas = I.daTabela(I.lerTabela("Saved Date,Job Url,Job Title,Company Name\n11/1/26,https://www.linkedin.com/jobs/view/4000000001/,Valuation Analyst,KPMG"));
  assert.equal(guardadas.tipo, "linkedin_guardadas");
  const r1 = I.importarItens(e, c, guardadas.itens);
  assert.equal(dados.obterVaga(e, r1.novas[0]).estado, "Por candidatar");
  const cand = I.daTabela(I.lerTabela("Application Date,Company Name,Job Title,Job Url\n11/3/26,KPMG,Valuation Analyst,https://www.linkedin.com/jobs/view/4000000001/"));
  const r2 = I.importarItens(e, c, cand.itens);
  assert.deepEqual([r2.novas.length, r2.duplicadas, r2.atualizadas], [0, 1, 1]);
  assert.equal(e.vagas.length, 1);
  assert.equal(e.vagas[0].estado, "Candidatado");
});

test("folha própria com estados em texto", () => {
  const r = I.daTabela(I.lerTabela("Position\tCompany\tLocation\tStatus\tNotes\nFP&A Analyst\tAcme\tAmsterdam\tInterview scheduled\tligar ao Rui\nAuditor\tBeta\tPorto\t\t"));
  assert.equal(r.tipo, "tabela");
  assert.deepEqual(r.itens.map((x) => x.estado), ["Entrevista", "Por candidatar"]);
  const e = estado();
  I.importarItens(e, cfg(), r.itens, "2026-11-29");
  const v = e.vagas.find((x) => x.cargo === "FP&A Analyst");
  assert.equal(v.pais, "NL");
  assert.equal(v.notas, "ligar ao Rui");
  assert.equal(v.data_candidatura, "2026-11-29");
});

// ---------------------------------------------------------------- preenchimento de formulários

const FORM = `<html><body><form>
  <label for="fn">First name</label><input id="fn" name="first_name">
  <label for="ln">Last name</label><input id="ln" name="last_name">
  <input name="email" type="email">
  <label>Phone <input name="phone" type="tel"></label>
  <input name="company_name" placeholder="Company name">
  <input name="cand_linkedin" placeholder="LinkedIn profile URL">
  <select name="country"><option value="">--</option><option value="pt">Portugal</option><option value="es">Spain</option></select>
  <input name="city" aria-label="City" value="Já escrito">
  <textarea name="cover_letter" placeholder="Cover letter"></textarea>
  <input type="file" name="resume">
  <input type="hidden" name="token" value="">
</form></body></html>`;

function janela(host) {
  const { document, window } = linkedom(FORM);
  return { document, w: { location: { hostname: host }, alert: () => {}, setTimeout: () => {}, Event: window.Event } };
}

test("preencher formulário: campos certos, sem tocar no que já está escrito", () => {
  const p = perfil();
  p.dados_pessoais.linkedin = "https://www.linkedin.com/in/exemplo";
  const D = I.dadosPreenchimento(p, { candidatura: { nota_motivacao: "Motivação real." } });
  assert.equal(D.nome_proprio, "Pessoa");
  assert.equal(D.apelido, "Exemplo");
  assert.equal(D.pais, "Portugal");
  const { document, w } = janela("boards.greenhouse.io");
  const r = I.preencherFormulario(D, document, w);
  const val = (n) => document.querySelector(`[name="${n}"]`).value;
  assert.equal(val("first_name"), "Pessoa");
  assert.equal(val("last_name"), "Exemplo");
  assert.equal(val("email"), "exemplo@example.com");
  assert.equal(val("phone"), "+351 900 000 000");
  assert.equal(val("cand_linkedin"), "https://www.linkedin.com/in/exemplo");
  assert.equal(val("company_name"), ""); // "Company name" não é o nome da pessoa
  assert.equal(val("city"), "Já escrito");
  assert.equal(val("cover_letter"), "Motivação real.");
  assert.equal(document.querySelector('[name="country"]').value, "pt");
  assert.equal(r.ficheiros, 1);
  assert.equal(r.preenchidos, 7);
});

test("preencher formulário: não corre no LinkedIn nem no Indeed", () => {
  for (const host of ["www.linkedin.com", "smartapply.indeed.com", "pt.indeed.com"]) {
    const { document, w } = janela(host);
    assert.ok(I.preencherFormulario({ email: "x@y.z" }, document, w).bloqueado, host);
    assert.equal(document.querySelector('[name="email"]').value, "");
  }
});

test("o marcador leva o código e os dados, e corre sozinho (sem imports)", () => {
  const [e, c] = comPerfil();
  void e;
  const D = I.dadosPreenchimento(perfil(), c);
  const url = I.codigoMarcador(I.preencherFormulario, D);
  assert.ok(url.startsWith("javascript:"));
  const codigo = decodeURIComponent(url.slice("javascript:".length));
  const { document, w } = janela("jobs.lever.co");
  new Function("document", "window", codigo)(document, w);
  assert.equal(document.querySelector('[name="email"]').value, "exemplo@example.com");
});

test("o marcador completa a descrição de uma vaga que já existia (link da pesquisa do LinkedIn)", () => {
  const e = estado();
  const [id] = I.importarItens(e, cfg(), [{ vaga: { cargo: "Valuation Analyst", empresa: "KPMG", localizacao: "Lisboa", link: "https://www.linkedin.com/comm/jobs/view/4100000001/?trk=eml", descricao: "KPMG · Lisboa", descricao_completa: false, fonte: "LinkedIn" }, estado: "Por candidatar" }]).novas;
  const v = I.dePagina({ url: "https://www.linkedin.com/jobs/search/?currentJobId=4100000001&keywords=valuation", titulo: "Valuation Analyst | KPMG | LinkedIn", h1: "Valuation Analyst", texto: "About the job\n" + "Responsibilities and requirements. ".repeat(30), ld: [] });
  assert.equal(v.link, "https://www.linkedin.com/jobs/view/4100000001/");
  const r = I.completarExistente(e, v);
  assert.deepEqual(r, { id, atualizada: true });
  assert.ok(dados.obterVaga(e, id).descricao_completa);
  assert.equal(e.vagas.length, 1);
  assert.equal(I.completarExistente(e, { ...v, link: "https://outro.example/x", cargo: "Outro" }), null);
});

test("marcador: descrição pelo bloco a seguir a 'About the job' quando não há zonas conhecidas", () => {
  const corpo = "<li>Build DCF models for clients across the Benelux region and support due diligence work.</li>".repeat(6);
  const { document } = linkedom(`<html><head><title>Analyst | Firma</title></head><body><nav>Menu Home Jobs</nav><div class="x1"><div><h2>About the job</h2></div><div class="x2"><ul>${corpo}</ul></div></div><footer>Cookies</footer></body></html>`);
  let aberto = null;
  const p = I.capturarPagina("https://app/", document, { location: { href: "https://careers.firma.example/1" }, getSelection: () => "", open: (u) => { aberto = u; return {}; } });
  assert.match(p.texto, /Build DCF models/);
  assert.ok(!/Cookies|Menu Home/.test(p.texto));
  assert.ok(aberto);
});
