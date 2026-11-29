/* Ecrã Pesquisar: o que procurar (áreas, mercado, países, período, exclusões), pesquisa automática
   pela API oficial do Jooble e links de pesquisa prontos para cada plataforma e país. */
import { INTERNACIONAIS, PAISES } from "../paises.js";
import { PERIODOS, pesquisarJooble, pesquisasDoMercado } from "../pesquisa.js";
import { guardarVaga } from "../recolha.js";
import { sinonimos } from "../texto.js";
import { avatar, botao, card, cfg, chip, el, guardarUi, icone, irPara, mut, render, rotuloPais, separadores, toast, ui, vazio } from "./comum.js";
import { cartaoImportar, cartaoPreencher } from "./importar.js";
import { pontuar } from "./vagas.js";

/** Lista de etiquetas editável (áreas, cidades, exclusões). Cada valor pode ter sinónimos com "|". */
function etiquetas(valores, aoMudar, { placeholder, ajuda } = {}) {
  const input = el("input", { type: "text", placeholder, "aria-label": placeholder });
  const adicionar = () => {
    const v = input.value.trim();
    if (!v) return;
    if (!valores.some((x) => x.toLowerCase() === v.toLowerCase())) aoMudar([...valores, v]);
    input.value = "";
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } });
  return el("div", { class: "stack-sm" }, [
    el("div", { class: "chips" }, valores.length ? valores.map((v) => el("span", { class: "chip brand" }, [sinonimos(v).join(" · "),
      el("button", { class: "chip-x", "aria-label": `Remover ${v}`, onclick: () => aoMudar(valores.filter((x) => x !== v)) }, [icone("x", 13)])])) : [el("span", { class: "tiny faint", text: "Nenhuma." })]),
    el("div", { class: "row" }, [el("div", { class: "grow" }, [input]), el("button", { class: "btn btn-sm", onclick: adicionar }, [icone("plus"), "Adicionar"])]),
    ajuda ? el("div", { class: "tiny faint", text: ajuda }) : null,
  ]);
}

let resultados = null; // resultados da última pesquisa automática (só nesta sessão)

async function pesquisaAutomatica(mercado) {
  const c = cfg();
  const combinacoes = pesquisasDoMercado(c, mercado).slice(0, 18); // limite por pedido, para não gastar a quota da API
  if (!combinacoes.length) { toast("Escolha pelo menos uma área e um país."); return; }
  toast(`A pesquisar ${combinacoes.length} combinações no Jooble…`);
  const vistos = new Set(), todos = [];
  let erro = null;
  for (const p of combinacoes) {
    try {
      for (const v of await pesquisarJooble(c, { area: p.area, pais: p.pais, cidade: p.cidade })) {
        const k = v.link || `${v.cargo}|${v.empresa}|${v.localizacao}`;
        if (!vistos.has(k)) { vistos.add(k); todos.push({ ...v, area: sinonimos(p.area)[0] }); }
      }
    } catch (e) { erro = e; break; }
  }
  if (erro && !todos.length) throw erro;
  resultados = { mercado, vagas: todos, erro: erro ? erro.message : null };
  render();
}

function adicionarVagas(lista) {
  const novas = [];
  mut((s) => { for (const v of lista) { const [id, nova] = guardarVaga(s, v); if (nova) novas.push(id); } });
  toast(novas.length ? `${novas.length} vaga(s) adicionada(s)` : "Essas vagas já estavam na lista.");
  if (novas.length) pontuar(novas);
  return novas;
}

