// Histórico de fases, entrevistas com notas e análise da procura.
import assert from "node:assert/strict";
import { test } from "node:test";
import { analisar, faixaPontuacao, inicioSemana } from "../js/analise.js";
import * as dados from "../js/dados.js";
import * as entrevistas from "../js/entrevistas.js";
import * as tracker from "../js/tracker.js";
import { cfg, estado } from "./comum.js";

const HOJE = "2026-11-28";
let n = 0;
function vaga(e, extra = {}) {
  return dados.inserirVaga(e, { cargo: "Analista de Valuation", empresa: "Emp " + ++n, localizacao: "Lisboa", chave_normalizada: "k" + n, fonte: "LinkedIn", ...extra });
}

test("o histórico guarda cada mudança de fase e a data da primeira resposta", () => {
  const e = estado(), c = cfg(); const id = vaga(e);
  tracker.mudarEstado(e, c, id, tracker.CANDIDATADO, { data: "2026-11-01" });
  tracker.mudarEstado(e, c, id, tracker.ENTREVISTA, { data: "2026-11-08" });
  tracker.mudarEstado(e, c, id, tracker.OFERTA, { data: "2026-11-20" });
  const v = dados.obterVaga(e, id);
  assert.deepEqual(v.historico.map((h) => h.para), ["Candidatado", "Entrevista", "Oferta"]);
  assert.equal(v.data_resposta, "2026-11-08"); // a primeira resposta não é substituída pelas seguintes
});

test("registar uma entrevista avança a fase e guarda as notas", () => {
  const e = estado(), c = cfg(); const id = vaga(e);
  const eid = entrevistas.adicionar(e, c, id, { data: "2026-11-10", hora: "10:00", tipo: "Técnica", formato: "Vídeo", entrevistadores: "Ana (Manager)", notas: "Perguntaram por DCF.", avaliacao: 4 });
  let v = dados.obterVaga(e, id);
  assert.equal(v.estado, "Entrevista"); assert.equal(v.data_candidatura, "2026-11-10"); assert.equal(v.data_entrevista, "2026-11-10");
  assert.equal(v.entrevistas[0].notas, "Perguntaram por DCF.");
  entrevistas.adicionar(e, c, id, { data: "2026-11-20", tipo: "Final / Partner" });
  entrevistas.atualizar(e, id, eid, { resultado: "Passou", avaliacao: 9 });
  v = dados.obterVaga(e, id);
  assert.equal(v.entrevistas.length, 2); assert.equal(v.entrevistas[0].resultado, "Passou"); assert.equal(v.entrevistas[0].avaliacao, 5); // limitado a 1–5
  const { proximas, passadas } = entrevistas.todas(e, "2026-11-15");
  assert.equal(proximas.length, 1); assert.equal(passadas.length, 1);
  entrevistas.remover(e, id, eid);
  assert.equal(dados.obterVaga(e, id).entrevistas.length, 1);
});

test("numa fase final a entrevista fica registada sem mudar a fase", () => {
  const e = estado(), c = cfg(); const id = vaga(e);
  tracker.mudarEstado(e, c, id, tracker.CANDIDATADO, { data: "2026-11-01" });
  tracker.mudarEstado(e, c, id, tracker.REJEITADO, { data: "2026-11-05" });
  entrevistas.adicionar(e, c, id, { data: "2026-11-03", tipo: "Triagem RH" });
  assert.equal(dados.obterVaga(e, id).estado, "Rejeitado");
});

test("análise: funil, taxas, tempos e cortes", () => {
  const e = estado(), c = cfg();
  const a = vaga(e, { localizacao: "Lisboa" }), b = vaga(e, { localizacao: "Zürich", fonte: "Indeed" }), d = vaga(e, { localizacao: "Porto" }), f = vaga(e, { localizacao: "Luxembourg" });
  vaga(e); // recolhida mas sem candidatura
  dados.guardarAnalise(e, a, { pontuacao_global: 82, subpontuacoes: {}, requisitos_cumpridos: [], lacunas: [], preliminar: false }, 1);
  tracker.mudarEstado(e, c, a, tracker.CANDIDATADO, { data: "2026-11-02" });
  entrevistas.adicionar(e, c, a, { data: "2026-11-09", tipo: "Técnica", avaliacao: 4 });
  tracker.mudarEstado(e, c, a, tracker.OFERTA, { data: "2026-11-20" });
  tracker.mudarEstado(e, c, b, tracker.CANDIDATADO, { data: "2026-11-03" });
  tracker.mudarEstado(e, c, b, tracker.REJEITADO, { data: "2026-11-13" });
  tracker.mudarEstado(e, c, d, tracker.CANDIDATADO, { data: "2026-10-01" }); // sem resposta há muito tempo
  tracker.mudarEstado(e, c, f, tracker.CANDIDATADO, { data: "2026-11-25" });

  const r = analisar(e, c, { hoje: HOJE });
  assert.deepEqual(r.funil.map((x) => x.n), [5, 4, 2, 1, 1]);
  assert.equal(r.taxas.resposta, 0.5); assert.equal(r.taxas.entrevista, 0.25); assert.equal(r.taxas.oferta, 0.25);
  assert.equal(r.tempos.resposta_mediana, (7 + 10) / 2); // 7 dias (entrevista) e 10 dias (rejeição)
  assert.deepEqual(r.sem_resposta.map((v) => v.id), [d]);
  assert.deepEqual(r.cortes.mercado.map((x) => [x.chave, x.candidaturas]), [["Internacional", 2], ["Portugal", 2]]);
  assert.equal(r.cortes.pontuacao.find((x) => x.chave === "70–100").ofertas, 1);
  assert.equal(r.entrevistas.rondas, 1); assert.equal(r.entrevistas.avaliacao_media, 4);
  assert.equal(r.por_semana.length, 12); assert.equal(r.por_semana.at(-1).candidaturas, 1); // a da semana de 23/11

  const pt = analisar(e, c, { hoje: HOJE, mercado: "portugal" });
  assert.equal(pt.totais.candidaturas, 2);
  const recente = analisar(e, c, { hoje: HOJE, periodo: 30 });
  assert.equal(recente.totais.candidaturas, 3); // a de 1/10 fica de fora
  assert.equal(r.meta.semanal, 5); assert.equal(r.meta.esta_semana, 1);
});

test("auxiliares", () => {
  assert.equal(inicioSemana("2026-11-28"), "2026-11-23"); // sábado → segunda-feira
  assert.equal(inicioSemana("2026-11-23"), "2026-11-23");
  assert.equal(faixaPontuacao(70), "70–100"); assert.equal(faixaPontuacao(null), "Sem pontuação");
});
