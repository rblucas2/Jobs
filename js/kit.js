/* Kit de candidatura: tudo o que é preciso para se candidatar a uma vaga em poucos minutos.

   A app não submete candidaturas: as plataformas (LinkedIn, Indeed…) não o permitem por automação e
   exigem a sua sessão. O kit deixa pronto o link, o CV e a carta aprovados e as respostas aos campos
   habituais dos formulários, para copiar e colar. */
import * as dados from "./dados.js";
import { mercadoDe } from "./paises.js";
import { anosExperiencia } from "./perfil.js";
import { normalizar } from "./texto.js";
import { POR_CANDIDATAR } from "./tracker.js";

const enc = encodeURIComponent;

/** Link para se candidatar: o da vaga; se não houver, uma pesquisa pela vaga no LinkedIn e no Google. */
export function linksCandidatura(vaga) {
  const out = [];
  if (vaga.link_original || vaga.link_canonico) out.push({ rotulo: "Abrir o anúncio da vaga", url: vaga.link_original || vaga.link_canonico, principal: true });
  const q = `${vaga.cargo} ${vaga.empresa || ""}`.trim();
  out.push({ rotulo: "Procurar a vaga no LinkedIn", url: `https://www.linkedin.com/jobs/search/?keywords=${enc(q)}`, principal: !out.length });
  out.push({ rotulo: "Procurar a vaga no Google", url: `https://www.google.com/search?q=${enc(`${q} vaga candidatura`)}` });
  if (vaga.empresa) out.push({ rotulo: `Página de carreiras da ${vaga.empresa}`, url: `https://www.google.com/search?q=${enc(`${vaga.empresa} careers`)}` });
  return out;
}

function experienciaAtual(perfil) {
  const ordem = (e) => (e.data_fim === "atual" ? "9999" : e.data_fim || e.data_inicio || "");
  return [...(perfil.experiencia || [])].sort((a, b) => ordem(b).localeCompare(ordem(a)))[0] || null;
}

/** Respostas aos campos habituais dos formulários (só as que têm valor). */
export function respostasRapidas(perfil, cfg, vaga) {
  const dp = perfil.dados_pessoais || {};
  const cand = cfg.candidatura || {};
  const atual = experienciaAtual(perfil);
  const formacao = (perfil.formacao || [])[0];
  const termos = new Set(normalizar(`${vaga.cargo} ${vaga.descricao || ""}`).split(" ").filter((w) => w.length > 2));
  const comps = [...(perfil.competencias || [])].sort((a, b) => normalizar(b.nome).split(" ").some((w) => termos.has(w)) - normalizar(a.nome).split(" ").some((w) => termos.has(w)));
  const lista = [
    ["Nome", dp.nome], ["E-mail", dp.email], ["Telefone", dp.telefone], ["LinkedIn", dp.linkedin], ["Localização", dp.localizacao],
    ["Cargo atual", atual ? `${atual.cargo}, ${atual.empresa}` : ""],
    ["Anos de experiência", perfil.experiencia && perfil.experiencia.length ? String(Math.floor(anosExperiencia(perfil))) : ""],
    ["Formação", formacao ? `${formacao.grau}${formacao.instituicao ? ", " + formacao.instituicao : ""}` : ""],
    ["Línguas", (perfil.linguas || []).map((l) => `${l.nome}${l.nivel ? ` (${l.nivel})` : ""}`).join(", ")],
    ["Competências principais", comps.slice(0, 8).map((c) => c.nome).join(", ")],
    ["Pretensão salarial", cand.pretensao_salarial], ["Disponibilidade", cand.disponibilidade],
    ["Autorização de trabalho", cand.autorizacao_trabalho],
    ["Mobilidade", cand.mobilidade], ["Carta de condução", cand.carta_conducao], ["Motivação (base)", cand.nota_motivacao],
  ];
  return lista.filter(([, v]) => v && String(v).trim()).map(([rotulo, valor]) => ({ rotulo, valor: String(valor).trim() }));
}

/** Checklist da candidatura, com o estado de cada passo. */
export function checklist(estado, vaga) {
  const a = dados.ultimaAnalise(estado, vaga.id);
  const cvs = dados.listarCvs(estado, { vagaId: vaga.id });
  const kit = vaga.kit || {};
  return [
    { id: "descricao", rotulo: "Descrição completa colada", feito: !!vaga.descricao_completa },
    { id: "analise", rotulo: "Compatibilidade final analisada", feito: !!(a && !a.preliminar) },
    { id: "cv", rotulo: "CV adaptado aprovado", feito: cvs.some((c) => c.tipo === "cv" && c.estado === "aprovado") },
    { id: "carta", rotulo: "Carta de apresentação aprovada (opcional)", feito: cvs.some((c) => c.tipo === "carta" && c.estado === "aprovado"), opcional: true },
    { id: "respostas", rotulo: "Respostas do formulário revistas", feito: !!kit.respostas_revistas, manual: true },
    { id: "enviada", rotulo: "Candidatura enviada na plataforma", feito: !!vaga.data_candidatura },
  ];
}

export const prontidao = (lista) => {
  const obrig = lista.filter((x) => !x.opcional && x.id !== "enviada");
  return obrig.filter((x) => x.feito).length / obrig.length;
};

/** Fila de candidaturas: vagas por candidatar, das mais prontas e compatíveis para as menos. */
export function fila(estado, { mercado = "todos" } = {}) {
  return dados.listarVagas(estado)
    .filter((v) => v.estado === POR_CANDIDATAR && (mercado === "todos" || mercadoDe(v.pais) === mercado))
    .map((v) => { const ch = checklist(estado, v); return { vaga: v, checklist: ch, prontidao: prontidao(ch) }; })
    .sort((a, b) => b.prontidao - a.prontidao || (b.vaga.pontuacao_global ?? -1) - (a.vaga.pontuacao_global ?? -1));
}