function cartaoResultados() {
  if (!resultados) return null;
  const { vagas, erro } = resultados;
  return card(`Resultados do Jooble (${vagas.length})`, [
    erro ? el("div", { class: "card warn tiny row", style: "margin-bottom:10px" }, [icone("alert"), el("span", { text: erro })]) : null,
    vagas.length ? el("div", { class: "jobs", style: "margin:0 -18px" }, (resultados.todos ? vagas : vagas.slice(0, 10)).map((v) => el("div", { class: "job", style: "cursor:default" }, [
      avatar(v.empresa || v.cargo),
      el("div", { class: "grow" }, [el("div", { class: "t", text: v.cargo }), el("div", { class: "m", text: [v.empresa, v.localizacao].filter(Boolean).join(" · ") }),
        el("div", { class: "chips" }, [chip(v.area, "outline"), v.data_publicacao ? chip(v.data_publicacao, "outline") : null])]),
      el("div", { class: "row", style: "gap:4px" }, [
        v.link ? el("a", { class: "btn btn-sm btn-icon btn-ghost", href: v.link, target: "_blank", rel: "noopener", title: "Ver anúncio" }, [icone("external")]) : null,
        botao("", () => adicionarVagas([v]), "btn btn-sm btn-icon", { icone: "plus", title: "Adicionar às vagas", "aria-label": "Adicionar às vagas" }),
      ]),
    ]))) : el("div", { class: "empty", text: "Sem resultados para estas áreas e países." }),
    vagas.length ? el("div", { class: "row", style: "margin-top:12px" }, [
      vagas.length > 10 && !resultados.todos ? el("button", { class: "btn btn-sm btn-ghost", onclick: () => { resultados.todos = true; render(); } }, [`Mostrar todos (${vagas.length})`]) : null,
      el("span", { class: "spacer" }),
      botao("Adicionar todas", () => { const n = adicionarVagas(vagas); if (n.length) irPara("vagas"); }, "btn btn-primary btn-sm", { icone: "plus" })]) : null,
  ], { icone: "search", acoes: [el("button", { class: "btn btn-sm btn-ghost btn-icon", title: "Fechar", onclick: () => { resultados = null; render(); } }, [icone("x")])] });
}

