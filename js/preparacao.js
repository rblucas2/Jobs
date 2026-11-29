/* Preparação para entrevistas, por vaga.

   Gera: pesquisa da empresa (links), apresentação ("fale-me de si") a partir do perfil-base,
   perguntas prováveis (comportamentais, técnicas da área, sobre os requisitos cumpridos e sobre as
   lacunas), perguntas a fazer ao entrevistador e a checklist do dia.
   As respostas sugeridas apontam sempre para itens reais do perfil (como no CV): a app não inventa
   experiências; ajuda a escolher os exemplos e a estruturá-los (método STAR). */
import { mercadoDe } from "./paises.js";
import { indexar } from "./perfil.js";
import { normalizar } from "./texto.js";

const enc = encodeURIComponent;

// ---------------------------------------------------------------- bancos de perguntas

const COMPORTAMENTAIS = [
  { id: "c_si", pt: "Fale-me de si.", en: "Tell me about yourself.", tipo: "pitch", dica: { pt: "2 minutos: percurso, o que faz hoje, porque esta função. Use a apresentação abaixo como base.", en: "2 minutes: background, current role, why this role. Use the pitch below as a base." } },
  { id: "c_porque", pt: "Porque quer trabalhar connosco e nesta função?", en: "Why do you want to join us and this role?", tipo: "motivacao", dica: { pt: "Ligue 2 factos da empresa (da pesquisa) a 2 experiências suas.", en: "Link 2 facts about the company (from your research) to 2 of your experiences." } },
  { id: "c_conquista", pt: "Qual foi a sua maior conquista profissional?", en: "What is your biggest professional achievement?", tipo: "resultado", dica: { pt: "STAR com um resultado quantificado do perfil.", en: "STAR with a quantified result from your profile." } },
  { id: "c_desafio", pt: "Descreva um problema difícil que resolveu.", en: "Describe a difficult problem you solved.", tipo: "responsabilidade", dica: { pt: "Situação, tarefa, ação (o que fez você), resultado.", en: "Situation, task, action (what you did), result." } },
  { id: "c_pressao", pt: "Como lida com prazos apertados e várias prioridades?", en: "How do you handle tight deadlines and competing priorities?", tipo: "responsabilidade", dica: { pt: "Um exemplo concreto (ex.: fecho mensal, entrega a cliente) e como organizou o trabalho.", en: "A concrete example (e.g. month-end close, client deliverable) and how you organised the work." } },
  { id: "c_equipa", pt: "Conte uma situação de desacordo numa equipa e como a resolveu.", en: "Tell me about a disagreement in a team and how you handled it.", tipo: "responsabilidade", dica: { pt: "Mostre escuta, dados e resultado; sem culpar ninguém.", en: "Show listening, data and outcome; don't blame anyone." } },
  { id: "c_erro", pt: "Fale de um erro que cometeu e do que aprendeu.", en: "Tell me about a mistake you made and what you learned.", tipo: "responsabilidade", dica: { pt: "Erro real e pequeno, o que corrigiu e o que mudou desde então.", en: "A real, contained mistake, how you fixed it and what you changed since." } },
  { id: "c_forcas", pt: "Quais são os seus pontos fortes e o que está a melhorar?", en: "What are your strengths and what are you working on?", tipo: "competencias", dica: { pt: "Pontos fortes com prova no perfil; um ponto a melhorar com plano concreto.", en: "Strengths backed by your profile; one area to improve with a concrete plan." } },
  { id: "c_futuro", pt: "Onde se vê daqui a 5 anos?", en: "Where do you see yourself in 5 years?", tipo: "motivacao", dica: { pt: "Ambição alinhada com o percurso típico nesta empresa.", en: "Ambition aligned with the typical career path at this firm." } },
];

