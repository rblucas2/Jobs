/* Separadores da vaga: kit de candidatura, entrevistas (com notas) e preparação para entrevistas. */
import { gerarDocx, nomeFicheiro, prepararExportacao } from "../cv.js";
import * as dados from "../dados.js";
import * as entrevistas from "../entrevistas.js";
import { checklist, linksCandidatura, prontidao, respostasRapidas } from "../kit.js";
import { perfilValidado } from "../perfil.js";
import { gerarPreparacao } from "../preparacao.js";
import { cartaoPreencher } from "./importar.js";
import * as tracker from "../tracker.js";
import { botao, card, carregarScript, CDN, cfg, chip, copiar, dataCurta, download, el, estado, icone, irPara, mut, render, toast, ui, vazio } from "./comum.js";

// ---------------------------------------------------------------- kit de candidatura

/** Descarrega o Word de um documento aprovado (valida e liga-o à vaga no tracker). */
async function descarregarWord(cvId) {
  const e = estado(), reg = dados.obterCv(e, cvId);
  const blocos = mut((s, c) => prepararExportacao(s, c, cvId));
  await carregarScript(CDN.docx);
  download(await gerarDocx(blocos, cfg().cv.modelo), nomeFicheiro(reg, dados.obterVaga(e, reg.vaga_id)) + ".docx");
}

export function kitVaga(v) {
  const e = estado(), c = cfg();
  const perfil = perfilValidado(e, c);
  const lista = checklist(e, v);
  const prontos = prontidao(lista);
  const cvAprov = dados.listarCvs(e, { vagaId: v.id, estado: "aprovado" });
  const links = linksCandidatura(v);

  const passos = card("Antes de se candidatar", [
    el("div", { class: "progress", style: "margin-bottom:12px" }, [el("i", { class: prontos < 1 ? "warn" : "", style: `width:${Math.round(prontos * 100)}%` })]),
    ...lista.map((x) => el("div", { class: "req" }, [
      el("div", { class: "ic " + (x.feito ? "ok" : "no"), style: x.feito ? "" : "background:var(--surface-2);color:var(--ink-3)" }, [icone(x.feito ? "check" : "clock")]),
      el("div", { class: "grow" }, [el("div", { class: "t", style: "font-weight:600", text: x.rotulo })]),
      x.manual && !x.feito ? botao("Feito", () => mut((s) => dados.atualizarCandidatura(s, v.id, { kit: { ...(v.kit || {}), respostas_revistas: true } })), "btn btn-sm") : null,
      x.id === "cv" && !x.feito ? botao("Gerar", () => { ui.vagaTab = "resumo"; render(); }, "btn btn-sm btn-ghost") : null,
    ])),
  ], { icone: "checks", sub: `${Math.round(prontos * 100)}% pronto` });

  const candidatar = card("Candidatar-se", [
    el("p", { class: "small muted", style: "margin-bottom:12px", text: "A candidatura é submetida por si, na plataforma da vaga: LinkedIn, Indeed e os sites das empresas não permitem que outra aplicação o faça (e exigem a sua conta). Aqui tem tudo pronto para o fazer em poucos minutos." }),
    el("div", { class: "stack-sm" }, links.map((l) => el("a", { class: "btn " + (l.principal ? "btn-primary" : ""), href: l.url, target: "_blank", rel: "noopener", style: "justify-content:flex-start" }, [icone(l.principal ? "send" : "search"), el("span", { class: "grow", style: "text-align:left", text: l.rotulo }), icone("external", 14)]))),
    cvAprov.length ? el("div", { class: "section", text: "Documentos aprovados" }) : el("div", { class: "card tint tiny row", style: "margin-top:12px;padding:12px" }, [icone("alert"), el("span", { text: "Ainda não há CV aprovado para esta vaga. Gere-o e aprove-o no separador Resumo." })]),
    ...cvAprov.map((d) => el("div", { class: "item" }, [icone(d.tipo === "carta" ? "mail" : "file"), el("div", { class: "grow" }, [el("div", { class: "t", text: d.tipo === "carta" ? "Carta de apresentação" : "CV adaptado" }), el("div", { class: "s", text: `aprovado ${dataCurta(d.data_aprovacao)}` })]),
      botao("Word", () => descarregarWord(d.id), "btn btn-sm", { icone: "download", disabled: !c.cv.modelo_aprovado }), botao("Ver", () => irPara("cv", { cvId: d.id, cvTab: "prev" }), "btn btn-sm btn-ghost")])),
    el("div", { class: "row", style: "margin-top:14px" }, [el("span", { class: "spacer" }),
      v.data_candidatura ? chip(`Candidatura enviada ${dataCurta(v.data_candidatura)}`, "good", "check")
        : botao("Já me candidatei", () => {
          const cvId = (cvAprov.find((d) => d.tipo === "cv") || {}).id;
          mut((s, cc) => tracker.mudarEstado(s, cc, v.id, tracker.CANDIDATADO, { cvId }));
          toast(`Candidatura registada · follow-up em ${c.tracker.dias_followup} dias`);
        }, "btn btn-primary", { icone: "check", disabled: v.estado !== tracker.POR_CANDIDATAR })]),
  ], { icone: "send" });

  const respostas = perfil ? respostasRapidas(perfil, c, v) : [];
  const formulario = card("Respostas para o formulário", [
    el("p", { class: "tiny muted", style: "margin-bottom:10px", text: "Toque para copiar. Os dados vêm do perfil-base validado e dos dados de candidatura (Definições → Candidaturas)." }),
    respostas.length ? el("div", {}, respostas.map((r) => el("div", { class: "item click", onclick: () => copiar(r.valor, `${r.rotulo} copiado`), title: "Copiar" }, [
      el("div", { class: "grow" }, [el("div", { class: "s", text: r.rotulo }), el("div", { class: "t", style: "font-weight:550;white-space:pre-wrap", text: r.valor })]), icone("copy")]))) : el("div", { class: "empty", text: "Valide o perfil-base para preparar as respostas." }),
    botao("Preencher pretensão salarial, disponibilidade…", () => document.getElementById("btnDefinicoes").click(), "btn btn-sm btn-ghost", { icone: "settings", style: "margin-top:8px" }),
  ], { icone: "copy" });

  return el("div", { class: "stack" }, [candidatar, passos, formulario, cartaoPreencher({ compacto: true })]);
}

