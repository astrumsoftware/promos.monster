export interface NicheSource {
  name: string;
  url: string;
}

export interface Niche {
  id: string;
  name: string;
  keywords: string[];
  sources: NicheSource[];
}

const promobit = (slug: string, name: string): NicheSource => ({
  name: `Promobit · ${name}`,
  url: `https://www.promobit.com.br/promocoes/${slug}/`,
});

/**
 * Product category taxonomy. Keywords ending with "!" match whole words only
 * (e.g. "pet!" ignores "peteca"); otherwise matches word prefixes.
 */
export const NICHES: Niche[] = [
  {
    id: "tech",
    name: "Tech & Informática",
    keywords: [
      "notebook", "pc!", "computador", "monitor", "ssd", "hd!", "placa de video", "placa mae", "processador",
      "ryzen", "intel", "memoria ram", "teclado", "mouse", "webcam", "roteador", "impressora", "fone",
      "headset", "earbud", "caixa de som", "soundbar", "tv!", "smart tv", "televis", "tablet", "ipad",
      "kindle", "smartwatch", "smartband", "apple watch", "carregador", "power bank", "cabo usb",
      "filtro de linha", "alexa", "echo dot", "projetor", "camera", "drone", "pendrive", "cartao de memoria",
      "water cooler", "gabinete", "fonte atx", "nobreak", "airpods", "jbl",
    ],
    sources: [promobit("informatica", "Informática"), promobit("eletronicos-audio-e-video", "Eletrônicos, Áudio e Vídeo")],
  },
  {
    id: "celulares",
    name: "Celulares",
    keywords: [
      "celular", "smartphone", "iphone", "galaxy", "motorola", "moto g", "xiaomi", "redmi", "poco!",
      "realme", "capinha", "capa para celular", "pelicula",
    ],
    sources: [promobit("smartphones-tablets-e-telefones", "Celulares e Tablets")],
  },
  {
    id: "games",
    name: "Games",
    keywords: [
      "game", "playstation", "ps4!", "ps5!", "xbox", "nintendo", "switch!", "console", "dualsense",
      "controle sem fio", "joystick", "steam", "jogo!", "jogos!",
    ],
    sources: [promobit("games", "Games e Consoles")],
  },
  {
    id: "casa",
    name: "Casa & Cozinha",
    keywords: [
      "airfryer", "air fryer", "fritadeira", "cafeteira", "liquidificador", "batedeira", "panela", "frigideira",
      "micro-ondas", "microondas", "geladeira", "refrigerador", "fogao", "cooktop", "forno", "aspirador",
      "robo aspirador", "ventilador", "ar condicionado", "ar-condicionado", "maquina de lavar", "lava e seca",
      "lava-louca", "jogo de cama", "lencol", "toalha", "travesseiro", "edredom", "colchao", "sofa", "cadeira",
      "mesa!", "tapete", "cortina", "luminaria", "faqueiro", "talheres", "pote", "garrafa termica", "chaleira",
      "sanduicheira", "mixer", "purificador", "ferro de passar",
    ],
    sources: [
      promobit("eletrodomesticos", "Eletrodomésticos"),
      promobit("eletroportateis", "Eletroportáteis"),
      promobit("utensilios-domesticos", "Utensílios Domésticos"),
      promobit("cama-mesa-e-banho", "Cama, Mesa e Banho"),
      promobit("moveis-e-decoracao", "Móveis e Decoração"),
    ],
  },
  {
    id: "beleza",
    name: "Beleza & Cuidados",
    keywords: [
      "perfume", "eau de", "colonia", "maquiagem", "batom", "base liquida", "rimel", "mascara de cilios",
      "shampoo", "condicionador", "creme", "hidratante", "protetor solar", "skin care", "serum", "secador",
      "chapinha", "prancha", "escova rotativa", "barbeador", "aparador", "desodorante", "sabonete",
      "escova de dente", "creme dental", "boticario", "natura", "loreal", "nivea",
    ],
    sources: [promobit("perfumes-e-beleza", "Perfumes e Beleza"), promobit("saude-e-higiene", "Saúde e Higiene")],
  },
  {
    id: "moda",
    name: "Moda & Acessórios",
    keywords: [
      "camiseta", "camisa", "blusa", "calca", "bermuda", "short", "vestido", "saia", "tenis", "sapato",
      "sandalia", "chinelo", "bota!", "bolsa", "mochila", "carteira", "relogio", "jaqueta", "moletom",
      "casaco", "cueca", "calcinha", "sutia", "meia!", "meias!", "lingerie", "oculos", "bone!", "pijama",
      "nike", "adidas", "puma", "olympikus", "havaianas",
    ],
    sources: [
      promobit("moda-e-calcados-femininos", "Moda Feminina"),
      promobit("moda-e-calcados-masculinos", "Moda Masculina"),
      promobit("relogios-e-joias", "Relógios e Joias"),
    ],
  },
  {
    id: "fitness",
    name: "Fitness & Suplementos",
    keywords: [
      "whey", "creatina", "suplemento", "pre-treino", "pre treino", "bcaa", "colageno", "proteina", "barra de proteina",
      "termogenico", "academia", "halter", "anilha", "kettlebell", "elastico de treino", "tapete de yoga",
      "yoga", "bicicleta", "bike!", "corrida", "esteira eletrica", "squeeze", "growth", "max titanium",
      "integralmedica",
    ],
    sources: [promobit("suplementos-e-fitness", "Suplementos e Fitness"), promobit("esporte-e-lazer", "Esporte e Lazer")],
  },
  {
    id: "bebes",
    name: "Bebês & Crianças",
    keywords: [
      "bebe", "fralda", "pampers", "huggies", "infantil", "crianca", "brinquedo", "lego", "boneca", "barbie",
      "hot wheels", "carrinho de bebe", "mamadeira", "chupeta", "lenco umedecido", "berco", "cadeirinha",
      "fisher-price", "mega bloks",
    ],
    sources: [promobit("bebes-e-criancas", "Bebês e Crianças")],
  },
  {
    id: "brinquedos",
    name: "Brinquedos",
    keywords: [
      "brinquedo", "lego", "boneca", "boneco", "barbie", "hot wheels", "nerf", "pelucia", "quebra-cabeca",
      "quebra cabeca", "jogo de tabuleiro", "tabuleiro", "carrinho de controle", "pista de corrida",
      "playmobil", "funko", "massinha", "play-doh", "slime", "beyblade", "pokemon", "patinete", "velotrol",
      "triciclo", "fisher-price", "mega bloks", "hasbro", "mattel", "monopoly", "uno!", "cubo magico",
      "dinossauro", "action figure", "miniatura", "kit de montar", "blocos de montar", "casinha de boneca",
    ],
    sources: [promobit("brinquedos-e-hobbies", "Brinquedos e Hobbies")],
  },
  {
    id: "pet",
    name: "Pet",
    keywords: [
      "pet!", "pets!", "cachorro", "cao!", "caes!", "gato!", "gatos!", "racao", "areia sanitaria", "coleira",
      "peitoral", "petisco", "arranhador", "comedouro", "golden", "premier pet", "pedigree", "whiskas",
    ],
    sources: [promobit("petshop", "Pet Shop")],
  },
  {
    id: "mercado",
    name: "Mercado & Bebidas",
    keywords: [
      "biscoito", "bolacha", "cafe!", "capsula", "chocolate", "cerveja", "vinho", "vodka", "whisky", "gin!",
      "refrigerante", "leite", "arroz", "feijao", "azeite", "acucar", "sabao", "lava roupas", "detergente",
      "papel higienico", "amaciante", "nescau", "nescafe", "oreo", "heineken",
    ],
    sources: [promobit("supermercado-e-delivery", "Supermercado"), promobit("bebidas", "Bebidas")],
  },
  {
    id: "ferramentas",
    name: "Ferramentas & Reforma",
    keywords: [
      "furadeira", "parafusadeira", "martelete", "serra!", "esmerilhadeira", "ferramenta", "jogo de chaves",
      "lavadora de alta pressao", "wap", "torneira", "chuveiro", "jardim", "mangueira", "bosch", "makita",
      "dewalt", "black+decker", "tramontina",
    ],
    sources: [promobit("ferramentas-e-jardim", "Ferramentas e Jardim"), promobit("casa-e-construcao", "Casa e Construção")],
  },
  {
    id: "auto",
    name: "Carro & Moto",
    keywords: [
      "pneu", "carro", "moto!", "automotivo", "oleo de motor", "capacete", "som automotivo", "calibrador",
      "aspirador automotivo",
    ],
    sources: [promobit("pecas-e-acessorios-para-automoveis", "Carro e Moto")],
  },
  {
    id: "livros",
    name: "Livros",
    keywords: ["livro", "ebook", "e-book", "box!", "hq!", "manga!", "colecao"],
    sources: [promobit("livros-ebooks-e-ereaders", "Livros e eBooks")],
  },
  {
    id: "viagem",
    name: "Viagem",
    keywords: ["passagem", "passagens", "hotel", "hospedagem", "viagem", "mala de viagem", "pacote", "voo!", "voos!", "milhas"],
    sources: [promobit("viagem", "Viagem")],
  },
];

export const GENERAL_SOURCES: NicheSource[] = [
  { name: "Pechinchou · Ofertas do Dia", url: "https://www.pechinchou.com.br/" },
];

export const NICHES_BY_ID = new Map(NICHES.map((n) => [n.id, n]));

function normalizeForMatch(text: string): string {
  return ` ${text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9+-]+/g, " ")} `;
}

const COMPILED_PATTERNS = NICHES.map((n) => ({
  id: n.id,
  tests: n.keywords.map((kw) => {
    const exact = kw.endsWith("!");
    const term = normalizeForMatch(exact ? kw.slice(0, -1) : kw)
      .trim()
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(exact ? ` ${term} ` : ` ${term}`);
  }),
}));

export function classifyNiches(title: string): string[] {
  const normalized = normalizeForMatch(title);
  return COMPILED_PATTERNS.filter((p) => p.tests.some((re) => re.test(normalized))).map((p) => p.id);
}

export function parseNicheList(value: string | string[] | null | undefined): string[] {
  const items = Array.isArray(value) ? value : (value || "").split(",");
  return items.map((s) => s.trim()).filter((s) => NICHES_BY_ID.has(s));
}