export function vistaPesquisar() {
  const c = cfg();
  const mercado = ui.pesquisaMercado === "internacional" ? "internacional" : "portugal";
  const m = c.mercados[mercado];
  const guardar = (fn) => mut((s, cc) => fn(cc));

  const oQue = card("O que procura", [
    el("div", { class: "field" }, [el("span", { text: "Áreas de interesse" }),
      etiquetas(c.areas_alvo, (v) => guardar((cc) => { cc.areas_alvo = v; }), { placeholder: "ex.: Transaction Services", ajuda: "Sinónimos com | (ex.: Valuation|Avaliação de empresas). Usadas na pesquisa, na pontuação e na análise." })]),
    el("div", { class: "field", style: "margin-top:14px" }, [el("span", { text: "Publicadas há" }),
      separadores(Object.entries(PERIODOS).map(([k, p]) => [k, p.rotulo]), c.pesquisa.periodo, (k) => guardar((cc) => { cc.pesquisa.periodo = k; }))]),
    el("div", { class: "field", style: "margin-top:14px" }, [el("span", { text: "Excluir anúncios com" }),
      etiquetas(c.pesquisa.excluir, (v) => guardar((cc) => { cc.pesquisa.excluir = v; }), { placeholder: "ex.: estágio" })]),
  ], { icone: "target" });

  const paises = card(mercado === "portugal" ? "Portugal" : "Países internacionais", [
    mercado === "portugal"
      ? el("div", { class: "field" }, [el("span", { text: "Cidades (vazio = todo o país)" }),
        etiquetas(m.cidades, (v) => guardar((cc) => { cc.mercados.portugal.cidades = v; }), { placeholder: "ex.: Lisboa|Lisbon" })])
      : el("div", { class: "chips" }, INTERNACIONAIS.map((cc) => {
        const on = m.paises.includes(cc);
        return el("span", { class: "chip click" + (on ? " on" : ""), onclick: () => guardar((x) => {
          const lista = x.mercados.internacional.paises;
          x.mercados.internacional.paises = on ? lista.filter((p) => p !== cc) : INTERNACIONAIS.filter((p) => lista.includes(p) || p === cc);
        }) }, [`${PAISES[cc].bandeira} ${PAISES[cc].nome}`]);
      })),
    el("label", { class: "check", style: "margin-top:12px" }, [(() => { const cb = el("input", { type: "checkbox", checked: !!m.ativo }); cb.addEventListener("change", () => guardar((cc) => { cc.mercados[mercado].ativo = cb.checked; })); return cb; })(),
      el("span", { text: "Considerar estas vagas como localização-alvo na pontuação" })]),
  ], { icone: mercado === "portugal" ? "flag" : "globe" });

  const temChave = !!(c.pesquisa.jooble_chave || "").trim();
  const chaveInput = el("input", { type: "text", placeholder: "Chave da API do Jooble", "aria-label": "Chave da API do Jooble" });
  const automatica = card("Pesquisa automática", [
    el("p", { class: "small muted", style: "margin-bottom:12px", text: "Procura vagas das suas áreas nos países escolhidos através da API oficial do Jooble, um agregador que reúne anúncios de muitos sites de emprego. Depois escolhe as que quer adicionar." }),
    temChave
      ? el("div", { class: "row wrap-row" }, [botao(`Pesquisar em ${mercado === "portugal" ? "Portugal" : "países internacionais"}`, () => pesquisaAutomatica(mercado), "btn btn-primary", { icone: "search" }),
        el("button", { class: "btn btn-ghost btn-sm", onclick: () => guardar((cc) => { cc.pesquisa.jooble_chave = ""; }) }, ["Trocar chave"])])
      : el("div", { class: "stack-sm" }, [
        el("div", { class: "tiny muted", html: 'Precisa de uma chave gratuita: registe-se em <a class="link" href="https://jooble.org/api/about" target="_blank" rel="noopener">jooble.org/api/about</a> e cole-a aqui.' }),
        el("div", { class: "row" }, [el("div", { class: "grow" }, [chaveInput]), botao("Guardar", () => { const k = chaveInput.value.trim(); if (!k) throw new Error("Cole a chave primeiro."); guardar((cc) => { cc.pesquisa.jooble_chave = k; }); toast("Chave guardada"); }, "btn btn-sm btn-primary")]),
      ]),
    el("p", { class: "tiny faint", style: "margin-top:10px", text: "O LinkedIn não tem API pública e não permite recolha automática: as vagas do LinkedIn entram pelos alertas do Gmail ou pelos links abaixo." }),
  ], { icone: "search" });

  const combinacoes = pesquisasDoMercado(c, mercado);
  const areas = c.areas_alvo;
  const areaAtiva = areas.includes(ui.pesquisaArea) ? ui.pesquisaArea : areas[0];
  const daArea = combinacoes.filter((p) => p.area === areaAtiva);
  const links = card("Links de pesquisa prontos", [
    el("p", { class: "small muted", style: "margin-bottom:12px", text: "Cada botão abre a pesquisa já feita no site, com a área, o local e o período. Dica: no LinkedIn e no Indeed, guarde a pesquisa como alerta; os anúncios novos passam a chegar pelo Gmail e entram na app com “Recolher do Gmail”." }),
    areas.length > 1 ? el("div", { class: "chips", style: "margin-bottom:12px" }, areas.map((a) => el("span", { class: "chip click" + (a === areaAtiva ? " on" : ""), text: sinonimos(a)[0], onclick: () => { ui.pesquisaArea = a; guardarUi(); render(); } }))) : null,
    daArea.length ? el("div", { class: "stack" }, daArea.map((p) => el("div", { class: "pesq" }, [
      el("div", { class: "pesq-h" }, [el("b", { text: p.cidade ? `${PAISES.PT.bandeira} ${p.cidade}` : rotuloPais(p.pais) })]),
      el("div", { class: "chips" }, p.links.map((l) => el("a", { class: "chip link-chip", href: l.url, target: "_blank", rel: "noopener", title: l.tipo === "google" ? "Pesquisa via Google neste site" : l.nota || "Abrir pesquisa" },
        [l.plataforma, l.tipo === "google" ? el("span", { class: "faint", text: "· G" }) : null, icone("external", 12)]))),
    ]))) : vazio("target", "Sem áreas ou países", "Acrescente pelo menos uma área de interesse e um país."),
    el("p", { class: "tiny faint", style: "margin-top:12px", text: "“· G” = pesquisa feita pelo Google dentro desse site (para sites cujo endereço de pesquisa muda com frequência)." }),
  ], { icone: "link", sub: `${PERIODOS[c.pesquisa.periodo].rotulo} · ${combinacoes.length} pesquisas no total` });

  const corpo = el("div", { class: "stack" }, [
    separadores([["portugal", "🇵🇹 Portugal"], ["internacional", "🌍 Internacional"]], mercado, (k) => { ui.pesquisaMercado = k; guardarUi(); render(); }),
    el("div", { class: "bento", style: "grid-template-columns:repeat(auto-fit,minmax(320px,1fr))" }, [oQue, paises]),
    automatica, cartaoResultados(), links,
    el("div", { class: "bento", style: "grid-template-columns:repeat(auto-fit,minmax(320px,1fr))" }, [cartaoImportar(), cartaoPreencher()]),
  ].filter(Boolean));
  return { titulo: "Pesquisar", sub: "Vagas das suas áreas em Portugal e no estrangeiro", corpo };
}
