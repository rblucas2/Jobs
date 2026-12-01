// Leitura automática da descrição pelas APIs públicas dos sites de recrutamento.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DescricaoIndisponivel, fonteDescricao, lerDescricao, podeLerAutomaticamente } from "../js/descricao.js";

const resp = (corpo, ok = true, status = 200) => ({ ok, status, json: async () => corpo, text: async () => corpo });

test("reconhece os links dos sites de recrutamento", () => {
  assert.equal(fonteDescricao("https://boards.greenhouse.io/acme/jobs/123456").url, "https://boards-api.greenhouse.io/v1/boards/acme/jobs/123456");
  assert.equal(fonteDescricao("https://job-boards.eu.greenhouse.io/acme/jobs/987?gh_src=x").nome, "Greenhouse");
  assert.equal(fonteDescricao("https://jobs.eu.lever.co/acme/1b2c-3d").url, "https://api.eu.lever.co/v0/postings/acme/1b2c-3d");
  assert.equal(fonteDescricao("https://jobs.smartrecruiters.com/Acme/744000012345678-valuation-analyst").url, "https://api.smartrecruiters.com/v1/companies/Acme/postings/744000012345678");
  assert.equal(fonteDescricao("https://acme.jobs.personio.de/job/1234567?language=en").url, "https://acme.jobs.personio.de/xml");
  assert.equal(fonteDescricao("https://acme.recruitee.com/o/valuation-analyst").url, "https://acme.recruitee.com/api/offers/valuation-analyst");
  assert.equal(fonteDescricao("https://www.linkedin.com/jobs/view/4100000001/"), null);
  assert.equal(fonteDescricao("não é link"), null);
  assert.ok(podeLerAutomaticamente({ descricao_completa: false, link_original: "https://jobs.lever.co/acme/abc" }));
  assert.ok(!podeLerAutomaticamente({ descricao_completa: true, link_original: "https://jobs.lever.co/acme/abc" }));
});

test("Greenhouse: HTML escapado vira texto", async () => {
  const r = await lerDescricao({ link_original: "https://boards.greenhouse.io/acme/jobs/1" },
    async () => resp({ title: "Analyst", location: { name: "Amsterdam" }, content: "&lt;p&gt;We value &amp;amp; build.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;DCF&lt;/li&gt;&lt;/ul&gt;" }));
  assert.equal(r.descricao, "We value & build.\n• DCF");
  assert.equal(r.localizacao, "Amsterdam");
});

test("Lever e SmartRecruiters juntam as secções", async () => {
  const lv = await lerDescricao({ link_original: "https://jobs.lever.co/acme/abc" }, async () => resp({ text: "FP&A Analyst", categories: { location: "Zürich" },
    descriptionPlain: "About us.", lists: [{ text: "Requirements", content: "<li>Excel</li><li>German C1</li>" }], additionalPlain: "Benefits." }));
  assert.equal(lv.descricao, "About us.\n\nRequirements\n• Excel\n• German C1\n\nBenefits.");
  const sr = await lerDescricao({ link_original: "https://jobs.smartrecruiters.com/Acme/12345-x" }, async (url) => {
    assert.match(url, /postings\/12345$/);
    return resp({ name: "Auditor", location: { city: "Porto", country: "pt" }, jobAd: { sections: { jobDescription: { title: "Job", text: "<p>Audit work.</p>" }, qualifications: { title: "Qualifications", text: "<p>ACCA.</p>" } } } });
  });
  assert.equal(sr.descricao, "Job\nAudit work.\n\nQualifications\nACCA.");
});

test("Personio: procura a posição pelo id no XML", async () => {
  const xml = `<workzag-jobs><position><id>1</id><name>Outra</name></position><position><id>1234567</id><name>Controller</name><office>Berlin</office>
    <jobDescriptions><jobDescription><name><![CDATA[Your tasks]]></name><value><![CDATA[<p>Monthly closing.</p>]]></value></jobDescription></jobDescriptions></position></workzag-jobs>`;
  const r = await lerDescricao({ link_original: "https://acme.jobs.personio.de/job/1234567" }, async () => resp(xml));
  assert.equal(r.cargo, "Controller");
  assert.equal(r.descricao, "Your tasks\nMonthly closing.");
});

test("LinkedIn, sites desconhecidos e erros explicam o marcador", async () => {
  await assert.rejects(lerDescricao({ link_original: "https://www.linkedin.com/jobs/view/1/" }, async () => resp({})), (e) => e instanceof DescricaoIndisponivel && /LinkedIn.*marcador/.test(e.message));
  await assert.rejects(lerDescricao({ link_original: "https://careers.acme.example/1" }, async () => resp({})), /API pública/);
  await assert.rejects(lerDescricao({ link_original: "https://jobs.lever.co/acme/abc" }, async () => { throw new TypeError("Failed to fetch"); }), /não respondeu/);
  await assert.rejects(lerDescricao({ link_original: "https://jobs.lever.co/acme/abc" }, async () => resp({}, false, 404)), /404/);
});
