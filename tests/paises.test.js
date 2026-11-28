// Mercados Portugal / Internacional: deteção do país e localização-alvo.
import assert from "node:assert/strict";
import { test } from "node:test";
import { localizacaoAlvo } from "../js/compat.js";
import * as dados from "../js/dados.js";
import { mercadoDe, noMercado, paisDe } from "../js/paises.js";
import { cfg, estado } from "./comum.js";

test("país pela localização (nome do país ou cidade, várias línguas)", () => {
  const casos = {
    "Lisboa, Portugal (Híbrido)": "PT", "Porto": "PT", "Carnaxide": "PT",
    "Brussels, Brussels Region, Belgium": "BE", "Bruxelles": "BE", "Antwerpen": "BE",
    "Luxembourg, Luxembourg": "LU", "Esch-sur-Alzette": "LU",
    "Amsterdam, North Holland, Netherlands": "NL", "Den Haag": "NL",
    "Frankfurt am Main, Hessen, Deutschland": "DE", "München": "DE",
    "Copenhagen": "DK", "København": "DK",
    "Zürich, Switzerland": "CH", "Genève": "CH",
  };
  for (const [loc, cc] of Object.entries(casos)) assert.equal(paisDe(loc), cc, loc);
});

test("país pelo domínio do link quando a localização não chega", () => {
  assert.equal(paisDe("Remoto", "https://de.indeed.com/viewjob?jk=1"), "DE");
  assert.equal(paisDe("", "https://www.jobs.lu/job/123"), "LU");
  assert.equal(paisDe("", "https://www.net-empregos.com/123/x/"), null); // .com não indica país
  assert.equal(paisDe("Remote", null), null);
});

test("palavras parecidas não enganam a deteção", () => {
  assert.equal(paisDe("Agent Services"), null); // "gent" só conta como palavra inteira
  assert.equal(paisDe("Bernardo Silva"), null);
});

test("mercados", () => {
  assert.equal(mercadoDe("PT"), "portugal");
  for (const cc of ["BE", "LU", "NL", "DE", "DK", "CH"]) assert.equal(mercadoDe(cc), "internacional");
  assert.equal(mercadoDe("FR"), null);
  assert.ok(noMercado({ pais: "LU" }, "internacional"));
  assert.ok(!noMercado({ pais: "LU" }, "portugal"));
  assert.ok(noMercado({ pais: null }, "todos"));
});

test("localização-alvo: cidades em Portugal, país inteiro no internacional", () => {
  const c = cfg();
  assert.ok(localizacaoAlvo(c, { localizacao: "Lisboa" }));
  assert.ok(!localizacaoAlvo(c, { localizacao: "Faro" })); // Portugal só conta Lisboa e Porto por defeito
  assert.ok(localizacaoAlvo(c, { localizacao: "Zürich" }));
  assert.ok(localizacaoAlvo(c, { localizacao: "Aarhus, Denmark" }));
  assert.ok(!localizacaoAlvo(c, { localizacao: "Paris, France" }));
  c.mercados.internacional.ativo = false;
  assert.ok(!localizacaoAlvo(c, { localizacao: "Zürich" }));
  c.mercados.portugal.cidades = [];
  assert.ok(localizacaoAlvo(c, { localizacao: "Faro" })); // sem cidades, conta o país inteiro
});

test("a vaga guarda o país ao ser inserida", () => {
  const e = estado();
  const id = dados.inserirVaga(e, { cargo: "Analyst", empresa: "X", localizacao: "Amsterdam", chave_normalizada: "k", fonte: "Manual" });
  assert.equal(dados.obterVaga(e, id).pais, "NL");
  dados.atualizarVaga(e, id, { pais: "BE" });
  assert.equal(dados.listarVagas(e)[0].pais, "BE");
});

test("vagas antigas (sem país) recebem o país ao carregar", () => {
  const antigo = { vagas: [{ id: "x", cargo: "A", localizacao: "Genève", link_original: null }] };
  dados.garantirEstrutura(antigo);
  assert.equal(antigo.vagas[0].pais, "CH");
});
