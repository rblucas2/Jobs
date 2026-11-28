/* Análise da procura (separador do ecrã Candidaturas e entrada própria no PC).
   Gráficos de uma só série, na cor da marca (magnitude), com o valor no título de cada marca. */
import { analisar } from "../analise.js";
import { nomePais, PAISES } from "../paises.js";
import { avatar, card, cfg, dataCurta, el, estado, guardarUi, icone, irPara, percent, render, separadores, ui } from "./comum.js";

const kpi = (ic, k, v, d) => el("div", { class: "kpi" }, [el("div", { class: "k" }, [icone(ic), k]), el("div", { class: "v", text: v }), d ? el("div", { class: "d", text: d }) : null]);
const diasTxt = (x) => (x == null ? "—" : `${Math.round(x)} dia${Math.round(x) === 1 ? "" : "s"}`);

function funil(r) {
  const max = Math.max(1, ...r.funil.map((f) => f.n));
  return el("div", { class: "funil" }, r.funil.map((f, i) => {
    const conv = i > 0 && r.funil[i - 1].n ? f.n / r.funil[i - 1].n : null;
    return el("div", { class: "funil-l", title: `${f.etapa}: ${f.n}${conv != null ? ` (${percent(conv)} da etapa anterior)` : ""}` }, [
      el("span", { class: "funil-n", text: f.etapa }),
      el("div", { class: "funil-t" }, [el("i", { style: `width:${Math.max(f.n ? 2 : 0, (100 * f.n) / max)}%` })]),
      el("b", { class: "num", text: f.n }), el("span", { class: "funil-c tiny faint", text: conv != null ? `${percent(conv)}` : "" }),
    ]);
  }));
}

function semanas(r) {
  const max = Math.max(1, ...r.por_semana.map((s) => s.candidaturas));
  const fmt = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
  return el("div", {}, [
    el("div", { class: "barras", role: "img", "aria-label": "Candidaturas por semana nas últimas 12 semanas" }, r.por_semana.map((s) =>
      el("div", { class: "barra", title: `Semana de ${fmt(s.semana)}: ${s.candidaturas} candidatura(s), ${s.entrevistas} entrevista(s)` }, [
        el("span", { class: "v num", text: s.candidaturas || "" }), el("i", { style: `height:${s.candidaturas ? Math.max(4, (100 * s.candidaturas) / max) : 0}%` }),
      ]))),
    el("div", { class: "barras-eixo" }, [el("span", { text: fmt(r.por_semana[0].semana) }), el("span", { text: "esta semana" })]),
  ]);
}

function tabelaCorte(linhas, rotulo, nomeDe = (k) => k) {
  if (!linhas.length) return el("div", { class: "empty", text: "Ainda sem candidaturas." });
  const maxTaxa = 1;
  return el("div", { class: "tabela", role: "table" }, [
    el("div", { class: "tr th", role: "row" }, [el("span", { text: rotulo }), el("span", { class: "num", text: "Cand." }), el("span", { class: "num", text: "Resp." }), el("span", { class: "num", text: "Entrev." }), el("span", { text: "% entrev." })]),
    ...linhas.map((l) => el("div", { class: "tr", role: "row" }, [
      el("span", { class: "truncate", text: nomeDe(l.chave) }), el("span", { class: "num", text: l.candidaturas }), el("span", { class: "num", text: l.respostas }), el("span", { class: "num", text: l.entrevistas }),
      el("span", { class: "row", style: "gap:8px", title: `${percent(l.taxa_entrevista)} das candidaturas com entrevista` }, [el("div", { class: "track grow" }, [el("i", { style: `width:${(100 * (l.taxa_entrevista || 0)) / maxTaxa}%` })]), el("span", { class: "num tiny", text: percent(l.taxa_entrevista) })]),
    ])),
  ]);
}

