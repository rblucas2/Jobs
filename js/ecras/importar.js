/* Outras formas de juntar vagas: marcador "Guardar na Emprego", menu Partilhar do telemóvel, colar texto
   e ficheiros CSV (incluindo a exportação de dados do LinkedIn). E o marcador "Preencher candidatura". */
import * as I from "../importar.js";
import { perfilValidado } from "../perfil.js";
import { botao, card, cfg, copiar, el, estado, icone, irPara, mut, plural, toast } from "./comum.js";
import { folhaManual, lerDescricoes, pontuar } from "./vagas.js";

const enderecoApp = () => new URL("./", location.href).href;

/** Botão de marcador: arrasta-se para a barra de marcadores; ao clicar aqui só explica. */
function marcador(rotulo, codigo, ic) {
  return el("a", { class: "btn btn-primary marcador", href: codigo, draggable: "true", title: "Arraste para a barra de marcadores",
    onclick: (e) => { e.preventDefault(); toast("Arraste este botão para a barra de marcadores do browser (Ctrl+Shift+B mostra a barra).", 5000); } },
  [icone(ic), el("span", { text: rotulo })]);
}

const passo = (n, titulo, filhos) => el("div", { class: "passo" }, [el("div", { class: "passo-n", text: String(n) }), el("div", { class: "grow stack-sm" }, [el("b", { text: titulo }), ...filhos])]);

// ---------------------------------------------------------------- entrada pela URL (marcador e partilha)

/** Ao abrir a app: trata "#importar=…" (marcador) e "?titulo=&texto=&link=" (menu Partilhar). */
export function verificarEntrada() {
  const limpar = () => history.replaceState(null, "", location.pathname);
  const pedido = I.lerHash(location.hash);
  if (pedido) {
    limpar();
    const v = I.dePagina(pedido);
    // A vaga já existia (ex.: veio de um alerta do Gmail só com o resumo): completa-a e volta a pontuar.
    const existente = mut((s) => I.completarExistente(s, v));
    if (existente) {
      irPara("vaga", { vagaId: existente.id, vagaTab: "resumo" });
      if (existente.atualizada) { toast("Descrição completa guardada nesta vaga · a recalcular a compatibilidade", 4000); pontuar([existente.id]); }
      else toast("Esta vaga já estava guardada.");
      return;
    }
    folhaManual({ ...v, origem: "marcador", titulo: "Guardar vaga",
      aviso: "Lido da página que tinha aberta. Confirme ou corrija os campos antes de adicionar." });
    return;
  }
  const q = new URLSearchParams(location.search);
  if (q.has("titulo") || q.has("texto") || q.has("link")) {
    limpar();
    folhaManual({ ...I.dePartilha({ titulo: q.get("titulo") || "", texto: q.get("texto") || "", link: q.get("link") || "" }), origem: "partilha",
      titulo: "Vaga partilhada", aviso: "Recebida pelo menu Partilhar. Se a descrição não veio, abra o anúncio, copie o texto e cole-o abaixo." });
  }
}

// ---------------------------------------------------------------- tabelas

function previsaoTabela(texto, nomeFicheiro) {
  const r = I.daTabela(I.lerTabela(texto));
  if (!r.itens.length) throw new Error(r.colunas.includes("cargo") ? "A tabela não tem linhas com cargo." : "Não encontrei a coluna do cargo. Use um cabeçalho como Cargo, Job Title, Title ou Position.");
  const tipos = { linkedin_candidaturas: "Exportação do LinkedIn: candidaturas enviadas", linkedin_guardadas: "Exportação do LinkedIn: vagas guardadas", tabela: "Tabela" };
  const fases = {};
  for (const it of r.itens) fases[it.estado] = (fases[it.estado] || 0) + 1;
  const s = UI.sheet("Importar vagas", [
    el("div", { class: "small" }, [el("b", { text: tipos[r.tipo] }), nomeFicheiro ? el("span", { class: "muted", text: ` · ${nomeFicheiro}` }) : null]),
    el("div", { class: "small muted", text: `${plural(r.itens.length, "vaga")} encontrada(s)${r.ignoradas ? ` · ${r.ignoradas} linha(s) sem cargo ignorada(s)` : ""}.` }),
    el("div", { class: "chips" }, Object.entries(fases).map(([f, n]) => el("span", { class: "chip outline", text: `${f}: ${n}` }))),
    el("div", { class: "tiny faint", text: `Colunas reconhecidas: ${r.colunas.join(", ")}. As vagas que já existem não são duplicadas; se a tabela indicar que já se candidatou, a fase é atualizada.` }),
    el("div", { class: "list", style: "max-height:220px;overflow:auto" }, r.itens.slice(0, 30).map((it) => el("div", { class: "item" }, [
      el("div", { class: "grow" }, [el("div", { class: "t", text: it.vaga.cargo }), el("div", { class: "s", text: [it.vaga.empresa, it.vaga.localizacao, it.data_candidatura].filter(Boolean).join(" · ") })])]))),
    botao(`Importar ${plural(r.itens.length, "vaga")}`, async () => {
      const res = mut((st, c) => I.importarItens(st, c, r.itens));
      s.close();
      toast(`${res.novas.length} nova(s) · ${res.duplicadas} já existia(m)${res.atualizadas ? ` · ${res.atualizadas} com a fase atualizada` : ""}`, 6000);
      irPara("vagas");
      if (res.novas.length) { await pontuar(res.novas); await lerDescricoes(res.novas); }
    }, "btn btn-primary btn-block btn-lg", { icone: "download" }),
  ]);
}

