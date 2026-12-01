/* Ecrã Perfil: o seu CV-base, numa leitura simples (como um CV), com o estado em cima e o que falta
   corrigir. Editar cria uma nova versão; "Guardar e validar" faz tudo num passo. Os IDs internos
   (usados para provar a origem de cada frase dos CVs) ficam escondidos. */
import { nivel } from "../compat.js";
import * as P from "../perfil.js";
import { repontuarTudo } from "./vagas.js";
import { avatar, botao, card, carregarScript, CDN, cfg, chip, dataCurta, el, estado, icone, mut, render, toast, ui, vazio, verificar } from "./comum.js";

const NIVEIS = ["", "Nativo", "C2", "C1", "B2", "B1", "A2", "A1"];
const MESES = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
const data = (v) => (!v ? "" : v === "atual" ? "Atual" : v.length >= 7 ? `${MESES[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}` : v);
const periodo = (a, b) => [data(a), data(b)].filter(Boolean).join(" – ");

async function importar(ficheiro) {
  const nome = ficheiro.name.toLowerCase();
  if (nome.endsWith(".pdf")) { await carregarScript(CDN.pdf); globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN.pdfWorker; }
  else if (nome.endsWith(".docx")) await carregarScript(CDN.mammoth);
  const texto = await P.extrairTexto(ficheiro);
  const proposta = P.propostaPorRegras(texto);
  ui.rascunhoPerfil = { base: null, dados: proposta, rever: P.itensNaoEncontrados(proposta, texto), texto, origem: "importado do CV" };
  render();
}

/** O que falta para o perfil funcionar bem nas análises e nos CVs. */
export function avisosPerfil(p) {
  const out = [];
  const semNivel = p.linguas.filter((l) => !nivel(l.nivel) && !nivel(l.nome));
  if (!p.linguas.length) out.push("Acrescente as línguas que fala, com o nível (ex.: Português — Nativo, Inglês — C1).");
  else {
    if (semNivel.length) out.push(`Indique o nível de ${semNivel.map((l) => l.nome).join(", ")}: sem nível, as vagas que pedem essa língua aparecem como lacuna.`);
    if (!p.linguas.some((l) => nivel(l.nivel) === 6)) out.push("Indique a sua língua materna com o nível “Nativo” (conta como C2 nas vagas).");
  }
  if (!p.resumo.length) out.push("Acrescente 2 ou 3 frases de resumo profissional: são o início do CV.");
  const semPontos = p.experiencia.filter((e) => !e.itens.length);
  if (semPontos.length) out.push(`${semPontos.map((e) => e.cargo).join(", ")}: sem responsabilidades nem resultados descritos.`);
  if (p.experiencia.some((e) => !e.data_inicio)) out.push("Há experiências sem data de início: os anos de experiência ficam subavaliados.");
  if (!p.competencias.length) out.push("Acrescente competências e ferramentas (ex.: Excel, Power BI, IFRS).");
  return out;
}

// ---------------------------------------------------------------- editor

function inp(obj, chave, rotulo, opts = {}) {
  const f = UI.field(rotulo, { value: obj[chave] ?? "", ...opts });
  f.input.addEventListener(opts.type === "select" ? "change" : "input", () => { obj[chave] = f.input.value === "" && opts.nulo ? null : f.input.value; });
  return f;
}
const remover = (lista, i, rotulo = "Remover") => el("button", { class: "btn btn-sm btn-icon btn-ghost", title: rotulo, "aria-label": rotulo, onclick: () => { lista.splice(i, 1); render(); } }, [icone("trash")]);
const adicionar = (lista, novo, rotulo) => el("button", { class: "btn btn-sm btn-soft", style: "margin-top:10px", onclick: () => { lista.push(novo()); render(); } }, [icone("plus"), rotulo]);