const TECNICAS = {
  "Transaction Services": {
    chaves: ["transaction services", "due diligence", "financial due diligence", "deal advisory", "quality of earnings", "fdd", "tas"],
    pt: ["O que é o EBITDA ajustado (normalizado) e que ajustes faria numa due diligence financeira?", "O que é a análise de quality of earnings e para que serve ao comprador?",
      "O que é o fundo de maneio normalizado e porque influencia o preço?", "Que itens trataria como equiparados a dívida (debt-like items) na ponte para o equity value?",
      "Que riscos procuraria numa análise de receitas e margens?", "Como estruturaria um relatório de due diligence para o cliente?"],
    en: ["What is adjusted (normalised) EBITDA and which adjustments would you make in a financial due diligence?", "What is a quality of earnings analysis and why does the buyer care?",
      "What is normalised working capital and why does it affect the price?", "Which items would you treat as debt-like in the bridge to equity value?",
      "Which risks would you look for when analysing revenue and margins?", "How would you structure a due diligence report for the client?"],
  },
  "Valuation": {
    chaves: ["valuation", "avaliacao", "avaliacao de empresas", "dcf", "business valuation", "corporate finance"],
    pt: ["Como passa do EBITDA ao free cash flow to firm?", "Explique o WACC e como estima cada componente.", "Quando usaria múltiplos de mercado em vez de um DCF?",
      "O que é o valor terminal e que métodos conhece para o calcular?", "Como passa do enterprise value ao equity value?", "Que testes de sensibilidade apresentaria num modelo de avaliação?"],
    en: ["How do you get from EBITDA to free cash flow to firm?", "Explain WACC and how you estimate each component.", "When would you use trading multiples instead of a DCF?",
      "What is terminal value and which methods do you know to calculate it?", "How do you bridge from enterprise value to equity value?", "Which sensitivity analyses would you show in a valuation model?"],
  },
  "M&A": {
    chaves: ["m&a", "mergers", "acquisitions", "fusoes", "aquisicoes", "corporate finance", "deal", "transaction"],
    pt: ["Quais são as fases de um processo de venda (sell-side)?", "Qual a diferença entre share deal e asset deal?", "Locked box ou completion accounts: diferenças e quando usar cada um?",
      "Como avaliaria as sinergias de uma aquisição?", "Como funciona um LBO e o que cria valor para o fundo?", "Que informação colocaria num teaser e num information memorandum?"],
    en: ["What are the phases of a sell-side process?", "What is the difference between a share deal and an asset deal?", "Locked box vs. completion accounts: differences and when to use each?",
      "How would you assess the synergies of an acquisition?", "How does an LBO work and what creates value for the sponsor?", "What would you include in a teaser and an information memorandum?"],
  },
  "Auditoria": {
    chaves: ["auditoria", "audit", "auditor", "assurance", "revisao legal"],
    pt: ["O que é a materialidade e como a define?", "Diferença entre testes de controlo e testes substantivos?", "Como avalia o risco de distorção material numa área como as receitas?",
      "Que procedimentos faria sobre os inventários?", "O que é o ceticismo profissional e como o aplica?"],
    en: ["What is materiality and how do you set it?", "Difference between tests of controls and substantive tests?", "How do you assess the risk of material misstatement in an area like revenue?",
      "Which procedures would you perform on inventory?", "What is professional scepticism and how do you apply it?"],
  },
  "FP&A / Controlo de gestão": {
    chaves: ["fp&a", "controlo de gestao", "controlling", "controller", "business partner", "financial planning", "budget", "orcamento", "reporting"],
    pt: ["Qual a diferença entre orçamento, forecast e plano estratégico?", "Como faria a análise de desvios entre real e orçamento?", "Que KPIs acompanharia num negócio de retalho (ou do setor da vaga)?",
      "Como apresentaria resultados a um responsável não financeiro?", "Que melhorias já fez em processos de reporting?"],
    en: ["What is the difference between budget, forecast and strategic plan?", "How would you analyse variances between actuals and budget?", "Which KPIs would you track in a retail business (or the role's sector)?",
      "How would you present results to a non-finance stakeholder?", "Which improvements have you made to reporting processes?"],
  },
  "Contabilidade / Reporting": {
    chaves: ["contabilidade", "accounting", "accountant", "ifrs", "snc", "consolidacao", "consolidation", "financial reporting", "reporting"],
    pt: ["Explique a ligação entre as três demonstrações financeiras.", "Como contabiliza uma locação segundo a IFRS 16?", "Que passos tem um processo de fecho mensal bem organizado?",
      "O que são eliminações de consolidação e dê um exemplo.", "Como reconhece o rédito segundo a IFRS 15 (os cinco passos)?"],
    en: ["Explain how the three financial statements are linked.", "How do you account for a lease under IFRS 16?", "What does a well-run month-end close look like?",
      "What are consolidation eliminations? Give an example.", "How is revenue recognised under IFRS 15 (the five steps)?"],
  },
};

