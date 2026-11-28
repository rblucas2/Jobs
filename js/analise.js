/* Análise da procura: funil, taxas de sucesso, tempos, evolução semanal e cortes por mercado,
   país, fonte, área e faixa de pontuação. Filtros: mercado e período (pela data de candidatura). */
import * as dados from "./dados.js";
import { mercadoDe, noMercado } from "./paises.js";
import { hojeISO, somarDias } from "./texto.js";
import { CANDIDATADO, DESCARTADA, ENTREVISTA, OFERTA, POR_CANDIDATAR, REJEITADO, tipoVaga } from "./tracker.js";

const pct = (a, b) => (b ? a / b : null);
const dias = (a, b) => Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 86400000);
const mediana = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export const respondeu = (v) => !!(v.data_resposta || v.data_entrevista || [ENTREVISTA, REJEITADO, OFERTA].includes(v.estado));
export const teveEntrevista = (v) => !!(v.data_entrevista || (v.entrevistas || []).length || v.estado === ENTREVISTA);
export const teveOferta = (v) => v.estado === OFERTA || (v.historico || []).some((h) => h.para === OFERTA);
const dataResposta = (v) => v.data_resposta || v.data_entrevista || null;

export function faixaPontuacao(p) {
  if (p == null) return "Sem pontuação";
  return p >= 70 ? "70–100" : p >= 50 ? "50–69" : "0–49";
}

/** Segunda-feira da semana de uma data ISO. */
export function inicioSemana(iso) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return hojeISO(d);
}

function corte(lista, chaveDe) {
  const grupos = new Map();
  for (const v of lista) {
    const k = chaveDe(v) || "—";
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(v);
  }
  return [...grupos.entries()].map(([chave, vs]) => {
    const r = vs.filter(respondeu).length, e = vs.filter(teveEntrevista).length, o = vs.filter(teveOferta).length;
    return { chave, candidaturas: vs.length, respostas: r, entrevistas: e, ofertas: o, taxa_resposta: pct(r, vs.length), taxa_entrevista: pct(e, vs.length) };
  }).sort((a, b) => b.candidaturas - a.candidaturas || String(a.chave).localeCompare(String(b.chave)));
}

/**
 * @param {object} opts  mercado: "todos" | "portugal" | "internacional"; periodo: dias (null = tudo); hoje: data ISO.
 */
export function analisar(estado, cfg, { mercado = "todos", periodo = null, hoje = hojeISO(), diasSemResposta = 21 } = {}) {
  const desde = periodo ? somarDias(hoje, -periodo) : null;
  const todas = dados.listarVagas(estado).filter((v) => noMercado(v, mercado));
  const recolhidas = todas.filter((v) => !desde || String(v.data_recolha).slice(0, 10) >= desde);
  const cand = todas.filter((v) => v.data_candidatura && (!desde || v.data_candidatura >= desde));

  const resp = cand.filter(respondeu), entr = cand.filter(teveEntrevista), ofer = cand.filter(teveOferta);
  const rejeit = cand.filter((v) => v.estado === REJEITADO);
  const tempos = cand.filter((v) => dataResposta(v)).map((v) => dias(v.data_candidatura, dataResposta(v))).filter((d) => d >= 0);
  const temposEntrevista = cand.filter((v) => v.data_entrevista).map((v) => dias(v.data_candidatura, v.data_entrevista)).filter((d) => d >= 0);

  // Candidaturas por semana (últimas 12 semanas, incluindo a atual).
  const semanaAtual = inicioSemana(hoje);
  const semanas = Array.from({ length: 12 }, (_, i) => somarDias(semanaAtual, -7 * (11 - i)));
  const porSemana = semanas.map((s) => ({ semana: s, candidaturas: todas.filter((v) => v.data_candidatura && inicioSemana(v.data_candidatura) === s).length,
    entrevistas: todas.filter((v) => v.data_entrevista && inicioSemana(v.data_entrevista) === s).length }));

  // Entrevistas (todas as rondas registadas).
  const rondas = cand.flatMap((v) => (v.entrevistas || []).map((e) => ({ ...e, vaga: v })));
  const porTipo = {};
  for (const r of rondas) porTipo[r.tipo] = (porTipo[r.tipo] || 0) + 1;
  const avaliacoes = rondas.map((r) => r.avaliacao).filter(Boolean);

  const semResposta = cand.filter((v) => v.estado === CANDIDATADO && !respondeu(v) && dias(v.data_candidatura, hoje) > diasSemResposta)
    .sort((a, b) => a.data_candidatura.localeCompare(b.data_candidatura));

  const meta = Number((cfg.pesquisa || {}).meta_semanal || 0);
  const estaSemana = todas.filter((v) => v.data_candidatura && inicioSemana(v.data_candidatura) === semanaAtual).length;

  return {
    filtros: { mercado, periodo, desde, hoje },
    funil: [
      { etapa: "Vagas recolhidas", n: recolhidas.length },
      { etapa: "Candidaturas", n: cand.length },
      { etapa: "Respostas", n: resp.length },
      { etapa: "Entrevistas", n: entr.length },
      { etapa: "Ofertas", n: ofer.length },
    ],
    totais: {
      ativas: todas.filter((v) => ![DESCARTADA, REJEITADO].includes(v.estado)).length,
      por_candidatar: todas.filter((v) => v.estado === POR_CANDIDATAR).length,
      candidaturas: cand.length, respostas: resp.length, entrevistas: entr.length, ofertas: ofer.length, rejeicoes: rejeit.length,
      rondas: rondas.length, a_aguardar: cand.filter((v) => v.estado === CANDIDATADO).length,
    },
    taxas: {
      candidatura: pct(cand.length, recolhidas.length), // das vagas recolhidas, quantas viraram candidatura
      resposta: pct(resp.length, cand.length), entrevista: pct(entr.length, cand.length), oferta: pct(ofer.length, cand.length),
      rejeicao: pct(rejeit.length, cand.length), entrevista_para_oferta: pct(ofer.length, entr.length),
    },
    tempos: { resposta_media: media(tempos), resposta_mediana: mediana(tempos), entrevista_mediana: mediana(temposEntrevista), n: tempos.length },
    por_semana: porSemana,
    meta: { semanal: meta, esta_semana: estaSemana, progresso: meta ? Math.min(1, estaSemana / meta) : null },
    cortes: {
      mercado: corte(cand, (v) => (mercadoDe(v.pais) === "portugal" ? "Portugal" : mercadoDe(v.pais) === "internacional" ? "Internacional" : "Outro / por identificar")),
      pais: corte(cand, (v) => v.pais || "—"),
      fonte: corte(cand, (v) => v.fonte),
      area: corte(cand, (v) => tipoVaga(v.cargo, cfg)),
      pontuacao: corte(cand, (v) => faixaPontuacao(v.pontuacao_global)),
    },
    entrevistas: { rondas: rondas.length, por_tipo: porTipo, avaliacao_media: media(avaliacoes),
      passou: rondas.filter((r) => r.resultado === "Passou").length, nao_passou: rondas.filter((r) => r.resultado === "Não passou").length },
    sem_resposta: semResposta,
  };
}