/** Datas com o seletor de mês do browser e a opção "Atual". */
function datas(o) {
  // Seletor de mês; se o CV só tem o ano (ex.: "2018"), um campo de texto para não o perder.
  const campo = (v, rotulo) => /^\d{4}$/.test(v || "") ? el("input", { type: "text", value: v, placeholder: "AAAA ou AAAA-MM", "aria-label": rotulo })
    : el("input", { type: "month", value: /^\d{4}-\d{2}$/.test(v || "") ? v : "", "aria-label": rotulo });
  const ini = campo(o.data_inicio, "Início");
  ini.addEventListener("change", () => { o.data_inicio = ini.value.trim() || null; });
  const fim = campo(o.data_fim === "atual" ? "" : o.data_fim, "Fim");
  if (o.data_fim === "atual") fim.disabled = true;
  fim.addEventListener("change", () => { o.data_fim = fim.value.trim() || null; });
  const atual = el("input", { type: "checkbox", checked: o.data_fim === "atual" });
  atual.addEventListener("change", () => { o.data_fim = atual.checked ? "atual" : (fim.value || null); fim.disabled = atual.checked; });
  return el("div", { class: "grid-2" }, [el("label", { class: "field" }, [el("span", { text: "Início" }), ini]),
    el("div", { class: "field" }, [el("span", { text: "Fim" }), fim, el("label", { class: "check", style: "margin-top:6px" }, [atual, el("span", { text: "Atual" })])])]);
}

function pontos(lista, placeholder) {
  return el("div", { class: "stack-sm" }, [
    ...lista.map((it, i) => {
      const t = el("textarea", { rows: 2, placeholder, "aria-label": placeholder }); t.value = it.texto || "";
      t.addEventListener("input", () => { it.texto = t.value; it.tipo = /(\d|%)/.test(t.value) ? "resultado" : (it.tipo === "resumo" ? "resumo" : it.tipo || "responsabilidade"); });
      return el("div", { class: "row", style: "align-items:flex-start;gap:6px" }, [el("div", { class: "grow" }, [t]), remover(lista, i)]);
    }),
    adicionar(lista, () => ({ id: "", texto: "", tipo: placeholder === "Frase do resumo" ? "resumo" : "responsabilidade" }), placeholder === "Frase do resumo" ? "Frase" : "Ponto"),
  ]);
}

