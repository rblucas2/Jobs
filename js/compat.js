/* M3 — Compatibilidade: análise (modelo local ou regras), saneamento e pontuação com a grelha.

   A pontuação mede a adequação do perfil aos requisitos da vaga. NÃO é uma probabilidade
   de contratação. Dimensões sem dados na vaga ficam a null e saem da ponderação. */
import { DIMENSOES, pesosNormalizados } from "./config.js";
import * as llm from "./llm.js";
import { anosExperiencia, indexar } from "./perfil.js";
import { paisDe } from "./paises.js";
import { contemTermo, normalizar, regexTermo, semAcentos, sinonimos } from "./texto.js";

export const AVISO = "A pontuação mede a adequação do perfil aos requisitos da vaga. Não é uma probabilidade de contratação.";

export const LINGUAS = {
  "Português": ["portugues", "portuguesa", "portuguese", "portugais", "portugiesisch", "portugees"],
  "Inglês": ["ingles", "inglesa", "english", "anglais", "englisch", "engels"],
  "Francês": ["frances", "francesa", "french", "francais", "franzosisch", "frans"],
  "Alemão": ["alemao", "alema", "german", "deutsch", "allemand", "duits"],
  "Luxemburguês": ["luxemburgues", "luxembourgish", "luxembourgeois", "letzebuergesch", "luxemburgisch"],
  "Espanhol": ["espanhol", "espanhola", "spanish", "espanol", "castelhano", "espagnol", "spanisch", "spaans"],
  "Italiano": ["italiano", "italiana", "italian", "italien", "italienisch", "italiaans"],
  "Neerlandês": ["neerlandes", "neerlandesa", "holandes", "dutch", "nederlands", "neerlandais", "niederlandisch", "flemish", "flamengo"],
  "Dinamarquês": ["dinamarques", "danish", "dansk", "danois", "danisch", "deens"],
};
const NIVEIS = { a1: 1, a2: 2, b1: 3, b2: 4, c1: 5, c2: 6 };
const NIVEL_PALAVRAS = [
  [/nativ|native|materna|mother ?tongue|muttersprach|langue maternelle|moedertaal|lingua mae|bilingu|first language/, 6],
  [/fluen|proficien|courant|excelente|excellent|avancad|advanced|verhandlungssicher|vloeiend|full professional|very good|muito bom|dominio|domin(e|a)/, 5],
  [/good|bom|boa|solid|working knowledge|professional working|gute|goede|bonne/, 4],
  [/interm/, 3], [/basic|basico|elementar|notions|grundkenntnisse/, 2],
];
// Frases e secções que tornam um requisito obrigatório ou apenas desejável.
const OBRIGATORIO = /(obrigatori|imprescindivel|essencial|exigid|indispensavel|required|requirement|must|mandatory|essential|necessar|minimo|minimum|at least|pelo menos|exige|obligatoire|vereist|erforderlich|zwingend|voraussetzung)/i;
const DESEJAVEL = /(valoriza|desejavel|preferencial|preferivel|mais.valia|um plus|is a plus|a plus|plus\b|nice to have|preferred|preferably|ideally|advantage|vantagem|asset|bonus|beneficial|wunschenswert|von vorteil|un atout|un plus|pluspunt|is welcome|bem.vind)/i;
const CAB_REQUISITOS = /^(requisitos|requirements|qualifications|qualificacoes|perfil|your profile|o seu perfil|o teu perfil|what you (bring|need|have)|who you are|what we('re| are) looking for|o que procuramos|procuramos|we are looking for|must.haves?|profil recherche|votre profil|ihr profil|was sie mitbringen|wat breng je mee|jouw profiel|competencias|skills|experience|experiencia)\b/i;
const CAB_DESEJAVEL = /^(valorizamos|nice to have|preferred|bonus|plus|desejavel|e uma mais.valia|it would be great|would be a plus|good to have|von vorteil|atouts|pluspunten)/i;
const ANOS = /(\d{1,2})\s*\+?\s*(?:(?:-|–|a|to|bis|tot|à)\s*\d{1,2}\s*)?(?:anos|years?|yrs|ans|jahre|jaar)\b/i;
const EXPERIENCIA_TXT = /(experi|ervaring|erfahrung|track record|background|working in|worked in|in a similar)/i;
const REMOTO = /(remot|remote|teletrabalho|home ?office|full remote)/i;
const MESTRADO = /\b(mestrado|masters?\s*(degree|in|of|em|de)|master'?s|msc|m\.sc|mba|pos-?graduacao|postgraduate)\b/i;
const LICENCIATURA = /\b(licenciatura|licenciad[oa]|bachelor|bsc|b\.sc|university degree|degree in|academic degree|higher education|ensino superior|graduacao|universitario|hochschulabschluss|studium|diplome|diploma universit|hbo|wo.niveau)\b/i;
const NOME_NIVEL = ["-", "A1", "A2", "B1", "B2", "C1", "C2"];

/** Nível CEFR (0-6) de um texto ("C1", "fluente", "nativo"...). 0 = não indicado. */
export function nivel(texto) {
  const t = semAcentos(texto || "").toLowerCase();
  const m = t.match(/\b([abc][12])\b/);
  if (m) return NIVEIS[m[1]];
  for (const [rx, n] of NIVEL_PALAVRAS) if (rx.test(t)) return n;
  return 0;
}

/** Nível pedido para uma língua: o indicador (C1, fluente…) mais próximo da menção, na mesma frase. */
function nivelPerto(frase, pos, comp) {
  const t = semAcentos(frase).toLowerCase();
  let melhor = null;
  const considerar = (i, n) => {
    const dist = i >= pos + comp ? i - (pos + comp) : pos - (i + 2);
    if (dist > 45) return;
    const d = i < pos ? dist + 8 : dist; // prefere o que vem depois ("Inglês C1"), mas aceita antes ("fluent English")
    if (!melhor || d < melhor[0]) melhor = [d, n];
  };
  for (const m of t.matchAll(/\b([abc][12])\b/g)) considerar(m.index, NIVEIS[m[1]]);
  for (const [rx, n] of NIVEL_PALAVRAS) for (const m of t.matchAll(new RegExp(rx.source, "g"))) considerar(m.index, n);
  return melhor ? melhor[1] : 0;
}

/** Linhas e frases da vaga, cada uma marcada como obrigatória e/ou desejável (pela frase ou pela secção). */
export function classificarFrases(texto) {
  const out = [];
  let modo = null;
  for (const linhaOrig of semAcentos(texto || "").split(/\n+/)) {
    const linha = linhaOrig.trim().replace(/^[•▪●◦\-–*·]\s*/, "");
    if (!linha) continue;
    const curta = linha.length <= 70 && (/:$/.test(linha) || !/[.;]$/.test(linha)) && linha.split(" ").length <= 9;
    if (curta && CAB_DESEJAVEL.test(linha)) { modo = "desej"; if (/:$/.test(linha)) continue; }
    else if (curta && CAB_REQUISITOS.test(linha)) { modo = "obrig"; if (/:$/.test(linha)) continue; }
    else if (curta && /:$/.test(linha)) { modo = null; continue; }
    for (const f of linha.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)) {
      const desej = DESEJAVEL.test(f) || (modo === "desej" && !OBRIGATORIO.test(f));
      out.push({ texto: f, desej, obrig: !desej && (OBRIGATORIO.test(f) || modo === "obrig"), modo });
    }
  }
  return out;
}

/** Obrigatório/desejável na oração onde está o termo ("Fluent English is required; French is a plus"). */
function estatuto(f, pos) {
  const t = f.texto;
  let ini = 0, fim = t.length;
  for (const m of t.matchAll(/;|,\s|\s(?:but|mas|however|aber|mais|maar)\s/gi)) { if (m.index < pos) ini = m.index + m[0].length; else { fim = m.index; break; } }
  const oracao = t.slice(ini, fim);
  const desej = DESEJAVEL.test(oracao) || (!OBRIGATORIO.test(oracao) && (f.modo === "desej" || (f.desej && !DESEJAVEL.test(t.slice(0, ini) + t.slice(fim)))));
  return { oracao, desej, obrig: !desej && (OBRIGATORIO.test(oracao) || f.modo === "obrig" || (f.obrig && !DESEJAVEL.test(t))) };
}

// Conceitos do título da vaga, em várias línguas, para comparar com a experiência do perfil.
const CONCEITOS = [
  ["Valuation", ["valuation", "valuations", "avaliacao", "avaliacoes", "avaliacao de empresas", "bewertung", "evaluation", "waardering"]],
  ["Transaction Services", ["transaction services", "transaction advisory", "deals", "deal advisory", "due diligence", "transacoes", "transactions"]],
  ["M&A", ["m&a", "fusoes", "aquisicoes", "mergers", "acquisitions", "corporate finance"]],
  ["Auditoria", ["auditoria", "audit", "auditor", "auditing", "assurance", "revisao de contas", "wirtschaftsprufung", "prufung", "auditeur"]],
  ["Contabilidade", ["contabilidade", "contabilista", "contabilistico", "accounting", "accountant", "boekhouding", "buchhaltung", "comptabilite", "comptable", "bookkeeping", "accounts payable", "accounts receivable"]],
  ["Controlo de gestão", ["controlo de gestao", "controller", "controlling", "fp&a", "planeamento financeiro", "financial planning", "business control", "controleur de gestion", "budget", "orcamento", "orcamental"]],
  ["Reporting", ["reporting", "relato financeiro", "financial reporting", "report", "relatorios"]],
  ["Fiscalidade", ["fiscalidade", "fiscal", "tax", "steuer", "fiscalite", "belasting", "impostos"]],
  ["Tesouraria", ["tesouraria", "treasury", "tresorerie", "cash management"]],
  ["Risco", ["risco", "risk", "risque", "risico", "credito", "credit"]],
  ["Investimento", ["investimento", "investment", "private equity", "asset management", "fund", "funds", "fundos", "gestao de ativos", "portfolio"]],
  ["Banca", ["banca", "banking", "bank", "banco", "bancario"]],
  ["Finanças", ["financas", "finance", "financeiro", "financeira", "financial", "finanzen", "financier", "financiele"]],
  ["Consolidação", ["consolidacao", "consolidation"]],
  ["Dados e BI", ["data", "dados", "analytics", "business intelligence", "bi"]],
];
const GENERICOS = new Set(("senior sr junior jr associate analyst analista consultant consultor consultora manager gestor gestora specialist especialista assistant assistente " +
  "lead head director diretor diretora intern internship estagio estagiario officer executive team equipa trainee graduate principal staff expert m f h w d x " +
  "and e de da do of the for em in na no com with mid level experienced profissional professional").split(" "));

const SENIORIDADE = [[/\b(director|diretor|diretora|head of|partner|vice president|vp)\b/i, 8, "Direção"], [/\b(manager|gestor|gestora|lead|principal)\b/i, 5, "Manager"],
  [/\b(senior|sr\.?|experienced)\b/i, 3, "Sénior"]];

const pct = (c, t) => (t ? Math.round((100 * c) / t) : null);

// Equivalências que se juntam ao vocabulário das Definições (mesmo que este já tenha sido gravado).
const EQUIVALENTES = {
  "fp&a": ["Financial Planning and Analysis", "Financial Planning & Analysis", "Controlo de gestão", "Controlling", "Planeamento e controlo"],
  "modelacao financeira": ["Financial modelling", "Financial modeling", "Modelação financeira", "Modelos financeiros", "Financial models"],
  "due diligence": ["Due diligence", "DD financeira"],
  "consolidacao": ["Consolidation", "Consolidação de contas"],
  "ifrs": ["IFRS", "IAS", "International Financial Reporting Standards"],
  "dcf": ["DCF", "Discounted cash flow", "Fluxos de caixa descontados"],
  "powerpoint": ["PowerPoint", "Power Point"],
};
function vocabulario(cfg, perfil) {
  const termos = [...(cfg.vocabulario.ferramentas || []), ...(cfg.vocabulario.certificacoes || [])].map(sinonimos)
    .map((g) => [...new Set([...g, ...(EQUIVALENTES[normalizar(g[0])] || [])])]);
  const conhecidos = new Set(termos.flat().map(normalizar));
  for (const c of [...perfil.competencias, ...perfil.certificacoes]) {
    if (!conhecidos.has(normalizar(c.nome)) && c.nome.length <= 40) termos.push([c.nome]);
  }
  return termos;
}

/** Língua em que o anúncio está escrito (pelas palavras mais comuns). */
export function idiomaAnuncio(texto) {
  const p = ` ${normalizar(texto)} `;
  const contar = (ws) => ws.reduce((a, w) => a + (p.split(` ${w} `).length - 1), 0);
  const c = {
    "Alemão": contar(["und", "die", "der", "mit", "fur", "sie", "wir", "ihre", "eine", "zu"]),
    "Francês": contar(["et", "les", "des", "pour", "vous", "nous", "une", "dans", "avec", "est"]),
    "Neerlandês": contar(["en", "het", "van", "voor", "je", "jouw", "wij", "met", "een", "zijn"]),
    "Dinamarquês": contar(["og", "til", "af", "med", "som", "vi", "du", "har", "det", "er"]),
    "Inglês": contar(["and", "the", "with", "for", "you", "our", "will", "are", "to", "of"]),
    "Português": contar(["e", "de", "com", "para", "os", "as", "uma", "na", "em", "que"]),
  };
  const [lingua, n] = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return n >= 8 ? lingua : null;
}

/** A vaga fica num mercado ativo (país e, se definidas, cidades) ou numa localização-alvo adicional? */
export function localizacaoAlvo(cfg, vaga) {
  const loc = `${vaga.localizacao || ""} ${(vaga.descricao || "").slice(0, 400)}`;
  if ((cfg.localizacoes_alvo || []).flatMap(sinonimos).some((s) => contemTermo(loc, s))) return true;
  const pais = vaga.pais || paisDe(vaga.localizacao, vaga.link_canonico || vaga.link_original);
  for (const m of Object.values(cfg.mercados || {})) {
    if (!m.ativo || !pais || !(m.paises || []).includes(pais)) continue;
    const cidades = (m.cidades || []).flatMap(sinonimos);
    if (!cidades.length || cidades.some((c) => contemTermo(loc, c))) return true;
  }
  return false;
}

/** Línguas do perfil: nome canónico -> [id, nível]. Um nível nativo/materno conta como C2. */
export function linguasDoPerfil(perfil) {
  const out = {};
  for (const l of perfil.linguas || []) {
    for (const [nome, sins] of Object.entries(LINGUAS)) {
      if (sins.some((s) => contemTermo(l.nome, s))) {
        const n = nivel(l.nivel) || nivel(l.nome);
        if (!out[nome] || n > out[nome][1]) out[nome] = [l.id, n];
      }
    }
  }
  return out;
}

/** Análise por palavras-chave e regras (fallback sem modelo). */
export function analisarPorRegras(cfg, perfil, vaga, hoje) {
  const idx = indexar(perfil);
  const cargo = vaga.cargo || "";
  const descricao = vaga.descricao || "";
  const texto = `${cargo}\n${descricao}`;
  const fr = classificarFrases(texto);
  const obrigatorio = (termo) => fr.some((f) => {
    const m = semAcentos(f.texto).match(regexTermo(termo));
    return m && estatuto(f, m.index).obrig;
  });
  const reqs = [];

  // Línguas: o nível pedido é o indicado junto de cada língua; "é um plus" não é obrigatório.
  const linguasPerfil = linguasDoPerfil(perfil);
  for (const [nome, sins] of Object.entries(LINGUAS)) {
    let exigido = 0, obrig = false, desej = true, mencionada = false;
    for (const f of fr) {
      const t = semAcentos(f.texto).toLowerCase();
      for (const s of sins) {
        const m = t.match(regexTermo(s, false));
        if (!m) continue;
        mencionada = true;
        const est = estatuto(f, m.index);
        const off = semAcentos(f.texto).toLowerCase().indexOf(semAcentos(est.oracao).toLowerCase());
        exigido = Math.max(exigido, nivelPerto(est.oracao, m.index - Math.max(0, off), m[0].length));
        if (!est.desej) desej = false;
        if (est.obrig) obrig = true;
      }
    }
    if (!mencionada) continue;
    exigido = exigido || 3;
    const [lid, niv] = linguasPerfil[nome] || [null, 0];
    let ok, just;
    if (lid === null) { ok = false; just = "não consta do perfil (acrescente-a em Perfil → Línguas, com o nível)"; }
    else if (niv === 0) { ok = exigido <= 4; just = ok ? "no perfil (nível não indicado)" : "nível não indicado no perfil: indique-o em Perfil → Línguas"; }
    else { ok = niv >= exigido; just = ok ? `no perfil: ${NOME_NIVEL[niv] === "C2" && niv === 6 ? "C2/nativo" : NOME_NIVEL[niv]}` : `perfil: ${NOME_NIVEL[niv]}, pedido ${NOME_NIVEL[exigido]}`; }
    const obrigatoria = obrig && !desej;
    reqs.push({ descricao: `${nome} (nível pedido ≈ ${NOME_NIVEL[exigido]})`, dimensao: "linguas", obrigatorio: obrigatoria,
      eliminatorio: obrigatoria && !(lid !== null && niv === 0), cumprido: ok, evidencia_ids: ok ? [lid] : [], justificacao: just });
  }
  // Anúncio escrito numa língua que não consta do perfil (ex.: só em alemão): indicação, não eliminatória.
  const lingAnuncio = descricao.length > 300 ? idiomaAnuncio(descricao) : null;
  if (lingAnuncio && !reqs.some((r) => r.descricao.startsWith(lingAnuncio))) {
    const [lid, niv] = linguasPerfil[lingAnuncio] || [null, 0];
    const ok = lid !== null && (niv === 0 || niv >= 4);
    reqs.push({ descricao: `${lingAnuncio} (o anúncio está escrito em ${lingAnuncio.toLowerCase()})`, dimensao: "linguas", obrigatorio: false, eliminatorio: false,
      cumprido: ok, evidencia_ids: ok ? [lid] : [], justificacao: ok ? "no perfil" : "a língua do anúncio não consta do perfil com nível B2 ou superior" });
  }

  // Anos de experiência: só números em frases sobre experiência ("3+ years of experience").
  const anosPerfil = anosExperiencia(perfil, hoje);
  const fAnos = fr.find((f) => EXPERIENCIA_TXT.test(f.texto) && ANOS.test(f.texto) && Number(f.texto.match(ANOS)[1]) <= 20);
  if (fAnos) {
    const pedidos = Number(fAnos.texto.match(ANOS)[1]);
    const ok = anosPerfil >= pedidos;
    reqs.push({ descricao: `${pedidos}+ anos de experiência`, dimensao: "experiencia", obrigatorio: !fAnos.desej, eliminatorio: false, cumprido: ok,
      evidencia_ids: ok ? perfil.experiencia.map((e) => e.id) : [], justificacao: `perfil: ${anosPerfil} anos` });
  } else {
    // Sem número explícito, a senioridade do título dá uma referência (não obrigatória).
    const sen = SENIORIDADE.find(([rx]) => rx.test(semAcentos(cargo)));
    if (sen) {
      const ok = anosPerfil >= sen[1];
      reqs.push({ descricao: `Senioridade ${sen[2]} (≈${sen[1]}+ anos)`, dimensao: "experiencia", obrigatorio: false, eliminatorio: false, cumprido: ok,
        evidencia_ids: ok ? perfil.experiencia.map((e) => e.id) : [], justificacao: `perfil: ${anosPerfil} anos` });
    }
  }

  // Formação: "Licenciatura ou Mestrado" pede a licenciatura; só "Mestrado" pede o mestrado.
  const temGrau = (rx) => perfil.formacao.filter((f) => rx.test(semAcentos(f.grau))).map((f) => f.id);
  const LIC_EXPLICITA = /\b(licenciatura|licenciad[oa]|bachelor|bsc|b\.sc)\b/i;
  const fLic = fr.filter((f) => LICENCIATURA.test(f.texto) && (!MESTRADO.test(f.texto) || LIC_EXPLICITA.test(f.texto))), fMest = fr.filter((f) => MESTRADO.test(f.texto));
  if (fLic.length || fMest.length) {
    const nomeGrau = fLic.length ? "Licenciatura" : "Mestrado";
    const fs = fLic.length ? fLic : fMest;
    const ev = nomeGrau === "Licenciatura" ? [...new Set([...temGrau(LICENCIATURA), ...temGrau(MESTRADO), ...temGrau(/doutor|phd|doctor/i)])] : [...new Set([...temGrau(MESTRADO), ...temGrau(/doutor|phd|doctor/i)])];
    reqs.push({ descricao: nomeGrau, dimensao: "requisitos_obrigatorios", obrigatorio: fs.some((f) => f.obrig), eliminatorio: false,
      cumprido: ev.length > 0, evidencia_ids: ev, justificacao: ev.length ? "no perfil" : "não consta do perfil" });
  }

  // Competências técnicas, ferramentas e certificações
  for (const grupo of vocabulario(cfg, perfil)) {
    const encontrado = grupo.find((t) => contemTermo(texto, t));
    if (!encontrado) continue;
    const ev = [...new Set(grupo.flatMap((t) => [...idx.values()].filter((i) => contemTermo(i.texto, t)).map((i) => i.id)))].sort();
    reqs.push({ descricao: grupo[0], dimensao: "competencias_tecnicas", obrigatorio: obrigatorio(encontrado), eliminatorio: false,
      cumprido: ev.length > 0, evidencia_ids: ev, justificacao: ev.length ? "no perfil" : "não consta do perfil" });
  }

  // Tipo de experiência: conceitos do título (em várias línguas) presentes na experiência e no resumo do perfil.
  const textoExp = [...idx.values()].filter((i) => ["experiencia", "item_experiencia", "resumo"].includes(i.tipo)).map((i) => i.contexto).join("\n");
  const tem = (txt, t) => regexTermo(t, false).test(semAcentos(txt));
  const conceitos = CONCEITOS.filter(([, ts]) => ts.some((t) => tem(cargo, t)));
  let tipo;
  if (conceitos.length) {
    const presentes = conceitos.filter(([, ts]) => ts.some((t) => tem(textoExp, t)));
    tipo = Math.round((100 * presentes.length) / conceitos.length);
  } else {
    const palavras = normalizar(cargo).split(" ").filter((w) => w.length > 3 && !GENERICOS.has(w));
    const norm = normalizar(textoExp);
    tipo = palavras.length ? Math.round((100 * palavras.filter((w) => norm.includes(w.slice(0, Math.max(5, w.length - 2)))).length) / palavras.length) : null;
  }

  // Localização
  const locVaga = `${vaga.localizacao || ""} ${descricao.slice(0, 400)}`;
  const noAlvo = localizacaoAlvo(cfg, vaga);
  let loc;
  if (REMOTO.test(semAcentos(locVaga)) && cfg.aceita_remoto) loc = 100;
  else if (vaga.localizacao || noAlvo) loc = noAlvo ? 100 : 0;
  else loc = null;

  // Áreas-alvo
  const areas = (cfg.areas_alvo || []).flatMap(sinonimos);
  let area;
  if (areas.some((s) => contemTermo(cargo, s))) area = 100;
  else if (areas.some((s) => contemTermo(descricao, s))) area = 60;
  else area = areas.length ? 0 : null;

  const porDim = (dim) => { const rs = reqs.filter((r) => r.dimensao === dim); return pct(rs.filter((r) => r.cumprido).length, rs.length); };
  const obrig = reqs.filter((r) => r.obrigatorio);
  const expAnos = porDim("experiencia");
  const exp = expAnos !== null && tipo != null ? Math.round(0.6 * expAnos + 0.4 * tipo) : (expAnos !== null ? expAnos : tipo);

  const cumpridos = reqs.filter((r) => r.cumprido), falta = reqs.filter((r) => !r.cumprido);
  let resumo = `Cumpre ${cumpridos.length} de ${reqs.length} requisitos detetados na vaga.`;
  if (falta.length) resumo += " Lacunas: " + falta.slice(0, 4).map((r) => r.descricao).join(", ") + ".";
  if (conceitos.length) resumo += ` Área do cargo: ${conceitos.map((c) => c[0]).join(", ")}${tipo === 100 ? " (presente na sua experiência)" : tipo ? " (em parte na sua experiência)" : " (não aparece na sua experiência)"}.`;
  if (!reqs.length) resumo = "Não foram detetados requisitos concretos no texto da vaga." + (vaga.descricao_completa ? "" : " Falta a descrição completa.");
  return {
    subpontuacoes: {
      requisitos_obrigatorios: pct(obrig.filter((r) => r.cumprido).length, obrig.length),
      experiencia: exp, competencias_tecnicas: porDim("competencias_tecnicas"), linguas: porDim("linguas"),
      localizacao_condicoes: loc, alinhamento_areas: area,
    },
    requisitos: reqs, resumo,
  };
}

// ---------------------------------------------------------------- modelo local

const SISTEMA = `És um analista de recrutamento rigoroso. Avalias a adequação de um perfil a uma vaga.
Regras:
- Usa APENAS a informação do perfil fornecido. Não presumas competências que não estejam escritas.
- Para cada requisito da vaga indica se é obrigatório, se é eliminatório (ex.: língua obrigatória,
  autorização legal, certificação exigida) e se o perfil o cumpre.
- Um requisito só está cumprido se indicares em evidencia_ids os IDs exatos dos itens do perfil que o comprovam.
- As subpontuações (0-100) avaliam cada dimensão; usa null quando a vaga não dá informação sobre a dimensão.
- O resumo tem 2-3 frases factuais. Nunca fales em probabilidade de ser contratado.`;

const subSchema = { anyOf: [{ type: "integer", minimum: 0, maximum: 100 }, { type: "null" }] };
export const SCHEMA_ANALISE = {
  type: "object", required: ["subpontuacoes", "requisitos", "resumo"],
  properties: {
    subpontuacoes: { type: "object", properties: Object.fromEntries(DIMENSOES.map((d) => [d, subSchema])) },
    requisitos: { type: "array", items: { type: "object", required: ["descricao", "dimensao", "cumprido", "evidencia_ids"], properties: {
      descricao: { type: "string" }, dimensao: { type: "string", enum: DIMENSOES }, obrigatorio: { type: "boolean" },
      eliminatorio: { type: "boolean" }, cumprido: { type: "boolean" }, evidencia_ids: { type: "array", items: { type: "string" } },
      justificacao: { type: "string" } } } },
    resumo: { type: "string" },
  },
};

export function validarAnalise(o) {
  llm.exigir(o && typeof o === "object", "resposta vazia");
  const sub = {};
  for (const d of DIMENSOES) {
    const v = (o.subpontuacoes || {})[d];
    if (v === null || v === undefined) { sub[d] = null; continue; }
    llm.exigir(Number.isFinite(v) && v >= 0 && v <= 100, `subpontuação inválida em ${d}`);
    sub[d] = Math.round(v);
  }
  llm.exigir(Array.isArray(o.requisitos), "requisitos tem de ser uma lista");
  const requisitos = o.requisitos.map((r) => {
    llm.exigir(typeof r.descricao === "string" && DIMENSOES.includes(r.dimensao), "requisito inválido");
    return { descricao: r.descricao, dimensao: r.dimensao, obrigatorio: !!r.obrigatorio, eliminatorio: !!r.eliminatorio,
      cumprido: !!r.cumprido, evidencia_ids: llm.listaDeTextos(r.evidencia_ids || [], "evidencia_ids"), justificacao: String(r.justificacao || "") };
  });
  return { subpontuacoes: sub, requisitos, resumo: String(o.resumo || "") };
}

export async function analisarPorLLM(cfg, perfil, vaga, hoje) {
  const linhas = [`Anos de experiência (calculados): ${anosExperiencia(perfil, hoje)}`];
  for (const i of indexar(perfil).values()) linhas.push(`[${i.id}] (${i.tipo}) ${i.texto}`);
  const utilizador = `PERFIL (cada linha tem o ID do item):\n${linhas.join("\n")}\n\n` +
    `ÁREAS-ALVO: ${cfg.areas_alvo.join(", ")}\nMERCADOS-ALVO: ${Object.entries(cfg.mercados || {}).filter(([, m]) => m.ativo).map(([k, m]) => `${k} (${m.paises.join(", ")}${m.cidades.length ? ": " + m.cidades.join(", ") : ""})`).join("; ")} (aceita remoto: ${cfg.aceita_remoto})\n\n` +
    `VAGA:\nCargo: ${vaga.cargo}\nEmpresa: ${vaga.empresa}\nLocalização: ${vaga.localizacao}\nDescrição:\n${vaga.descricao || ""}`;
  return llm.gerarJson(cfg, SISTEMA, utilizador, SCHEMA_ANALISE, validarAnalise);
}

// ---------------------------------------------------------------- saneamento e pontuação

/** Evidências com IDs inexistentes são removidas; requisito sem evidência válida não está cumprido.
 *  A subpontuação de requisitos obrigatórios é recalculada a partir dos requisitos. */
export function sanear(analise, perfil) {
  const ids = new Set(indexar(perfil).keys());
  for (const r of analise.requisitos) {
    const validos = r.evidencia_ids.filter((i) => ids.has(i));
    if (r.cumprido && !validos.length) { r.cumprido = false; r.justificacao = (r.justificacao + " [sem evidência válida no perfil]").trim(); }
    r.evidencia_ids = r.cumprido ? validos : [];
  }
  const obrig = analise.requisitos.filter((r) => r.obrigatorio);
  if (obrig.length) analise.subpontuacoes.requisitos_obrigatorios = pct(obrig.filter((r) => r.cumprido).length, obrig.length);
  return analise;
}

export const LIMITE_PRELIMINAR = 60;
export function pontuar(cfg, analise, preliminar, metodo) {
  const pesos = pesosNormalizados(cfg);
  const sub = analise.subpontuacoes;
  const usados = DIMENSOES.filter((d) => sub[d] !== null && sub[d] !== undefined && pesos[d] > 0);
  let glob = 0;
  if (usados.length) {
    const total = usados.reduce((a, d) => a + pesos[d], 0);
    glob = Math.round(usados.reduce((a, d) => a + sub[d] * pesos[d], 0) / total);
  }
  const eliminatoria = analise.requisitos.some((r) => r.eliminatorio && !r.cumprido);
  if (eliminatoria) glob = Math.min(glob, Number(cfg.compatibilidade.limite_eliminatoria ?? 49));
  // Sem a descrição completa não se conhecem os requisitos: a pontuação fica limitada (provisória).
  if (preliminar) glob = Math.min(glob, LIMITE_PRELIMINAR);
  return {
    pontuacao_global: Math.max(0, Math.min(100, glob)), subpontuacoes: { ...sub },
    requisitos_cumpridos: analise.requisitos.filter((r) => r.cumprido), lacunas: analise.requisitos.filter((r) => !r.cumprido),
    preliminar, eliminatoria_falhada: eliminatoria, metodo,
    resumo: ((preliminar ? `Provisória (máx. ${LIMITE_PRELIMINAR}): falta a descrição completa da vaga. ` : "") + (analise.resumo || "")).trim(),
  };
}

/** usarLLM: true/false, ou undefined = decidir pela configuração e disponibilidade. */
export async function analisarVaga(cfg, perfil, vaga, { usarLLM, hoje } = {}) {
  const preliminar = !vaga.descricao_completa;
  if (usarLLM === undefined) {
    usarLLM = (!preliminar || cfg.compatibilidade.preliminar_com_llm) && cfg.ollama.ativo && (await llm.estado(cfg))[0];
  }
  let analise = null, metodo = "regras";
  if (usarLLM) {
    try { analise = await analisarPorLLM(cfg, perfil, vaga, hoje); metodo = "llm"; } catch (e) { analise = null; }
  }
  if (!analise) analise = analisarPorRegras(cfg, perfil, vaga, hoje);
  return pontuar(cfg, sanear(analise, perfil), preliminar, metodo);
}