// ---------------------------------------------------------------- entrevistas

export function folhaEntrevista(v, existente) {
  const e0 = existente || { data: UI.todayISO(), tipo: "Triagem RH", formato: "Vídeo", resultado: "Por saber" };
  const f = {
    data: UI.field("Data", { type: "date", value: e0.data }), hora: UI.field("Hora", { type: "time", value: e0.hora || "" }),
    tipo: UI.field("Tipo", { type: "select", value: e0.tipo, options: entrevistas.TIPOS }), formato: UI.field("Formato", { type: "select", value: e0.formato, options: entrevistas.FORMATOS }),
    entrevistadores: UI.field("Entrevistadores", { value: e0.entrevistadores || "", placeholder: "Nome e função" }),
    perguntas: UI.field("Perguntas que fizeram", { type: "textarea", rows: 3, value: e0.perguntas || "" }),
    notas: UI.field("Notas", { type: "textarea", rows: 4, value: e0.notas || "", placeholder: "Como correu, o que reter, sinais da empresa…" }),
    proximo: UI.field("Próximo passo", { value: e0.proximo_passo || "", placeholder: "ex.: case study na próxima semana" }),
    resultado: UI.field("Resultado", { type: "select", value: e0.resultado, options: entrevistas.RESULTADOS }),
  };
  let aval = e0.avaliacao || null;
  const estrelas = el("div", { class: "row", style: "gap:2px" });
  const desenhar = () => estrelas.replaceChildren(...[1, 2, 3, 4, 5].map((n) => el("button", { class: "btn btn-icon btn-ghost btn-sm estrela" + (aval && n <= aval ? " on" : ""), "aria-label": `${n} de 5`, onclick: () => { aval = aval === n ? null : n; desenhar(); } }, [icone("star")])));
  desenhar();
  const s = UI.sheet(existente ? "Editar entrevista" : "Nova entrevista", [
    el("div", { class: "grid-2" }, [f.data, f.hora]), el("div", { class: "grid-2" }, [f.tipo, f.formato]), f.entrevistadores, f.perguntas, f.notas,
    el("div", { class: "field" }, [el("span", { text: "Como acha que correu" }), estrelas]), el("div", { class: "grid-2" }, [f.proximo, f.resultado]),
    botao("Guardar", () => {
      const d = { data: f.data.input.value, hora: f.hora.input.value, tipo: f.tipo.input.value, formato: f.formato.input.value, entrevistadores: f.entrevistadores.input.value,
        perguntas: f.perguntas.input.value, notas: f.notas.input.value, proximo_passo: f.proximo.input.value, resultado: f.resultado.input.value, avaliacao: aval };
      mut((st, c) => (existente ? entrevistas.atualizar(st, v.id, existente.id, d) : entrevistas.adicionar(st, c, v.id, d)));
      s.close(); toast("Entrevista guardada");
    }, "btn btn-primary btn-block btn-lg"),
    existente ? botao("Apagar entrevista", async () => { if (await UI.confirm("Apagar esta entrevista?", { ok: "Apagar", danger: true })) { mut((st) => entrevistas.remover(st, v.id, existente.id)); s.close(); } }, "btn btn-ghost btn-block btn-danger", { icone: "trash" }) : null,
  ].filter(Boolean));
}