function editor(r) {
  const d = r.dados;
  const conf = verificar("Confirmo que tudo isto são factos reais sobre mim.");
  const gravar = (validar) => () => {
    if (validar && !conf.cb.checked) throw new Error("Confirme primeiro que os dados são reais.");
    const n = mut((s, c) => {
      const num = r.base == null ? P.guardarNovaVersao(s, r.dados, r.origem || "") : (P.atualizarRascunho(s, c, r.base, r.dados), r.base);
      if (validar) P.validarVersao(s, c, num);
      return num;
    });
    ui.rascunhoPerfil = null; ui.perfilVersao = n;
    toast(validar ? "Perfil guardado e validado" : "Rascunho guardado (por validar)"); render();
    if (validar) repontuarTudo();
  };
  return el("div", { class: "stack" }, [
    r.rever && r.rever.length ? el("div", { class: "card warn" }, [el("div", { class: "card-h", style: "margin-bottom:6px" }, [icone("alert"), el("h3", { text: `Confirme ${r.rever.length} frase(s)` })]),
      el("p", { class: "tiny muted", text: "Não as encontrei tal e qual no CV original (a leitura do PDF pode ter cortado ou juntado linhas). Corrija-as abaixo se for preciso:" }),
      el("ul", { class: "motivos", style: "color:var(--warn)" }, r.rever.map(([, t]) => el("li", { text: t })))]) : null,
    card("Dados pessoais", [el("div", { class: "form-grid" }, [inp(d.dados_pessoais, "nome", "Nome"), el("div", { class: "grid-2" }, [inp(d.dados_pessoais, "email", "E-mail"), inp(d.dados_pessoais, "telefone", "Telefone")]),
      el("div", { class: "grid-2" }, [inp(d.dados_pessoais, "localizacao", "Localização", { placeholder: "ex.: Lisboa, Portugal" }), inp(d.dados_pessoais, "linkedin", "LinkedIn")])])], { icone: "user" }),
    card("Resumo profissional", [pontos(d.resumo, "Frase do resumo")], { icone: "file", sub: "2 a 3 frases" }),
    card("Experiência", [
      el("div", { class: "stack" }, d.experiencia.map((e, i) => el("div", { class: "pf-bloco form-grid" }, [
        el("div", { class: "row" }, [el("b", { class: "grow", text: e.cargo || "Nova experiência" }), remover(d.experiencia, i, "Remover experiência")]),
        el("div", { class: "grid-2" }, [inp(e, "cargo", "Cargo"), inp(e, "empresa", "Empresa")]), inp(e, "local", "Local"), datas(e),
        el("div", { class: "field" }, [el("span", { text: "Responsabilidades e resultados" }), pontos(e.itens, "Ponto")]),
      ]))),
      adicionar(d.experiencia, () => ({ id: "", cargo: "", empresa: "", local: "", data_inicio: null, data_fim: null, itens: [] }), "Experiência"),
    ], { icone: "briefcase" }),
    card("Formação", [
      el("div", { class: "stack" }, d.formacao.map((f, i) => el("div", { class: "pf-bloco form-grid" }, [
        el("div", { class: "row" }, [el("b", { class: "grow", text: f.grau || "Nova formação" }), remover(d.formacao, i, "Remover formação")]),
        el("div", { class: "grid-2" }, [inp(f, "grau", "Grau e curso", { placeholder: "ex.: Mestrado em Finanças" }), inp(f, "instituicao", "Instituição")]), datas(f),
      ]))),
      adicionar(d.formacao, () => ({ id: "", grau: "", instituicao: "", data_inicio: null, data_fim: null, itens: [] }), "Formação"),
    ], { icone: "award" }),
    card("Línguas", [
      el("div", { class: "stack-sm" }, d.linguas.map((l, i) => {
        const opcoes = l.nivel && !NIVEIS.includes(l.nivel) ? [...NIVEIS, l.nivel] : NIVEIS; // mantém o texto do CV (ex.: "Fluente")
        return el("div", { class: "row", style: "gap:8px" }, [el("div", { class: "grow" }, [inp(l, "nome", "", { placeholder: "Língua" })]),
          el("div", { style: "width:130px" }, [inp(l, "nivel", "", { type: "select", options: opcoes.map((n) => ({ value: n, label: n || "Nível…" })) })]), remover(d.linguas, i)]);
      })),
      adicionar(d.linguas, () => ({ id: "", nome: "", nivel: "" }), "Língua"),
      el("p", { class: "tiny faint", style: "margin-top:8px", text: "“Nativo” conta como C2. Sem nível, as vagas que pedem a língua aparecem como lacuna." }),
    ], { icone: "globe" }),
    card("Competências e ferramentas", [
      el("div", { class: "stack-sm" }, d.competencias.map((c, i) => el("div", { class: "row", style: "gap:8px" }, [el("div", { class: "grow" }, [inp(c, "nome", "", { placeholder: "ex.: Excel" })]),
        el("div", { style: "width:150px" }, [inp(c, "categoria", "", { type: "select", options: [{ value: "tecnica", label: "Técnica" }, { value: "ferramenta", label: "Ferramenta" }, { value: "interpessoal", label: "Interpessoal" }] })]), remover(d.competencias, i)]))),
      adicionar(d.competencias, () => ({ id: "", nome: "", categoria: "tecnica", nivel: "" }), "Competência"),
    ], { icone: "layers" }),
    card("Certificações", [
      el("div", { class: "stack-sm" }, d.certificacoes.map((c, i) => el("div", { class: "row", style: "gap:8px;align-items:flex-end" }, [el("div", { class: "grow" }, [inp(c, "nome", "", { placeholder: "ex.: CFA Level I" })]),
        el("div", { style: "width:150px" }, [inp(c, "entidade", "", { placeholder: "Entidade" })]), el("div", { style: "width:90px" }, [inp(c, "data", "", { nulo: true, placeholder: "Ano" })]), remover(d.certificacoes, i)]))),
      adicionar(d.certificacoes, () => ({ id: "", nome: "", entidade: "", data: null }), "Certificação"),
    ], { icone: "shield" }),
    r.texto ? el("details", { class: "card" }, [el("summary", {}, [icone("file"), "Ver o texto lido do CV"]), el("pre", { text: r.texto })]) : null,
    el("div", { class: "card" }, [conf]),
    el("div", { class: "actionbar" }, [
      el("button", { class: "btn btn-ghost", onclick: () => { ui.rascunhoPerfil = null; render(); } }, ["Cancelar"]),
      botao("Guardar rascunho", gravar(false), "btn"),
      botao("Guardar e validar", gravar(true), "btn btn-primary grow", { icone: "check" }),
    ]),
  ].filter(Boolean));
}

// ---------------------------------------------------------------- leitura (como um CV)