const pareceTabela = (t) => {
  const linhas = I.lerTabela(t);
  return linhas.length >= 2 && linhas[0].length >= 2 && I.daTabela(linhas).colunas.includes("cargo");
};

function escolherFicheiro() {
  const input = el("input", { type: "file", accept: ".csv,.tsv,.txt,text/csv,text/tab-separated-values", style: "display:none" });
  input.addEventListener("change", async () => {
    const f = input.files[0];
    input.remove();
    if (!f) return;
    try { previsaoTabela(await f.text(), f.name); } catch (e) { toast(e.message, 6000); }
  });
  document.body.appendChild(input);
  input.click();
}

/** Colar um link, o texto partilhado, o anúncio inteiro ou células do Excel. */
export function folhaColar() {
  const area = UI.field("Link, anúncio ou tabela", { type: "textarea", rows: 8, placeholder: "Cole aqui o link da vaga, o texto que a app de emprego partilhou, o anúncio inteiro ou células copiadas do Excel (com o cabeçalho)." });
  const ler = (s) => {
    const t = area.input.value.trim();
    if (!t) throw new Error("Cole primeiro o texto.");
    s.close();
    if (pareceTabela(t)) { previsaoTabela(t); return; }
    const v = I.deTexto(t);
    folhaManual({ ...v, origem: "colar", titulo: "Confirmar vaga", aviso: v.cargo ? "Campos lidos do texto colado. Confirme ou corrija antes de adicionar." : "Não consegui ler o cargo: escreva-o abaixo." });
  };
  const s = UI.sheet("Importar vagas", [
    area,
    el("div", { class: "row wrap-row" }, [
      navigator.clipboard && navigator.clipboard.readText ? botao("Colar da área de transferência", async () => { area.input.value = await navigator.clipboard.readText(); }, "btn btn-sm", { icone: "copy" }) : null,
      el("span", { class: "spacer" }),
      botao("Escolher ficheiro CSV", () => { s.close(); escolherFicheiro(); }, "btn btn-sm", { icone: "file" }),
    ]),
    botao("Ler", () => ler(s), "btn btn-primary btn-block btn-lg", { icone: "check" }),
    el("button", { class: "btn btn-ghost btn-sm", onclick: () => { s.close(); irPara("pesquisar"); setTimeout(() => document.getElementById("importar")?.scrollIntoView({ behavior: "smooth" }), 50); } },
      [icone("bookmark"), "Guardar vagas com um clique (marcador e menu Partilhar)"]),
  ]);
}

// ---------------------------------------------------------------- cartões