const corResultado = { "Passou": "good", "Não passou": "bad", "Por saber": "outline" };

export function cartaoEntrevista(x, v, { comVaga = false } = {}) {
  const futura = x.data >= UI.todayISO();
  return el("div", { class: "entrevista", onclick: () => folhaEntrevista(v, x) }, [
    el("div", { class: "quando" + (futura ? " futura" : "") }, [el("b", { text: new Date(x.data + "T00:00:00").getDate() }), el("span", { text: new Date(x.data + "T00:00:00").toLocaleDateString("pt-PT", { month: "short" }) })]),
    el("div", { class: "grow" }, [
      el("div", { class: "t", text: comVaga ? `${v.cargo} — ${v.empresa}` : x.tipo }),
      el("div", { class: "s", text: [comVaga ? x.tipo : null, x.hora, x.formato, x.entrevistadores].filter(Boolean).join(" · ") }),
      x.notas ? el("div", { class: "nota", text: x.notas }) : null,
      el("div", { class: "chips", style: "margin-top:6px" }, [chip(x.resultado, corResultado[x.resultado]), x.avaliacao ? chip("★".repeat(x.avaliacao), "warn") : null, x.proximo_passo ? chip(x.proximo_passo, "outline", "right") : null]),
    ]),
  ]);
}

export function entrevistasVaga(v) {
  const lista = entrevistas.listar(v);
  return el("div", { class: "stack" }, [
    card("Entrevistas", [
      lista.length ? el("div", { class: "stack-sm" }, lista.map((x) => cartaoEntrevista(x, v))) : vazio("chat", "Sem entrevistas registadas", "Registe cada ronda com data, tipo, entrevistadores e notas. Registar uma entrevista passa a vaga para a fase “Entrevista”."),
    ], { icone: "chat", sub: lista.length ? `${lista.length} ronda(s)` : "", acoes: [botao("Nova", () => folhaEntrevista(v), "btn btn-sm btn-primary", { icone: "plus" })] }),
    card("Notas gerais da candidatura", [(() => {
      const t = el("textarea", { rows: 4, placeholder: "Contactos, impressões, salário falado, prazos…", "aria-label": "Notas" }); t.value = v.notas || "";
      return el("div", { class: "stack-sm" }, [t, el("div", { class: "row" }, [el("span", { class: "spacer" }), botao("Guardar notas", () => { mut((s) => dados.atualizarCandidatura(s, v.id, { notas: t.value })); toast("Notas guardadas"); }, "btn btn-sm")])]);
    })()], { icone: "pencil" }),
  ]);
}

// ---------------------------------------------------------------- preparação