export function corpoAnalise() {
  const e = estado(), c = cfg();
  const periodo = ui.analisePeriodo === null || ui.analisePeriodo === "tudo" ? null : Number(ui.analisePeriodo) || null;
  const r = analisar(e, c, { mercado: ui.mercado, periodo });
  const t = r.taxas;
  const per = separadores([["30", "30 dias"], ["90", "90 dias"], ["365", "12 meses"], ["tudo", "Tudo"]], periodo ? String(periodo) : "tudo",
    (k) => { ui.analisePeriodo = k === "tudo" ? null : Number(k); guardarUi(); render(); });

  if (!r.totais.candidaturas && !r.funil[0].n) {
    return el("div", { class: "stack" }, [per, el("div", { class: "card" }, [el("div", { class: "empty-state" }, [el("div", { class: "ic" }, [icone("chart")]), el("h3", { text: "Ainda sem dados" }), el("p", { text: "A análise aparece assim que tiver vagas e candidaturas registadas neste mercado e período." })])])]);
  }

  return el("div", { class: "stack" }, [
    per,
    el("div", { class: "kpis" }, [
      kpi("send", "Candidaturas", r.totais.candidaturas, `${r.totais.a_aguardar} a aguardar resposta`),
      kpi("trend", "Taxa de resposta", percent(t.resposta), `${r.totais.respostas} responderam`),
      kpi("chat", "Taxa de entrevista", percent(t.entrevista), `${r.totais.entrevistas} candidatura(s) · ${r.totais.rondas} ronda(s)`),
      kpi("award", "Taxa de oferta", percent(t.oferta), `${r.totais.ofertas} oferta(s) · ${percent(t.entrevista_para_oferta)} das entrevistas`),
    ]),
    el("div", { class: "bento", style: "grid-template-columns:repeat(auto-fit,minmax(300px,1fr))" }, [
      card("Funil", [funil(r), el("p", { class: "tiny faint", style: "margin-top:10px", text: "À direita: conversão face à etapa anterior." })], { icone: "layers" }),
      card("Candidaturas por semana", [semanas(r),
        r.meta.semanal ? el("div", { style: "margin-top:14px" }, [el("div", { class: "row tiny", style: "margin-bottom:6px" }, [el("b", { text: "Meta semanal" }), el("span", { class: "spacer" }), el("span", { class: "num", text: `${r.meta.esta_semana} de ${r.meta.semanal}` })]),
          el("div", { class: "progress" }, [el("i", { style: `width:${Math.round(r.meta.progresso * 100)}%` })])]) : null,
      ], { icone: "chart" }),
    ]),
    el("div", { class: "kpis" }, [
      kpi("clock", "Tempo até resposta", diasTxt(r.tempos.resposta_mediana), r.tempos.n ? `mediana de ${r.tempos.n} resposta(s)` : "sem respostas ainda"),
      kpi("calendar", "Tempo até entrevista", diasTxt(r.tempos.entrevista_mediana), "mediana, desde a candidatura"),
      kpi("star", "Como correram", r.entrevistas.avaliacao_media ? `${r.entrevistas.avaliacao_media.toFixed(1)} / 5` : "—", `${r.entrevistas.passou} passou · ${r.entrevistas.nao_passou} não passou`),
      kpi("xCircle", "Taxa de rejeição", percent(t.rejeicao), `${r.totais.rejeicoes} rejeição(ões)`),
    ]),
    el("div", { class: "bento", style: "grid-template-columns:repeat(auto-fit,minmax(340px,1fr))" }, [
      card("Por mercado", [tabelaCorte(r.cortes.mercado, "Mercado")], { icone: "globe" }),
      card("Por país", [tabelaCorte(r.cortes.pais, "País", (k) => (PAISES[k] ? `${PAISES[k].bandeira} ${PAISES[k].nome}` : nomePais(k === "—" ? null : k)))], { icone: "flag" }),
      card("Por fonte", [tabelaCorte(r.cortes.fonte, "Fonte")], { icone: "inbox" }),
      card("Por área", [tabelaCorte(r.cortes.area, "Área")], { icone: "target" }),
      card("Por pontuação de compatibilidade", [tabelaCorte(r.cortes.pontuacao, "Pontuação"), el("p", { class: "tiny faint", style: "margin-top:8px", text: "Mostra se as vagas com pontuação mais alta lhe dão, de facto, mais entrevistas." })], { icone: "target" }),
      card("Entrevistas por tipo", [Object.keys(r.entrevistas.por_tipo).length ? el("div", {}, Object.entries(r.entrevistas.por_tipo).sort((a, b) => b[1] - a[1]).map(([k, n]) => el("div", { class: "item" }, [el("span", { class: "grow small", text: k }), el("b", { class: "num", text: n })])))
        : el("div", { class: "empty", text: "Ainda sem entrevistas registadas." })], { icone: "chat" }),
    ]),
    card(`Sem resposta há mais de 3 semanas (${r.sem_resposta.length})`, r.sem_resposta.length ? [el("div", {}, r.sem_resposta.map((v) => el("div", { class: "item click", onclick: () => irPara("vaga", { vagaId: v.id }) }, [
      avatar(v.empresa || v.cargo, "sm"), el("div", { class: "grow" }, [el("div", { class: "t", text: v.cargo }), el("div", { class: "s", text: `${v.empresa} · candidatura ${dataCurta(v.data_candidatura)}` })]), icone("right")])))]
      : [el("div", { class: "empty", text: "Nenhuma. Boa!" })], { icone: "bell", sub: "considere um follow-up ou dê-as como sem resposta" }),
  ]);
}