function leitura(p) {
  const sec = (titulo, ic, filhos) => el("section", { class: "pf-sec" }, [el("h3", {}, [icone(ic), titulo]), ...filhos]);
  const ordem = (e) => (e.data_fim === "atual" ? "9999" : e.data_fim || e.data_inicio || "");
  const exps = [...p.experiencia].sort((a, b) => ordem(b).localeCompare(ordem(a)));
  return el("div", { class: "card pf-cv" }, [
    p.resumo.length ? sec("Resumo", "file", [el("p", { class: "pf-resumo", text: p.resumo.map((r) => r.texto).join(" ") })]) : null,
    exps.length ? sec("Experiência", "briefcase", exps.map((e) => el("div", { class: "pf-exp" }, [
      el("div", { class: "l1" }, [el("b", { text: e.cargo }), el("span", { class: "per", text: periodo(e.data_inicio, e.data_fim) })]),
      el("div", { class: "l2", text: [e.empresa, e.local].filter(Boolean).join(" · ") }),
      e.itens.length ? el("ul", {}, e.itens.map((i) => el("li", { text: i.texto }))) : null,
    ]))) : null,
    p.formacao.length ? sec("Formação", "award", p.formacao.map((f) => el("div", { class: "pf-exp" }, [
      el("div", { class: "l1" }, [el("b", { text: f.grau }), el("span", { class: "per", text: periodo(f.data_inicio, f.data_fim) })]),
      f.instituicao ? el("div", { class: "l2", text: f.instituicao }) : null,
    ]))) : null,
    p.linguas.length ? sec("Línguas", "globe", [el("div", { class: "chips" }, p.linguas.map((l) => el("span", { class: "chip" + (nivel(l.nivel) ? "" : " warn") }, [l.nome, el("b", { class: "nv", text: l.nivel || "sem nível" })])))]) : null,
    p.competencias.length ? sec("Competências", "layers", [el("div", { class: "chips" }, p.competencias.map((c) => el("span", { class: "chip", text: c.nome + (c.nivel ? ` · ${c.nivel}` : "") })))]) : null,
    p.certificacoes.length ? sec("Certificações", "shield", [el("ul", { class: "pf-lista" }, p.certificacoes.map((c) => el("li", { text: [c.nome, c.entidade, c.data].filter(Boolean).join(" · ") })))]) : null,
  ].filter(Boolean));
}