/** Cartão "Juntar vagas de outros sites" (ecrã Pesquisar). */
export function cartaoImportar() {
  const codigoGuardar = I.codigoMarcador(I.capturarPagina, enderecoApp());
  return el("div", { id: "importar" }, [card("Juntar vagas de outros sites", [
    el("p", { class: "small muted", style: "margin-bottom:14px", text: "Além do Gmail e do Jooble, pode guardar a vaga que está a ver em qualquer site, partilhá-la a partir do telemóvel, colar o anúncio ou importar uma folha." }),
    el("div", { class: "stack" }, [
      passo(1, "Marcador “Guardar na Emprego” (PC)", [
        el("div", { class: "tiny muted", text: "Arraste o botão para a barra de marcadores. Depois, na página de uma vaga (LinkedIn, Indeed, site da empresa…), carregue no marcador: a app abre com o cargo, a empresa, o local e a descrição para confirmar. Só lê a página aberta, quando carrega nele." }),
        el("div", { class: "row wrap-row" }, [marcador("Guardar na Emprego", codigoGuardar, "bookmark"),
          botao("Copiar código", () => copiar(codigoGuardar, "Código copiado: crie um marcador e cole-o no endereço"), "btn btn-sm btn-ghost", { icone: "copy" })]),
        el("div", { class: "tiny faint", text: "Dica: se a descrição não vier completa, selecione o texto do anúncio antes de carregar no marcador." }),
      ]),
      passo(2, "Menu Partilhar (telemóvel)", [
        el("div", { class: "tiny muted", text: "Android: com a app instalada no ecrã principal, na app do LinkedIn ou no browser escolha Partilhar → Emprego. iPhone: o iOS não deixa as apps web receberem partilhas; copie o link (ou o anúncio) e use “Colar” abaixo." }),
      ]),
      passo(3, "Colar link, anúncio ou células do Excel", [
        el("div", { class: "tiny muted", text: "A app lê o cargo, a empresa, o local e o link. Várias linhas com cabeçalho são importadas como tabela." }),
        el("div", {}, [botao("Colar", folhaColar, "btn btn-sm", { icone: "copy" })]),
      ]),
      passo(4, "Ficheiro CSV (Excel, Google Sheets ou LinkedIn)", [
        el("div", { class: "tiny muted", html: "Colunas reconhecidas: Cargo/Title, Empresa/Company, Local/Location, Link/URL, Estado/Status, Data de candidatura, Notas. " +
          "<b>Do LinkedIn:</b> Definições → Privacidade dos dados → Obter uma cópia dos seus dados → “Candidaturas a vagas” e “Vagas guardadas”. O ficheiro chega por e-mail; importe <i>Job Applications.csv</i> (entram como Candidatado) e <i>Saved Jobs.csv</i>." }),
        el("div", {}, [botao("Escolher ficheiro", escolherFicheiro, "btn btn-sm", { icone: "file" })]),
      ]),
    ]),
  ], { icone: "download" })]);
}

/** Marcador "Preencher candidatura" (ecrã Pesquisar e kit da vaga). */
export function cartaoPreencher({ compacto = false } = {}) {
  const e = estado(), c = cfg();
  const perfil = perfilValidado(e, c);
  const texto = "Nos formulários de candidatura dos sites das empresas (Workday, SuccessFactors, Greenhouse, Lever, SmartRecruiters, Teamtailor…), carregue no marcador: preenche nome, e-mail, telefone, LinkedIn, cidade, país, cargo e empresa atuais, pretensão salarial, disponibilidade e a carta-base, e marca os campos a verde. Não mexe no que já está escrito, não anexa ficheiros (os campos de anexo ficam a laranja) e nunca submete.";
  const filhos = perfil ? (() => {
    const D = I.dadosPreenchimento(perfil, c);
    const codigo = I.codigoMarcador(I.preencherFormulario, D);
    return [
      el("p", { class: "tiny muted", text: compacto ? "Arraste o botão para a barra de marcadores e use-o no formulário da empresa. Preenche os campos habituais com os dados do perfil e nunca submete." : texto }),
      el("div", { class: "row wrap-row" }, [marcador("Preencher candidatura", codigo, "pencil"),
        botao("Copiar código", () => copiar(codigo, "Código copiado"), "btn btn-sm btn-ghost", { icone: "copy" })]),
      el("div", { class: "tiny faint", text: `Leva ${Object.keys(D).length} dados do perfil validado (v${perfil.versao}) e das Definições, guardados no próprio marcador. Se mudar o perfil ou os dados das candidaturas, arraste-o de novo. Não funciona no LinkedIn nem no Indeed, que proíbem preenchimento automático; aí use as respostas para copiar.` }),
    ];
  })() : [el("p", { class: "tiny muted", text: "Valide primeiro o perfil-base (Perfil): o marcador só usa dados validados." })];
  return card("Preencher formulários de candidatura", filhos, { icone: "pencil", class: compacto ? "" : "" });
}
