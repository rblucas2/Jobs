/* Países e mercados: Portugal e Internacional (Bélgica, Luxemburgo, Países Baixos, Alemanha, Dinamarca, Suíça).
   O país de uma vaga deduz-se da localização (país ou cidade) e, em alternativa, do domínio do link. */
import { normalizar } from "./texto.js";

export const PAISES = {
  PT: { nome: "Portugal", bandeira: "🇵🇹", tld: "pt", nomes: ["portugal"],
    cidades: ["lisboa", "lisbon", "porto", "oporto", "braga", "coimbra", "faro", "aveiro", "setubal", "leiria", "viseu", "evora", "funchal",
      "ponta delgada", "guimaraes", "matosinhos", "maia", "oeiras", "cascais", "sintra", "amadora", "almada", "vila nova de gaia", "carnaxide",
      "paco de arcos", "linda a velha", "algarve", "madeira", "acores"] },
  BE: { nome: "Bélgica", bandeira: "🇧🇪", tld: "be", nomes: ["belgica", "belgium", "belgique", "belgie", "belgien"],
    cidades: ["bruxelas", "brussels", "bruxelles", "brussel", "antuerpia", "antwerp", "antwerpen", "anvers", "gent", "ghent", "gand", "liege",
      "luik", "leuven", "louvain", "mechelen", "namur", "charleroi", "zaventem", "diegem", "hasselt", "brugge", "bruges", "wavre"] },
  LU: { nome: "Luxemburgo", bandeira: "🇱🇺", tld: "lu", nomes: ["luxemburgo", "luxembourg", "luxemburg", "letzebuerg"],
    cidades: ["esch sur alzette", "kirchberg", "strassen", "bertrange", "leudelange", "munsbach", "howald", "differdange", "mamer", "capellen", "hesperange"] },
  NL: { nome: "Países Baixos", bandeira: "🇳🇱", tld: "nl", nomes: ["paises baixos", "holanda", "netherlands", "the netherlands", "nederland", "holland"],
    cidades: ["amesterdao", "amsterdam", "roterdao", "rotterdam", "haia", "den haag", "the hague", "s gravenhage", "utrecht", "eindhoven",
      "amstelveen", "schiphol", "hoofddorp", "leiden", "groningen", "arnhem", "nijmegen", "tilburg", "breda", "zwolle"] },
  DE: { nome: "Alemanha", bandeira: "🇩🇪", tld: "de", nomes: ["alemanha", "germany", "deutschland", "allemagne"],
    cidades: ["berlim", "berlin", "munique", "munich", "munchen", "frankfurt", "hamburgo", "hamburg", "dusseldorf", "colonia", "cologne", "koln",
      "estugarda", "stuttgart", "hannover", "nuremberga", "nuremberg", "nurnberg", "leipzig", "dresden", "bonn", "essen", "dortmund", "mannheim", "wiesbaden"] },
  DK: { nome: "Dinamarca", bandeira: "🇩🇰", tld: "dk", nomes: ["dinamarca", "denmark", "danmark", "danemark"],
    cidades: ["copenhaga", "copenhagen", "kobenhavn", "aarhus", "arhus", "odense", "aalborg", "frederiksberg", "lyngby", "kongens lyngby", "hellerup", "ballerup"] },
  CH: { nome: "Suíça", bandeira: "🇨🇭", tld: "ch", nomes: ["suica", "switzerland", "schweiz", "suisse", "svizzera"],
    cidades: ["zurique", "zurich", "genebra", "geneva", "geneve", "genf", "basileia", "basel", "bale", "berna", "bern", "lausanne", "lausana",
      "zug", "lucerna", "lucerne", "luzern", "lugano", "winterthur", "st gallen", "neuchatel"] },
};

export const INTERNACIONAIS = ["BE", "LU", "NL", "DE", "DK", "CH"];

export const MERCADOS = {
  portugal: { nome: "Portugal", paises: ["PT"] },
  internacional: { nome: "Internacional", paises: INTERNACIONAIS },
};

const contem = (texto, termo) => new RegExp(`(^| )${termo}( |$)`).test(texto);

/** País de uma vaga (código ISO, ex.: "PT"), ou null se não for possível saber. */
export function paisDe(localizacao, link) {
  // Letras que não se decompõem como acentos (ø, æ, ß): København → kobenhavn.
  const t = normalizar(String(localizacao || "").replace(/[-–/]/g, " ").replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae").replace(/ß/g, "ss"));
  if (t) {
    // Primeiro o nome do país (mais fiável), depois a cidade.
    for (const [cc, p] of Object.entries(PAISES)) if (p.nomes.some((n) => contem(t, n))) return cc;
    for (const [cc, p] of Object.entries(PAISES)) if (p.cidades.some((c) => contem(t, c))) return cc;
  }
  if (link) {
    let host = "";
    try { host = new URL(link).hostname.toLowerCase(); } catch (e) { host = ""; }
    // Subdomínios de país (pt.indeed.com, be.linkedin.com…) e domínios nacionais (.pt, .lu…).
    for (const [cc, p] of Object.entries(PAISES)) {
      if (host.startsWith(p.tld + ".") || host.endsWith("." + p.tld)) return cc;
    }
  }
  return null;
}

/** "portugal" | "internacional" | null (país fora dos dois mercados ou desconhecido). */
export function mercadoDe(pais) {
  if (!pais) return null;
  for (const [id, m] of Object.entries(MERCADOS)) if (m.paises.includes(pais)) return id;
  return null;
}

export const nomePais = (cc) => (PAISES[cc] ? PAISES[cc].nome : cc ? cc : "País por identificar");

/** Filtro de mercado: "todos" | "portugal" | "internacional". */
export function noMercado(vaga, mercado) {
  if (!mercado || mercado === "todos") return true;
  return mercadoDe(vaga.pais) === mercado;
}