export function vistaPerfil() {
  if (ui.rascunhoPerfil) {
    const r = ui.rascunhoPerfil;
    return { titulo: r.base == null ? "Editar perfil" : `Editar rascunho`, sub: "Só factos reais: é daqui que saem os CVs", voltar: () => { ui.rascunhoPerfil = null; render(); }, corpo: editor(r) };
  }
  const e = estado(), c = cfg();
  const lista = P.versoes(e);
  const validada = c.perfil_validado;
  const ficheiro = el("input", { type: "file", accept: ".pdf,.docx,.txt", class: "hide" });
  ficheiro.addEventListener("change", async () => {
    const f = ficheiro.files[0]; if (!f) return;
    try { toast("A ler o CV…"); await importar(f); } catch (err) { toast(err.message, 5000); }
  });
  const importarBtn = (cls = "btn") => botao("Importar CV", () => ficheiro.click(), cls, { icone: "upload" });

  if (!lista.length) return { titulo: "Perfil", sub: "O seu CV-base", corpo: el("div", { class: "card" }, [ficheiro,
    vazio("user", "Comece pelo seu CV", "Importe o CV atual (PDF ou Word). A app lê-o, mostra-lhe o resultado para corrigir e, depois de validado, usa-o para analisar as vagas e criar CVs adaptados.",
      [importarBtn("btn btn-primary"), botao("Preencher à mão", () => { ui.rascunhoPerfil = { base: null, dados: P.perfilVazio(), origem: "criado à mão" }; render(); }, "btn", { icone: "pencil" })])]) };

  const n = lista.some((v) => v.versao === ui.perfilVersao) ? ui.perfilVersao : (validada || lista[lista.length - 1].versao);
  const v = P.obterVersao(e, n);
  const p = P.normalizarPerfil(v.dados);
  const dp = p.dados_pessoais;
  const eValidada = n === validada;
  const editar = () => { ui.rascunhoPerfil = eValidada ? { base: null, dados: JSON.parse(JSON.stringify(p)), origem: `editado a partir de v${n}` } : { base: n, dados: JSON.parse(JSON.stringify(p)) }; render(); };
  const ordem = (x) => (x.data_fim === "atual" ? "9999" : x.data_fim || x.data_inicio || "");
  const recente = [...p.experiencia].sort((a, b) => ordem(b).localeCompare(ordem(a)))[0];

  const cabecalho = el("div", { class: "card" }, [
    el("div", { class: "detail-head" }, [avatar(dp.nome || "?", "lg"),
      el("div", { class: "grow" }, [el("h2", { text: dp.nome || "(sem nome)" }), recente ? el("div", { class: "co", text: `${recente.cargo} · ${recente.empresa}` }) : null,
        el("div", { class: "meta", style: "margin-top:8px" }, [dp.localizacao ? el("span", {}, [icone("pin"), dp.localizacao]) : null, dp.email ? el("span", {}, [icone("mail"), dp.email]) : null,
          dp.telefone ? el("span", { text: dp.telefone }) : null].filter(Boolean)),
      ])]),
    el("div", { class: "row wrap-row", style: "margin-top:14px" }, [chip(`${P.anosExperiencia(p)} anos de experiência`, "outline"), chip(`${p.experiencia.length} experiência(s)`, "outline"),
      el("span", { class: "spacer" }), ficheiro, importarBtn("btn btn-sm"), botao("Editar", editar, "btn btn-sm btn-primary", { icone: "pencil" })]),
  ]);

  // Estado: validado ou por validar, e o que falta corrigir.
  const avisos = avisosPerfil(p);
  let estadoCard;
  if (eValidada) {
    estadoCard = el("div", { class: "card pf-estado ok" }, [el("div", { class: "row" }, [icone("checkCircle"), el("div", { class: "grow" }, [
      el("b", { text: "Perfil validado" }), el("div", { class: "tiny muted", text: "É este perfil que a app usa para pontuar as vagas e criar os CVs." })])]),
      avisos.length ? el("div", { class: "pf-avisos" }, [el("div", { class: "tiny", style: "font-weight:650;margin:10px 0 4px", text: "Para melhores resultados:" }), el("ul", {}, avisos.map((a) => el("li", { text: a }))),
        botao("Corrigir agora", editar, "btn btn-sm", { icone: "pencil" })]) : null]);
  } else {
    const conf = verificar("Revi e confirmo que todos os dados são factos reais.");
    const erros = P.validarPerfil(p, { exigirIds: true });
    const btn = botao("Validar", () => { mut((s, cc) => P.validarVersao(s, cc, n)); toast("Perfil validado"); repontuarTudo(); }, "btn btn-primary", { icone: "shield", disabled: true });
    conf.cb.addEventListener("change", () => { btn.disabled = !conf.cb.checked || erros.length > 0; });
    estadoCard = el("div", { class: "card pf-estado warn" }, [el("div", { class: "row" }, [icone("alert"), el("div", { class: "grow" }, [
      el("b", { text: validada ? "Rascunho por validar" : "Perfil por validar" }),
      el("div", { class: "tiny muted", text: validada ? `Enquanto não o validar, a app continua a usar a versão anterior (v${validada}).` : "Reveja os dados abaixo. Depois de validar, a app passa a pontuar as vagas e a criar CVs." })])]),
      erros.length ? el("ul", { class: "motivos" }, erros.map((x) => el("li", { text: x }))) : null,
      avisos.length ? el("ul", { class: "pf-avisos-l" }, avisos.map((a) => el("li", { text: a }))) : null,
      el("div", { class: "row wrap-row", style: "margin-top:10px" }, [conf, el("span", { class: "spacer" }), btn])]);
  }

  // Histórico de versões (discreto).
  const historico = lista.length > 1 ? el("details", { class: "card pf-hist" }, [el("summary", { class: "small" }, [icone("layers"), `Histórico (${lista.length} versões)`]),
    el("div", { class: "list", style: "margin-top:8px" }, [...lista].reverse().map((x) => el("div", { class: "item click" + (x.versao === n ? " on" : ""), onclick: () => { ui.perfilVersao = x.versao; render(); } }, [
      el("div", { class: "grow" }, [el("div", { class: "t", text: `Versão ${x.versao}${x.versao === validada ? " · em uso" : ""}` }), el("div", { class: "s", text: [x.notas, x.criado ? dataCurta(x.criado) : ""].filter(Boolean).join(" · ") })]),
      x.versao === n ? chip("a ver", "outline") : null])))]) : null;

  return { titulo: "Perfil", sub: "O seu CV-base", corpo: el("div", { class: "stack" }, [cabecalho, estadoCard, leitura(p), historico].filter(Boolean)) };
}
