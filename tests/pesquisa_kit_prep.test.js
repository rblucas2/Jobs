// Pesquisa (links e Jooble), kit de candidatura e preparação para entrevistas.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as dados from "../js/dados.js";
import { fila, linksCandidatura, respostasRapidas, checklist } from "../js/kit.js";
import { expressao, linksPesquisa, pesquisarJooble, pesquisasDoMercado, vagaDoJooble } from "../js/pesquisa.js";
import { areasTecnicas, gerarPreparacao, idiomaDaVaga, pitch } from "../js/preparacao.js";
import { cfg, estado, perfil } from "./comum.js";

test("expressão booleana com sinónimos e exclusões", () => {
  assert.equal(expressao("Valuation|Avaliação de empresas"), '(Valuation OR "Avaliação de empresas")');
  assert.equal(expressao("M&A", ["estágio"]), "M&A NOT (estágio)");
  assert.equal(expressao("Valuation|DCF", ["internship"], "google"), "(Valuation OR DCF) -internship");
});

test("links de pesquisa por país, com período e plataformas nacionais", () => {
  const pt = linksPesquisa("Valuation", "PT", { periodo: "dia", cidade: "Lisboa" });
  const li = pt.find((l) => l.plataforma === "LinkedIn").url;
  assert.match(li, /^https:\/\/www\.linkedin\.com\/jobs\/search\/\?keywords=Valuation&location=Lisboa&f_TPR=r86400$/);
  assert.match(pt.find((l) => l.plataforma === "Indeed PT").url, /^https:\/\/pt\.indeed\.com\/jobs\?q=Valuation&l=Lisboa&fromage=1$/);
  assert.ok(pt.some((l) => l.plataforma === "Net-Empregos"));
  assert.ok(!pt.some((l) => l.plataforma === "EURES"));
  const ch = linksPesquisa("Valuation", "CH");
  assert.match(ch.find((l) => l.plataforma === "jobs.ch").url, /jobs\.ch\/en\/vacancies\/\?term=Valuation/);
  assert.match(ch.find((l) => l.plataforma === "LinkedIn").url, /location=Switzerland&f_TPR=r604800/);
  assert.ok(ch.some((l) => l.plataforma === "EURES"));
  for (const cc of ["BE", "LU", "NL", "DE", "DK"]) assert.ok(linksPesquisa("M&A", cc).length >= 5, cc);
  for (const l of [...pt, ...ch]) assert.doesNotThrow(() => new URL(l.url));
});

test("pesquisas do mercado: áreas × países (× cidades em Portugal)", () => {
  const c = cfg();
  assert.equal(pesquisasDoMercado(c, "portugal").length, c.areas_alvo.length * 2); // Lisboa e Porto
  assert.equal(pesquisasDoMercado(c, "internacional").length, c.areas_alvo.length * 6);
  c.mercados.internacional.paises = ["LU", "CH"];
  assert.equal(pesquisasDoMercado(c, "internacional").length, c.areas_alvo.length * 2);
});

test("Jooble: pedido, conversão e erros explicados", async () => {
  const c = cfg();
  await assert.rejects(pesquisarJooble(c, { area: "Valuation", pais: "LU" }), /chave/);
  c.pesquisa.jooble_chave = "abc";
  let pedido;
  const ok = async (url, op) => { pedido = { url, corpo: JSON.parse(op.body) }; return { ok: true, status: 200, json: async () => ({ jobs: [
    { title: "<b>Valuation</b> Analyst", company: "Banco X", location: "Luxembourg", snippet: "Great&nbsp;role", link: "https://lu.jooble.org/desc/1", updated: "2026-11-20T10:00:00", salary: "60k" },
    { title: "Valuation Internship", company: "Y", location: "Luxembourg", link: "https://lu.jooble.org/desc/2" } ] }) }; };
  const vagas = await pesquisarJooble(c, { area: "Valuation|Avaliação", pais: "LU" }, ok);
  assert.equal(pedido.url, "https://jooble.org/api/abc"); assert.deepEqual(pedido.corpo, { keywords: "Valuation", location: "Luxembourg", page: "1" });
  assert.equal(vagas.length, 1); // "internship" está nas exclusões por defeito
  assert.deepEqual([vagas[0].cargo, vagas[0].empresa, vagas[0].pais, vagas[0].fonte, vagas[0].data_publicacao], ["Valuation Analyst", "Banco X", "LU", "Jooble", "2026-11-20"]);
  assert.match(vagas[0].descricao, /Great role/); assert.match(vagas[0].descricao, /60k/);
  await assert.rejects(pesquisarJooble(c, { area: "X", pais: "PT" }, async () => { throw new TypeError("Failed to fetch"); }), /CORS/);
  await assert.rejects(pesquisarJooble(c, { area: "X", pais: "PT" }, async () => ({ ok: false, status: 403 })), /recusou a chave/);
  assert.equal(vagaDoJooble({ title: "A", location: "" }, "DE").localizacao, "Alemanha");
});