export function preparacaoVaga(v) {
  const e = estado(), c = cfg();
  const perfil = perfilValidado(e, c);
  if (!perfil) return el("div", { class: "card" }, [vazio("user", "Perfil por validar", "A preparação usa os itens reais do seu perfil-base. Valide-o primeiro.", [botao("Ir para o perfil", () => irPara("perfil"), "btn btn-primary")])]);
  const prep = gerarPreparacao(perfil, v, dados.ultimaAnalise(e, v.id));
  const guardado = v.prep || { notas: {}, treinadas: {} };
  const grupos = {};
  for (const q of prep.perguntas) (grupos[q.categoria] = grupos[q.categoria] || []).push(q);
  const total = prep.perguntas.length, treinadas = prep.perguntas.filter((q) => guardado.treinadas && guardado.treinadas[q.id]).length;
  const guardarPrep = (fn) => mut((s) => { const atual = dados.obterVaga(s, v.id).prep || { notas: {}, treinadas: {} }; fn(atual); dados.atualizarCandidatura(s, v.id, { prep: atual }); });

  const pergunta = (q) => {
    const feito = !!(guardado.treinadas && guardado.treinadas[q.id]);
    const notas = el("textarea", { rows: 3, placeholder: "A sua resposta (tópicos)…", "aria-label": "Resposta" }); notas.value = (guardado.notas || {})[q.id] || "";
    return el("details", { class: "pergunta" + (feito ? " feita" : "") }, [
      el("summary", {}, [el("span", { class: "ic" }, [icone(feito ? "checkCircle" : "chat")]), el("span", { class: "grow", text: q.pergunta })]),
      el("div", { class: "stack-sm", style: "padding:4px 0 6px 30px" }, [
        q.dica ? el("div", { class: "tiny muted", html: `<b>Dica:</b> ${q.dica.replace(/</g, "&lt;")}` }) : null,
        q.base.length ? el("div", { class: "base" }, [el("div", { class: "tiny", style: "font-weight:700;margin-bottom:4px", text: "Do seu perfil (use como base)" }), ...q.base.map((b) => el("div", { class: "tiny", text: `• ${b.texto}` }))]) : null,
        notas,
        el("div", { class: "row" }, [el("span", { class: "spacer" }),
          botao(feito ? "Desmarcar" : "Treinada", () => guardarPrep((p) => { p.treinadas = p.treinadas || {}; p.treinadas[q.id] = !feito; }), "btn btn-sm btn-ghost", { icone: "check" }),
          botao("Guardar", () => { guardarPrep((p) => { p.notas = p.notas || {}; p.notas[q.id] = notas.value; }); toast("Resposta guardada"); }, "btn btn-sm")]),
      ]),
    ]);
  };

  return el("div", { class: "stack" }, [
    card("Estado da preparação", [el("div", { class: "progress" }, [el("i", { style: `width:${total ? (100 * treinadas) / total : 0}%` })]),
      el("div", { class: "tiny muted", style: "margin-top:8px", text: `${treinadas} de ${total} perguntas treinadas · entrevista em ${prep.idioma === "en" ? "inglês (vaga internacional)" : "português"}` })], { icone: "bulb" }),
    card("Apresentação (“fale-me de si”)", [
      el("div", { class: "stack-sm" }, prep.pitch.map((f) => el("div", { class: "small", text: f.texto }))),
      el("div", { class: "row", style: "margin-top:10px" }, [el("span", { class: "tiny faint grow", text: "Montada com frases do seu perfil-base. Adapte por palavras suas e treine em voz alta (~2 min)." }),
        botao("Copiar", () => copiar(prep.pitch.map((f) => f.texto).join(" "), "Apresentação copiada"), "btn btn-sm", { icone: "copy" })]),
    ], { icone: "user" }),
    card("Pesquisar a empresa", [el("div", { class: "chips" }, prep.pesquisa.map((l) => el("a", { class: "chip link-chip", href: l.url, target: "_blank", rel: "noopener" }, [l.rotulo, icone("external", 12)])))], { icone: "building" }),
    ...Object.entries(grupos).map(([cat, qs]) => card(cat, [el("div", {}, qs.map(pergunta))], { icone: cat.startsWith("Técnicas") ? "layers" : cat.startsWith("Lacunas") ? "alert" : "chat", sub: `${qs.length} pergunta(s)` })),
    card("Perguntas para fazer ao entrevistador", [el("div", {}, prep.perguntas_fazer.map((p) => el("div", { class: "item" }, [icone("chat"), el("span", { class: "grow small", text: p })])))], { icone: "users" }),
    card("No dia", [el("div", {}, prep.checklist.map((p) => el("div", { class: "item" }, [icone("check"), el("span", { class: "grow small", text: p })])))], { icone: "checks" }),
  ]);
}