const PERGUNTAS_FAZER = {
  pt: ["Como é um dia ou uma semana típica nesta função?", "Que objetivos teria nos primeiros 6 meses?", "Como é a equipa e com quem trabalharia mais de perto?",
    "Que formação e acompanhamento existem para quem entra?", "Como é feita a avaliação de desempenho e a progressão?", "Que projetos ou clientes estão a ter mais procura neste momento?",
    "Quais são os próximos passos do processo?"],
  en: ["What does a typical day or week look like in this role?", "What would success look like in the first 6 months?", "How is the team organised and who would I work with most?",
    "What training and support is there for new joiners?", "How do performance reviews and promotions work?", "Which projects or clients are in highest demand right now?",
    "What are the next steps in the process?"],
};

// ---------------------------------------------------------------- geração

export const idiomaDaVaga = (vaga) => (mercadoDe(vaga.pais) === "internacional" ? "en" : "pt");

function itensPorTipo(idx, tipo) {
  const lista = [...idx.values()];
  if (tipo === "resultado") return lista.filter((i) => i.tipo === "item_experiencia" && /\d|%/.test(i.texto)).slice(0, 3);
  if (tipo === "responsabilidade") return lista.filter((i) => i.tipo === "item_experiencia").slice(0, 3);
  if (tipo === "competencias") return lista.filter((i) => i.tipo === "competencia").slice(0, 5);
  if (tipo === "pitch" || tipo === "motivacao") return lista.filter((i) => i.tipo === "resumo" || i.tipo === "experiencia").slice(0, 3);
  return [];
}

/** Áreas técnicas relevantes para a vaga (pelo cargo e pela descrição). */
export function areasTecnicas(vaga) {
  const texto = normalizar(`${vaga.cargo} ${vaga.descricao || ""}`);
  const cargo = normalizar(vaga.cargo);
  const pontuadas = Object.entries(TECNICAS).map(([nome, a]) => ({ nome, n: a.chaves.filter((k) => texto.includes(normalizar(k))).length + (a.chaves.some((k) => cargo.includes(normalizar(k))) ? 2 : 0) }));
  return pontuadas.filter((a) => a.n > 0).sort((a, b) => b.n - a.n).slice(0, 2).map((a) => a.nome);
}

/** Apresentação de ~2 minutos, montada com itens reais do perfil (com a origem de cada frase). */
export function pitch(perfil, vaga, idioma) {
  const idx = indexar(perfil);
  const exps = [...(perfil.experiencia || [])].sort((a, b) => (b.data_fim === "atual" ? "9999" : b.data_fim || "").localeCompare(a.data_fim === "atual" ? "9999" : a.data_fim || ""));
  const out = [];
  for (const r of (perfil.resumo || []).slice(0, 1)) out.push({ texto: r.texto, source_ids: [r.id] });
  const atual = exps[0];
  if (atual) out.push({ texto: idioma === "en" ? `Currently ${atual.cargo} at ${atual.empresa}.` : `Atualmente, ${atual.cargo} na ${atual.empresa}.`, source_ids: [atual.id] });
  const resultados = [...idx.values()].filter((i) => i.tipo === "item_experiencia" && /\d|%/.test(i.texto));
  const termos = new Set(normalizar(`${vaga.cargo} ${vaga.descricao || ""}`).split(" ").filter((w) => w.length > 3));
  resultados.sort((a, b) => normalizar(b.texto).split(" ").filter((w) => termos.has(w)).length - normalizar(a.texto).split(" ").filter((w) => termos.has(w)).length);
  for (const r of resultados.slice(0, 2)) out.push({ texto: r.texto, source_ids: [r.id] });
  if (exps[1]) out.push({ texto: idioma === "en" ? `Before that, ${exps[1].cargo} at ${exps[1].empresa}.` : `Antes, ${exps[1].cargo} na ${exps[1].empresa}.`, source_ids: [exps[1].id] });
  out.push({ texto: idioma === "en" ? `That is why the ${vaga.cargo} role${vaga.empresa ? ` at ${vaga.empresa}` : ""} is the natural next step for me.` : `Por isso, a função de ${vaga.cargo}${vaga.empresa ? ` na ${vaga.empresa}` : ""} é o passo natural para mim.`, source_ids: [] });
  return out;
}

export function linksPesquisaEmpresa(vaga) {
  const e = vaga.empresa || vaga.cargo;
  return [
    { rotulo: "Site da empresa", url: `https://www.google.com/search?q=${enc(e)}` },
    { rotulo: "Página no LinkedIn", url: `https://www.linkedin.com/search/results/companies/?keywords=${enc(e)}` },
    { rotulo: "Pessoas da equipa no LinkedIn", url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`${e} ${vaga.cargo}`)}` },
    { rotulo: "Avaliações no Glassdoor", url: `https://www.google.com/search?q=${enc(`site:glassdoor.com ${e} reviews interview`)}` },
    { rotulo: "Notícias recentes", url: `https://news.google.com/search?q=${enc(e)}` },
    { rotulo: "Perguntas de entrevista partilhadas", url: `https://www.google.com/search?q=${enc(`${e} ${vaga.cargo} interview questions`)}` },
  ];
}