test("kit: links de candidatura e respostas rápidas", () => {
  const c = cfg(); c.candidatura.pretensao_salarial = "40 000 € brutos/ano";
  const v = { cargo: "Analista", empresa: "Alfa", descricao: "Excel e Power BI", pais: "PT" };
  assert.equal(linksCandidatura(v)[0].rotulo, "Procurar a vaga no LinkedIn"); // sem link próprio
  assert.equal(linksCandidatura({ ...v, link_original: "https://x.pt/v" })[0].url, "https://x.pt/v");
  const r = Object.fromEntries(respostasRapidas(perfil(), c, v).map((x) => [x.rotulo, x.valor]));
  assert.equal(r.Nome, "Pessoa Exemplo"); assert.equal(r["Pretensão salarial"], "40 000 € brutos/ano");
  assert.equal(r["Cargo atual"], "Analista de Controlo de Gestão, Intermarché");
  assert.ok(r["Competências principais"].startsWith("Excel, Power BI"));
  assert.ok(!("Disponibilidade" in r)); // campos vazios não aparecem
});

test("kit: checklist e fila por prontidão", () => {
  const e = estado();
  const a = dados.inserirVaga(e, { cargo: "A", empresa: "X", localizacao: "Lisboa", chave_normalizada: "a", fonte: "Manual", descricao_completa: true });
  const b = dados.inserirVaga(e, { cargo: "B", empresa: "Y", localizacao: "Zürich", chave_normalizada: "b", fonte: "Manual" });
  const ch = checklist(e, dados.obterVaga(e, a));
  assert.equal(ch.find((x) => x.id === "descricao").feito, true); assert.equal(ch.find((x) => x.id === "cv").feito, false);
  assert.deepEqual(fila(e).map((x) => x.vaga.id), [a, b]);
  assert.deepEqual(fila(e, { mercado: "internacional" }).map((x) => x.vaga.id), [b]);
});

test("preparação: idioma, áreas técnicas, pitch com origem e perguntas", () => {
  const p = perfil();
  const v = { cargo: "Valuation Analyst", empresa: "Banco X", descricao: "DCF, WACC, transaction services support", pais: "LU" };
  assert.equal(idiomaDaVaga(v), "en"); assert.equal(idiomaDaVaga({ pais: "PT" }), "pt");
  assert.deepEqual(areasTecnicas(v).slice(0, 1), ["Valuation"]);
  const pit = pitch(p, v, "en");
  assert.ok(pit.every((f) => f.source_ids.every((id) => /^(resumo|exp)_/.test(id))));
  assert.ok(pit.some((f) => f.texto.includes("Intermarché")));
  const analise = { requisitos_cumpridos: [{ descricao: "Excel", dimensao: "competencias_tecnicas", evidencia_ids: ["comp_excel", "exp_intermarche_01"] }],
    lacunas: [{ descricao: "Bloomberg", dimensao: "competencias_tecnicas", evidencia_ids: [] }, { descricao: "Alemão (nível pedido ≈ C1)", dimensao: "linguas", evidencia_ids: [] }] };
  const prep = gerarPreparacao(p, v, analise);
  const cats = new Set(prep.perguntas.map((q) => q.categoria));
  assert.ok(cats.has("Comportamentais") && cats.has("Técnicas · Valuation") && cats.has("Sobre os requisitos da vaga") && cats.has("Lacunas (prepare uma resposta honesta)") && cats.has("Línguas"));
  const req = prep.perguntas.find((q) => q.categoria === "Sobre os requisitos da vaga");
  assert.deepEqual(req.base.map((b) => b.id), ["comp_excel", "exp_intermarche_01"]);
  assert.equal(new Set(prep.perguntas.map((q) => q.id)).size, prep.perguntas.length); // IDs únicos (para guardar notas)
  assert.ok(prep.pesquisa.every((l) => new URL(l.url)));
  assert.equal(gerarPreparacao(p, { cargo: "Controller", descricao: "budget e reporting", pais: "PT" }, null).perguntas[0].pergunta, "Fale-me de si.");
});
