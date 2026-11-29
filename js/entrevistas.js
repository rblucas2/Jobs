/* Entrevistas de cada candidatura: rondas com data, tipo, formato, entrevistadores, notas,
   perguntas que fizeram, avaliação pessoal, próximo passo e resultado. */
import * as dados from "./dados.js";
import { hojeISO, uid } from "./texto.js";
import * as tracker from "./tracker.js";

export const TIPOS = ["Triagem RH", "Técnica", "Case study", "Comportamental", "Com o manager", "Final / Partner", "Outra"];
export const FORMATOS = ["Vídeo", "Telefone", "Presencial"];
export const RESULTADOS = ["Por saber", "Passou", "Não passou"];

const limpo = (e) => ({
  data: e.data || hojeISO(), hora: e.hora || "", tipo: TIPOS.includes(e.tipo) ? e.tipo : "Outra",
  formato: FORMATOS.includes(e.formato) ? e.formato : "Vídeo", entrevistadores: e.entrevistadores || "",
  notas: e.notas || "", perguntas: e.perguntas || "", avaliacao: e.avaliacao ? Math.max(1, Math.min(5, Number(e.avaliacao))) : null,
  proximo_passo: e.proximo_passo || "", resultado: RESULTADOS.includes(e.resultado) ? e.resultado : "Por saber",
});

export const listar = (vaga) => [...(vaga.entrevistas || [])].sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`));

/** Regista uma entrevista. Se a vaga ainda estava "Por candidatar" ou "Candidatado", passa a "Entrevista"
 *  (registando também a candidatura, se faltava). Em fases finais a entrevista só fica registada. */
export function adicionar(estado, cfg, vagaId, e) {
  const v = dados.obterVaga(estado, vagaId);
  const nova = { id: uid(), ...limpo(e) };
  if (v.estado === tracker.POR_CANDIDATAR) tracker.mudarEstado(estado, cfg, vagaId, tracker.CANDIDATADO, { data: nova.data });
  if (dados.obterVaga(estado, vagaId).estado === tracker.CANDIDATADO) tracker.mudarEstado(estado, cfg, vagaId, tracker.ENTREVISTA, { data: nova.data });
  const atual = dados.obterVaga(estado, vagaId);
  const campos = { entrevistas: [...(atual.entrevistas || []), nova] };
  if (!atual.data_entrevista || nova.data < atual.data_entrevista) campos.data_entrevista = nova.data;
  dados.atualizarCandidatura(estado, vagaId, campos);
  return nova.id;
}

export function atualizar(estado, vagaId, id, e) {
  const v = dados.obterVaga(estado, vagaId);
  const lista = (v.entrevistas || []).map((x) => (x.id === id ? { ...x, ...limpo({ ...x, ...e }) } : x));
  dados.atualizarCandidatura(estado, vagaId, { entrevistas: lista });
}

export function remover(estado, vagaId, id) {
  const v = dados.obterVaga(estado, vagaId);
  dados.atualizarCandidatura(estado, vagaId, { entrevistas: (v.entrevistas || []).filter((x) => x.id !== id) });
}

/** Todas as entrevistas, com a vaga, separadas em próximas (hoje ou depois) e passadas. */
export function todas(estado, hoje = hojeISO()) {
  const out = [];
  for (const v of estado.vagas) for (const e of v.entrevistas || []) out.push({ ...e, vaga: v });
  out.sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`));
  return { proximas: out.filter((e) => e.data >= hoje), passadas: out.filter((e) => e.data < hoje).reverse() };
}
