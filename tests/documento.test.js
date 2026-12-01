// Modelos do CV (HTML e Word).
import assert from "node:assert/strict";
import { test } from "node:test";
import * as docx from "docx";
import { estruturar, gerarDocx, htmlDocumento, MODELOS } from "../js/documento.js";

const BLOCOS = [["nome", "Ana Exemplo"], ["titulo", "Analista"], ["contactos", "", { itens: ["Lisboa", "ana@example.com"] }],
  ["seccao", "Perfil"], ["texto", "Resumo."], ["seccao", "Experiência Profissional"], ["entrada", "", { cargo: "Analista", org: "Empresa", local: "Lisboa", periodo: "2021 – Atual" }],
  ["ponto", "Ponto um."], ["seccao", "Competências e Línguas"], ["linha", "", { rotulo: "Competências", valor: "Excel, Power BI", itens: ["Excel", "Power BI"] }],
  ["linha", "", { rotulo: "Línguas", valor: "Português (Nativo), Inglês (C1)", itens: ["Português (Nativo)", "Inglês (C1)"] }]];

test("estrutura: cabeçalho e secções", () => {
  const d = estruturar(BLOCOS);
  assert.equal(d.cab.nome, "Ana Exemplo");
  assert.deepEqual(d.cab.contactos, ["Lisboa", "ana@example.com"]);
  assert.deepEqual(d.seccoes.map((s) => s.titulo), ["Perfil", "Experiência Profissional", "Competências e Línguas"]);
  assert.ok(!d.carta);
});

test("moderno: competências e línguas na barra lateral; restantes modelos numa coluna", () => {
  const h = htmlDocumento(BLOCOS, "moderno");
  const lateral = h.slice(h.indexOf("<aside"), h.indexOf("</aside>"));
  assert.match(lateral, /Contactos/); assert.match(lateral, /<li>Power BI<\/li>/); assert.match(lateral, /<li>Inglês \(C1\)<\/li>/);
  assert.ok(!/Experiência Profissional/.test(lateral));
  assert.match(htmlDocumento(BLOCOS, "executivo"), /class="cvdoc m-executivo"/);
  assert.match(htmlDocumento(BLOCOS, "inexistente"), /m-moderno/); // modelo desconhecido -> padrão
  assert.match(htmlDocumento([["nome", "A"], ["assunto", "Candidatura"], ["texto", "x"]], "moderno"), /m-moderno carta/); // a carta é sempre numa coluna
});

test("Word nos três modelos", async () => {
  for (const m of Object.keys(MODELOS)) {
    const bytes = new Uint8Array(await (await gerarDocx(BLOCOS, m, docx)).arrayBuffer());
    assert.equal(String.fromCharCode(bytes[0], bytes[1]), "PK", m);
  }
});
