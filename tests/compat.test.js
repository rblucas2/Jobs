// M3 — grelha, regra de corte, pontuação preliminar e saneamento da saída do modelo.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as compat from "../js/compat.js";
import { cfg, HOJE, perfil } from "./comum.js";

const DESC = `Analista de Valuation (m/f) — Lisboa.
Requisitos obrigatórios: Mestrado em Finanças; mínimo de 2 anos de experiência; Excel avançado.
Inglês fluente obrigatório. Valorizamos conhecimentos de Power BI e Bloomberg.`;
const vaga = (x = {}) => ({ cargo: "Analista de Valuation", empresa: "Consultora Alfa", localizacao: "Lisboa", descricao: DESC, descricao_completa: true, ...x });
const sub = (o) => ({ requisitos_obrigatorios: null, experiencia: null, competencias_tecnicas: null, linguas: null, localizacao_condicoes: null, alinhamento_areas: null, ...o });

test("pontuação global usa os pesos", () => {
  const r = compat.pontuar(cfg(), { subpontuacoes: sub({ requisitos_obrigatorios: 100, experiencia: 50, competencias_tecnicas: 50, linguas: 100, localizacao_condicoes: 100, alinhamento_areas: 0 }), requisitos: [], resumo: "" }, false, "x");
  assert.equal(r.pontuacao_global, 75);
});
test("dimensões sem dados saem da ponderação", () => {
  const r = compat.pontuar(cfg(), { subpontuacoes: sub({ localizacao_condicoes: 100, alinhamento_areas: 0 }), requisitos: [], resumo: "" }, false, "x");
  assert.equal(r.pontuacao_global, Math.round((100 * 10) / 15));
  // sem descrição completa a pontuação é provisória e limitada
  const p = compat.pontuar(cfg(), { subpontuacoes: sub({ localizacao_condicoes: 100, alinhamento_areas: 100 }), requisitos: [], resumo: "" }, true, "x");
  assert.equal(p.pontuacao_global, compat.LIMITE_PRELIMINAR);
});
test("regra de corte limita a 49", () => {
  const r = compat.pontuar(cfg(), { subpontuacoes: sub({ requisitos_obrigatorios: 100, experiencia: 100, competencias_tecnicas: 100, linguas: 0, localizacao_condicoes: 100, alinhamento_areas: 100 }),
    requisitos: [{ descricao: "Alemão", dimensao: "linguas", obrigatorio: true, eliminatorio: true, cumprido: false, evidencia_ids: [] }], resumo: "" }, false, "x");
  assert.equal(r.pontuacao_global, 49); assert.ok(r.eliminatoria_falhada);
});
test("saneamento remove evidências inexistentes", () => {
  const a = compat.sanear({ subpontuacoes: sub({ requisitos_obrigatorios: 100 }), resumo: "", requisitos: [
    { descricao: "SAP", dimensao: "competencias_tecnicas", obrigatorio: true, cumprido: true, evidencia_ids: ["comp_sap_inventado"], justificacao: "" },
    { descricao: "Excel", dimensao: "competencias_tecnicas", obrigatorio: true, cumprido: true, evidencia_ids: ["comp_excel"], justificacao: "" },
  ] }, perfil());
  assert.deepEqual(a.requisitos.map((r) => r.cumprido), [false, true]);
  assert.equal(a.subpontuacoes.requisitos_obrigatorios, 50);
});
test("regras detetam requisitos e evidências", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga(), HOJE);
  const por = Object.fromEntries(a.requisitos.map((r) => [r.descricao.split(" (")[0], r]));
  assert.ok(por["Inglês"].cumprido && por["Inglês"].eliminatorio); assert.deepEqual(por["Inglês"].evidencia_ids, ["ling_ingles"]);
  assert.ok(por.Excel.cumprido && por.Excel.obrigatorio);
  assert.equal(por.Bloomberg.cumprido, false);
  assert.ok(por.Mestrado.cumprido); assert.deepEqual(por.Mestrado.evidencia_ids, ["form_nova_sbe"]);
  assert.ok(por["2+ anos de experiência"].cumprido);
  assert.equal(a.subpontuacoes.localizacao_condicoes, 100); assert.equal(a.subpontuacoes.alinhamento_areas, 100);
});
test("língua obrigatória em falta aplica o corte", async () => {
  const r = await compat.analisarVaga(cfg(), perfil(), vaga({ descricao: DESC + "\nAlemão fluente obrigatório." }), { usarLLM: false, hoje: HOJE });
  assert.ok(r.eliminatoria_falhada && r.pontuacao_global <= 49);
  assert.ok(r.lacunas.some((l) => l.descricao.includes("Alemão")));
});
test("vaga só com o resumo do alerta é preliminar", async () => {
  const r = await compat.analisarVaga(cfg(), perfil(), vaga({ descricao: "Consultora Alfa · Lisboa", descricao_completa: false }), { usarLLM: false, hoje: HOJE });
  assert.ok(r.preliminar); assert.equal(r.metodo, "regras");
});
test("localização fora do alvo", () => {
  assert.equal(compat.analisarPorRegras(cfg(), perfil(), vaga({ localizacao: "Faro", descricao: "Analista de Valuation em Faro." }), HOJE).subpontuacoes.localizacao_condicoes, 0);
});
test("resposta do modelo é validada", () => {
  assert.throws(() => compat.validarAnalise({ subpontuacoes: { linguas: 150 }, requisitos: [], resumo: "" }), /inválida/);
  assert.throws(() => compat.validarAnalise({ subpontuacoes: {}, requisitos: [{ descricao: "x", dimensao: "inventada" }] }), /inválido/);
  const ok = compat.validarAnalise({ subpontuacoes: { linguas: 80 }, requisitos: [{ descricao: "Inglês", dimensao: "linguas", cumprido: true, evidencia_ids: ["ling_ingles"] }], resumo: "ok" });
  assert.equal(ok.subpontuacoes.linguas, 80); assert.equal(ok.subpontuacoes.experiencia, null);
});

