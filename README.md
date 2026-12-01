# Procura de Emprego

App instalável (PWA), igual em estilo e funcionamento às apps Vida OS: abre no telemóvel e no PC,
funciona offline e fica sincronizada entre os dois através do seu Supabase (gratuito).
Recolhe vagas dos alertas do Gmail, ordena-as pela compatibilidade com o seu perfil, gera CVs
adaptados **só com dados reais** e regista as candidaturas. A submissão é sempre manual.
Especificação: [SPEC.md](SPEC.md) (inclui as adaptações feitas para o formato de app web).

Tudo é HTML/CSS/JS puro, sem servidor próprio e sem custos.

## Design

Inspirado nos trackers de candidaturas mais usados (Huntr, Teal) e em plataformas de emprego
(Otta / Welcome to the Jungle): painel inicial em grelha, cartões de vaga com as iniciais da empresa e
um indicador circular da compatibilidade, pipeline em Kanban (arrastar e largar no PC), navegação
inferior no telemóvel e barra lateral no PC, com a lista e o detalhe lado a lado. Modo claro e escuro,
ícones [Lucide](https://lucide.dev) (licença ISC) e tipografia Plus Jakarta Sans.

## Pôr online (GitHub Pages)

1. **O repositório tem de ser público** para o GitHub Pages ser gratuito (num repositório privado
   o Pages exige um plano pago). Os seus dados **não** ficam no repositório: ficam no dispositivo e no
   seu Supabase. O repositório só tem código e um perfil fictício usado nos testes.
   → Settings → General → Danger Zone → *Change visibility* → Public.
2. Settings → Pages → *Deploy from a branch* → `main` / `(root)` → Save.
3. Em cerca de 1 minuto fica em `https://<utilizador>.github.io/<repositório>/`
   (ex.: `https://rblucas2.github.io/Jobs/`).

Fica na mesma origem que as apps Vida OS (`<utilizador>.github.io`), por isso aproveita a configuração
de sincronização e o Client ID do Google que já lá tiver.

## Instalar no telemóvel / PC

- **Android/Chrome:** menu ⋮ → “Instalar app” / “Adicionar ao ecrã principal”.
- **iPhone/Safari:** Partilhar → “Adicionar ao ecrã principal”.
- **PC (Chrome/Edge):** ícone de instalar na barra de endereço.

## Sincronização telemóvel ↔ PC

Se já usa a sincronização nas apps Vida OS, **não precisa de fazer nada**: esta app usa o mesmo Supabase
e o mesmo código, numa linha própria (`app = "jobs"`). Caso contrário: ⚙︎ Definições → Sincronização
(os passos e o SQL estão na própria app). O merge é sem perdas e, se o mesmo item for alterado nos dois
dispositivos, fica a alteração mais recente desse item.

## Ligar o Gmail (uma vez)

Usa o mesmo projeto Google Cloud do Google Calendar do Vida OS:

1. Em https://console.cloud.google.com → APIs e serviços → Biblioteca → **Gmail API** → Ativar.
2. No ecrã de consentimento OAuth, em *Data access*, acrescente os âmbitos `gmail.modify` e
   `gmail.settings.basic`. Com a app em modo *Teste*, o seu e-mail tem de estar em *Test users*.
3. Na credencial **OAuth client ID (Web application)**, em *Authorized JavaScript origins*, tem de estar
   `https://<utilizador>.github.io` (se o Calendar já funciona, já está).
4. Na app: ⚙︎ → Gmail → cole o Client ID (vem preenchido se já o tiver no Vida OS) → **Ligar Gmail**.
5. **Descobrir remetentes** → escolha a fonte de cada endereço → **Gravar definições**.
6. **Criar etiquetas Vagas/\* e filtros** (pode repetir: não cria duplicados).

A autorização do Google no browser dura cerca de 1 hora; depois a app volta a pedi-la quando precisar.

## Modelo local (opcional, só no PC)

Sem modelo, a pontuação e o CV funcionam **por regras** (no telemóvel é sempre assim). No PC pode usar
o [Ollama](https://ollama.com):

```bash
ollama pull qwen3:8b            # ou outro modelo de 7–8B; confirme o mais recente e o desempenho no seu PC
# Permitir que a app (no GitHub Pages) fale com o Ollama:
#   Windows (PowerShell):  setx OLLAMA_ORIGINS "https://rblucas2.github.io"   e reinicie o Ollama
#   Mac:                   launchctl setenv OLLAMA_ORIGINS "https://rblucas2.github.io"   e reinicie o Ollama
```

Depois: ⚙︎ → Modelo local → ativar → **Testar ligação**. O browser pode pedir autorização para aceder a
dispositivos na rede local.

## Portugal e Internacional

A app separa dois mercados: **Portugal** e **Internacional** (Bélgica, Luxemburgo, Países Baixos,
Alemanha, Dinamarca e Suíça). O país de cada vaga é detetado pela localização (nome do país ou da
cidade, em várias línguas) ou pelo domínio do link, e pode ser corrigido à mão. O seletor
*Todos · Portugal · Internacional* aparece nas Vagas, nas Candidaturas e na Análise, e o Início tem
um bloco com os números de cada mercado. Em Portugal contam as cidades escolhidas (por defeito Lisboa
e Porto); no internacional, os países que ativar.

## Pesquisar vagas

No ecrã **Pesquisar** escolhe as **áreas de interesse** (com sinónimos, ex.: `Valuation|Avaliação`),
o mercado, os países ou cidades, o período (24 h, semana, mês) e palavras a excluir (ex.: estágio).

- **Links de pesquisa prontos:** um botão por plataforma e país, com a pesquisa já feita: LinkedIn,
  Indeed, Google Jobs, Big 4 e plataformas nacionais (Net-Empregos, Jobs.lu, StepStone, jobs.ch,
  Jobindex, EURES…). É o utilizador que navega, por isso respeita os termos de cada site. Guarde as
  pesquisas como alertas no LinkedIn e no Indeed: os anúncios novos entram pela recolha do Gmail.
- **Pesquisa automática (Jooble):** com uma chave gratuita da API oficial do Jooble
  ([jooble.org/api/about](https://jooble.org/api/about)), a app procura vagas das suas áreas em cada
  país e mostra-as para escolher quais adicionar (com deduplicação e pontuação).
- **LinkedIn:** não tem API pública de pesquisa e proíbe recolha automática; por isso as vagas do
  LinkedIn entram pelos alertas de e-mail ou pelos links.

### Modelos do CV

Três modelos, iguais no PDF e no Word (Definições → Modelo do CV, ou no separador *Documento* de cada CV):

- **Moderno** (por defeito): duas colunas, barra lateral azul-escura com contactos, competências e línguas.
- **Executivo**: uma coluna, letra serifada e cabeçalho centrado; sóbrio, para banca, consultoria e Big 4.
- **Clássico**: uma coluna sem fundos de cor; o mais fácil de ler pelos sistemas automáticos de recrutamento (ATS).

No PDF, desative “Cabeçalhos e rodapés” na janela de impressão.

## Descrição das vagas (automática)

Sem a descrição completa a pontuação é **provisória** (máximo 60). A app junta-a sozinha quando pode:

- **Sites de recrutamento das empresas** (Greenhouse, Lever, SmartRecruiters, Ashby, Recruitee, Personio): a descrição é lida pela API pública do site, logo ao guardar a vaga (Gmail, Jooble, importação ou à mão) ou com o botão *Ler descrição automaticamente*.
- **LinkedIn, Indeed e outros sites**: abra o anúncio (*Abrir o anúncio e usar o marcador*) e carregue no marcador **Guardar na Emprego**. Se a vaga já existir (ex.: veio de um alerta do Gmail), a descrição entra nessa vaga e a compatibilidade é recalculada; não é preciso copiar nem colar.

## Juntar vagas de outros sites

Ecrã **Pesquisar → Juntar vagas de outros sites** (e o botão **Importar** em Vagas):

1. **Marcador “Guardar na Emprego” (PC).** Arraste o botão para a barra de marcadores. Na página de uma vaga (LinkedIn, Indeed, site da empresa…), carregue no marcador: a app abre com o cargo, a empresa, o local, o link e a descrição, para confirmar. Usa os dados estruturados da página (schema.org `JobPosting`) quando existem; se a descrição não vier completa, selecione o texto do anúncio antes de carregar. Só lê a página aberta, quando carrega nele.
2. **Menu Partilhar (Android).** Com a app instalada, Partilhar → Emprego a partir da app do LinkedIn ou do browser. O iOS não permite partilhas para apps web: copie o link e use *Colar*.
3. **Colar.** Link, texto partilhado, anúncio inteiro ou células do Excel com cabeçalho (importadas como tabela).
4. **Ficheiro CSV.** Colunas reconhecidas: Cargo/Title, Empresa/Company, Local/Location, Link/URL, Estado/Status, Data de candidatura, Notas. Do LinkedIn: Definições → Privacidade dos dados → Obter uma cópia dos seus dados; importe `Job Applications.csv` (entram como *Candidatado*, com a data) e `Saved Jobs.csv`. Importar de novo não duplica vagas.

## Preencher formulários de candidatura

Marcador **“Preencher candidatura”** (no separador *Candidatar* de cada vaga). No formulário do site da empresa (Workday, SuccessFactors, Greenhouse, Lever, SmartRecruiters, Teamtailor…), preenche nome, e-mail, telefone, LinkedIn, cidade, país, cargo e empresa atuais, anos de experiência, pretensão salarial, disponibilidade e a carta-base, a partir do perfil validado e das Definições. Os campos preenchidos ficam a verde e os de anexo a laranja.

- Não altera campos já escritos, não anexa ficheiros e **nunca submete**.
- Não corre no LinkedIn nem no Indeed (as regras dessas plataformas proíbem automação): aí use as respostas para copiar do kit.
- Os dados ficam guardados no próprio marcador: arraste-o de novo depois de mudar o perfil ou as Definições.
- Formulários dentro de uma moldura de outro domínio (alguns sites embebem o Greenhouse) não são alcançáveis; abra o formulário no endereço próprio.

## Candidatar-se (kit de candidatura)

A app **não submete candidaturas**: o LinkedIn, o Indeed e os sites das empresas não permitem que
outra aplicação o faça, exigem a sua conta e podem restringir contas que usem automação. Em vez disso,
cada vaga tem um separador **Candidatar** com tudo pronto: o link para a candidatura (ou uma pesquisa
pela vaga, se o link faltar), o CV e a carta aprovados, **respostas para copiar** para os campos do
formulário (nome, contactos, cargo atual, anos de experiência, formação, línguas, competências,
pretensão salarial, disponibilidade, autorização de trabalho…), uma checklist e o botão
*Já me candidatei*. O ecrã **Candidaturas → A candidatar** ordena as vagas por prontidão e compatibilidade.

## Entrevistas e preparação

- **Entrevistas:** em cada vaga registe as rondas (data, hora, tipo, formato, entrevistadores, perguntas
  que fizeram, notas, como correu de 1 a 5, próximo passo e resultado). Registar uma entrevista passa a
  vaga para a fase *Entrevista*. **Candidaturas → Entrevistas** mostra as próximas e as passadas.
- **Preparação:** apresentação (“fale-me de si”) montada com frases do seu perfil-base; perguntas
  comportamentais; perguntas técnicas da área (Transaction Services, Valuation, M&A, Auditoria, FP&A,
  Contabilidade/IFRS); perguntas sobre cada requisito que cumpre, com a evidência do perfil; perguntas
  sobre cada lacuna, com dicas para uma resposta honesta; perguntas para fazer ao entrevistador; links
  para pesquisar a empresa; e a checklist do dia. Pode escrever a sua resposta a cada pergunta e
  marcá-la como treinada. Vagas internacionais são preparadas em inglês.

## Análise

**Candidaturas → Análise** (ou *Análise* na barra lateral do PC), por mercado e período: funil (vagas →
candidaturas → respostas → entrevistas → ofertas) com a conversão de cada etapa; taxas de resposta,
entrevista, oferta e rejeição; tempo mediano até à resposta e até à entrevista; candidaturas por semana
e meta semanal; resultados por mercado, país, fonte, área e faixa de pontuação (para ver se as vagas
mais compatíveis dão, de facto, mais entrevistas); entrevistas por tipo e avaliação média; e as
candidaturas sem resposta há mais de 3 semanas. O CSV para o Power BI continua em *Exportar CSV*.

## Fluxo diário (≈15 min)

1. **Pesquisar** (links ou Jooble) e/ou **Recolher do Gmail** os alertas.
2. **Vagas**: a lista vem ordenada pela compatibilidade; filtre por Portugal ou Internacional.
3. Numa vaga de interesse, cole a descrição completa → *Guardar e analisar*.
4. *Gerar CV adaptado* → reveja e aprove (pontos sem origem no perfil ficam bloqueados).
5. Separador **Candidatar**: abra o link, use o CV e as respostas prontas, submeta e carregue em *Já me candidatei*.
6. Quando houver entrevista: registe-a e prepare-se no separador **Preparação**; depois, notas.
7. **Candidaturas** e **Análise** para acompanhar follow-ups e taxas de sucesso.

## Como a app garante dados reais no CV

O validador (`js/validador.js`) corre sempre antes de mostrar um CV, a cada edição, na aprovação e na
exportação. Um ponto fica **não verificado** (e o CV não pode ser aprovado) se:

- não tiver `source_ids`, ou citar um ID inexistente;
- citar itens de outra experiência, ou uma competência num ponto de experiência (o que acrescentaria
  o facto “usei X neste cargo”);
- tiver um número, data ou percentagem que não exista nos itens citados (inclui números por extenso,
  “mil”, “milhões”, “50k”, “2M€”);
- mencionar uma ferramenta, certificação, competência ou língua ausente dos itens citados;
- usar termos quantitativos ou de distinção ausentes da origem (“duplicou”, “melhor”, “prémio”, “todos”…);
- mencionar um nome próprio ou sigla ausente da origem (empresa, cliente, norma).

Única exceção: no resumo, “N anos de experiência” é aceite se N não exceder os anos calculados a partir
das datas do perfil. Os cabeçalhos (cargo, empresa, datas, formação, línguas) nunca são escritos pelo
modelo: vêm do perfil-base. O validador é conservador de propósito: prefere bloquear um ponto legítimo
(que corrige à mão) a deixar passar um facto que não está no perfil.

A pontuação mede a adequação do perfil aos requisitos da vaga. **Não é uma probabilidade de
contratação.** Dimensões sem informação na vaga saem da ponderação; um requisito sem evidência válida
no perfil conta como não cumprido.

## Testes

```bash
npm install     # só para os testes (linkedom e docx)
npm test        # 144 testes, sem rede
```

Cobrem o validador do M4 (incluindo um teste de propriedade que insere números aleatórios em todos os
itens do perfil e confirma que são sempre bloqueados), parsers e deduplicação, organização do Gmail com
uma API simulada (idempotência), perfil-base, compatibilidade, aprovação/exportação e tracker.
Correm também automaticamente no GitHub a cada envio (`.github/workflows/testes.yml`).

## Limitações conhecidas

- **Parsers testados só com e-mails sintéticos.** Falta validar com uma semana de alertas reais. Os
  e-mails não reconhecidos aparecem na lista de Vagas; padrões novos acrescentam-se nas Definições.
- **O caminho com Ollama foi testado com respostas simuladas**, não com um modelo real.
- As áreas e localizações-alvo são os exemplos da especificação: confirme-as nas Definições.
- **Jooble:** testado só com respostas simuladas (sem chave real). Falta confirmar com a sua chave que a
  API aceita pedidos diretos do browser (CORS); se não aceitar, a app mostra o erro e os links de
  pesquisa continuam a funcionar.
- **Links de pesquisa:** os do LinkedIn, Indeed, Google Jobs, jobs.ch e Jobindex abrem a pesquisa no
  próprio site; para os sites cujo endereço de pesquisa muda com frequência, a pesquisa é feita pelo
  Google dentro desse site (marcados com “· G”).
- **Perguntas técnicas:** bancos de perguntas genéricos por área; não substituem a preparação
  específica para cada empresa.

## Estrutura

```
index.html  manifest.webmanifest  sw.js        App, instalação e modo offline
shared/     ui.js store.js sync.js            Base copiada das apps Vida OS (dados e sincronização)
css/app.css                                   Sistema de design da app
js/         config texto paises perfil parsers dados recolha gmail pesquisa importar kit entrevistas preparacao analise llm compat validador cv tracker
js/ecras/   inicio pesquisar importar vagas vaga candidatura pipeline analise cv perfil definicoes comum   (ecrãs)
icons/      jobs.svg + PNG para iPhone/Android
tests/      node --test (fixtures sintéticas e perfil fictício)
```