/**
 * Preparação completa para uma vaga.
 * @param analise  última análise de compatibilidade (requisitos cumpridos e lacunas) ou null.
 */
export function gerarPreparacao(perfil, vaga, analise) {
  const idioma = idiomaDaVaga(vaga);
  const idx = indexar(perfil);
  const base = (ids) => ids.filter((i) => idx.has(i)).map((i) => ({ id: i, texto: idx.get(i).texto }));
  const perguntas = [];

  for (const q of COMPORTAMENTAIS) {
    perguntas.push({ id: q.id, categoria: "Comportamentais", pergunta: q[idioma], dica: q.dica[idioma], base: itensPorTipo(idx, q.tipo).map((i) => ({ id: i.id, texto: i.texto })) });
  }
  for (const area of areasTecnicas(vaga)) {
    TECNICAS[area][idioma].forEach((p, i) => perguntas.push({ id: `t_${normalizar(area).replace(/ /g, "_")}_${i}`, categoria: `Técnicas · ${area}`, pergunta: p,
      dica: idioma === "en" ? "Answer with the concept first, then a short example from your experience if you have one." : "Responda primeiro com o conceito e depois, se tiver, com um exemplo curto da sua experiência.", base: [] }));
  }
  for (const r of (analise && analise.requisitos_cumpridos) || []) {
    perguntas.push({ id: `r_${normalizar(r.descricao).replace(/ /g, "_")}`, categoria: "Sobre os requisitos da vaga",
      pergunta: idioma === "en" ? `Tell me about your experience with ${r.descricao}.` : `Fale da sua experiência com ${r.descricao}.`,
      dica: idioma === "en" ? "Use the evidence below: what you did, how, and the result." : "Use a evidência abaixo: o que fez, como e com que resultado.", base: base(r.evidencia_ids || []) });
  }
  for (const r of (analise && analise.lacunas) || []) {
    perguntas.push({ id: `l_${normalizar(r.descricao).replace(/ /g, "_")}`, categoria: "Lacunas (prepare uma resposta honesta)",
      pergunta: idioma === "en" ? `The role asks for ${r.descricao}. How would you handle that?` : `A vaga pede ${r.descricao}. Como compensa?`,
      dica: idioma === "en" ? "Be honest: say what you don't have, point to the closest real experience and how you would close the gap (course, practice, timeline)."
        : "Seja honesto: diga o que não tem, aponte a experiência real mais próxima e como vai fechar a lacuna (formação, prática, prazo).", base: [] });
  }
  const linguas = ((analise && [...analise.requisitos_cumpridos, ...analise.lacunas]) || []).filter((r) => r.dimensao === "linguas").map((r) => r.descricao.split(" (")[0]);
  for (const l of linguas) {
    perguntas.push({ id: `lg_${normalizar(l)}`, categoria: "Línguas", pergunta: idioma === "en" ? `Part of the interview may be in ${l}. Prepare your pitch in ${l}.` : `Parte da entrevista pode ser em ${l}. Prepare a apresentação em ${l}.`,
      dica: idioma === "en" ? "Practise out loud the pitch and two STAR examples." : "Treine em voz alta a apresentação e dois exemplos STAR.", base: [] });
  }

  return {
    idioma,
    pitch: pitch(perfil, vaga, idioma),
    perguntas,
    perguntas_fazer: PERGUNTAS_FAZER[idioma],
    pesquisa: linksPesquisaEmpresa(vaga),
    checklist: idioma === "en"
      ? ["Re-read the job description and your approved CV", "Prepare 3 STAR examples with numbers from your profile", "Research the company (links above)", "Prepare your questions for the interviewer", "Check the link/address, time zone and documents", "Write notes right after the interview (Interviews tab)"]
      : ["Reler a descrição da vaga e o CV aprovado", "Preparar 3 exemplos STAR com números do perfil", "Pesquisar a empresa (links acima)", "Preparar as perguntas para o entrevistador", "Confirmar o link ou a morada, a hora e os documentos", "Escrever as notas logo a seguir à entrevista (Entrevistas)"],
  };
}

export const NOMES_AREAS_TECNICAS = Object.keys(TECNICAS);