// ---------------------------------------------------------------- correções às regras (01/12/2026)

const reqPor = (a, nome) => a.requisitos.find((r) => r.descricao.startsWith(nome));

test("português nativo cumpre um pedido de C2; língua 'is a plus' não é eliminatória", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ cargo: "Senior Associate - Valuation", descricao:
    "Requirements:\n- Fluent English (C1) and Portuguese (C2).\n- French is a plus.\n- At least 2 years of experience in valuation." }), HOJE);
  const pt = reqPor(a, "Português"), en = reqPor(a, "Inglês"), frn = reqPor(a, "Francês");
  assert.ok(pt.cumprido, pt.justificacao); assert.match(pt.descricao, /C2/);
  assert.ok(en.cumprido); assert.match(en.descricao, /C1/);
  assert.ok(!frn.cumprido && !frn.obrigatorio && !frn.eliminatorio);
});

test("o nível de cada língua é o que está junto dela, não o primeiro da frase", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ descricao: "Languages: English C1 and German B1 required." }), HOJE);
  assert.match(reqPor(a, "Inglês").descricao, /C1/);
  assert.match(reqPor(a, "Alemão").descricao, /B1/);
});

test("língua no perfil sem nível: não é eliminatória e pede para indicar o nível", () => {
  const p = perfil(); p.linguas = [{ id: "ling_portugues", nome: "Português", nivel: "" }];
  const a = compat.analisarPorRegras(cfg(), p, vaga({ descricao: "Português nativo obrigatório." }), HOJE);
  const r = reqPor(a, "Português");
  assert.ok(!r.cumprido && !r.eliminatorio); assert.match(r.justificacao, /nível não indicado/);
  p.linguas = [{ id: "ling_pt", nome: "Português", nivel: "língua materna" }];
  assert.ok(reqPor(compat.analisarPorRegras(cfg(), p, vaga({ descricao: "Português nativo obrigatório." }), HOJE), "Português").cumprido);
});

test("secções: 'Requirements' é obrigatório, 'Nice to have' não", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ descricao: "Requirements:\n- Excel\n- SAP\nNice to have:\n- Bloomberg\n- CFA" }), HOJE);
  assert.ok(reqPor(a, "SAP").obrigatorio); assert.ok(reqPor(a, "Excel").obrigatorio);
  assert.ok(!reqPor(a, "Bloomberg").obrigatorio); assert.ok(!reqPor(a, "CFA").obrigatorio);
});

test("anos só contam em frases sobre experiência", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ descricao: "Founded 120 years ago, with 25 years in Portugal. Contract of 2 years." }), HOJE);
  assert.ok(!a.requisitos.some((r) => /anos de experiência/.test(r.descricao)));
});

test("título em inglês reconhece a experiência em português (conceitos)", () => {
  const p = perfil();
  p.experiencia[0].cargo = "Analista de Avaliação de Empresas";
  const a = compat.analisarPorRegras(cfg(), p, vaga({ cargo: "Valuation Associate", descricao: "" }), HOJE);
  assert.equal(a.subpontuacoes.experiencia, 100);
  const b = compat.analisarPorRegras(cfg(), perfil(), vaga({ cargo: "Tax Consultant", descricao: "" }), HOJE);
  assert.equal(b.subpontuacoes.experiencia, 0);
});

test("senioridade do título sem anos explícitos", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ cargo: "Finance Director", descricao: "" }), HOJE);
  const r = reqPor(a, "Senioridade");
  assert.ok(r && !r.cumprido && !r.obrigatorio);
});

test("anúncio em alemão indica a língua; 'Licenciatura ou Mestrado' pede a licenciatura", () => {
  const de = "Wir suchen für unser Team in Frankfurt eine engagierte Persönlichkeit. Sie unterstützen die Bewertung von Unternehmen und die Erstellung von Berichten für unsere Mandanten. " +
    "Ihre Aufgaben sind vielfältig und Sie arbeiten mit einem internationalen Team zusammen. Wir bieten Ihnen eine attraktive Vergütung und flexible Arbeitszeiten mit der Möglichkeit zu Home Office.";
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ cargo: "Analyst Valuation", descricao: de }), HOJE);
  const r = reqPor(a, "Alemão");
  assert.ok(r && !r.cumprido && !r.eliminatorio);
  const b = compat.analisarPorRegras(cfg(), perfil(), vaga({ descricao: "Licenciatura ou Mestrado em Economia ou Gestão." }), HOJE);
  assert.ok(reqPor(b, "Licenciatura").cumprido);
});

test("oração a oração: 'Fluent English is required; French is a plus'; Master's degree pede mestrado; FP&A ≈ controlo de gestão", () => {
  const a = compat.analisarPorRegras(cfg(), perfil(), vaga({ descricao: "Your profile:\n- Master's degree in Finance or equivalent.\n- Fluent English is required; French is a plus.\n- Advanced Excel; Capital IQ is a plus.\n- Experience in FP&A." }), HOJE);
  const en = reqPor(a, "Inglês"), frn = reqPor(a, "Francês");
  assert.ok(en.obrigatorio && en.eliminatorio && en.cumprido);
  assert.ok(!frn.obrigatorio && /B1/.test(frn.descricao));
  assert.ok(reqPor(a, "Mestrado")); assert.ok(!reqPor(a, "Licenciatura"));
  assert.ok(reqPor(a, "Excel").obrigatorio); assert.ok(!reqPor(a, "Capital IQ").obrigatorio);
  assert.ok(reqPor(a, "FP&A").cumprido, "controlo de gestão no perfil");
});
