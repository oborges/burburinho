// Concept D content in English and Brazilian Portuguese.
// URL parameters: ?lang=pt, ?long (stress copy), ?n=10|50|148|400|1000|5000, ?theme=night.
const q = new URLSearchParams(location.search);
export type Lang = "en" | "pt";
export const LANG: Lang = q.get("lang") === "pt" ? "pt" : "en";
export const LONG = q.has("long");
export const SIZES = [10, 50, 148, 400, 1000, 5000] as const;
export const N = SIZES.includes(Number(q.get("n")) as (typeof SIZES)[number]) ? Number(q.get("n")) : 148;
export const JOIN_HOST = "burburinho.app";
export const JOIN_CODE = "4821 7305";
export const JOIN_URL = `https://${JOIN_HOST}/48217305`;

const en = {
  deck: "Cloud & AI Strategy 2027",
  deckSub: "Leadership offsite, day one",
  question: "Which technology will have the greatest impact on your organization?",
  options: ["Generative AI", "Hybrid Cloud", "Quantum Computing", "Cybersecurity"],
  longQuestion: "Thinking about the next two years, which technology will have the greatest measurable impact on how your organization serves customers and runs its operations?",
  longOptions: ["Generative AI and autonomous agents", "Hybrid and multicloud infrastructure", "Quantum computing for optimization", "Cybersecurity, identity and data protection"],
  multiQuestion: "Which two capabilities should we fund first?",
  multiOptions: ["Internal AI assistant", "Data platform upgrade", "Zero-trust networking", "Cloud cost controls", "Developer portal"],
  cloudQuestion: "In one word, what slows AI adoption down?",
  words: [["data quality", 31], ["skills", 24], ["governance", 19], ["cost", 17], ["trust", 15], ["legacy", 12], ["security", 11], ["budget", 8], ["talent", 7], ["culture", 6], ["latency", 4], ["vendors", 3]] as [string, number][],
  openQuestion: "What is one thing we should stop doing in 2027?",
  open: [
    ["Approving every cloud purchase through three committees.", 34],
    ["Building internal tools that already exist as open source.", 27],
    ["Treating security reviews as the last step instead of the first.", 22],
    ["Running pilots without deciding what success looks like.", 19],
    ["Weekly status meetings that could be a written update.", 17],
    ["Keeping customer data in six different places.", 12],
  ] as [string, number][],
  scalesQuestion: "How ready is your team for 2027?",
  scales: [["Data platform", [6, 14, 38, 41, 21]], ["AI literacy", [18, 37, 40, 19, 6]], ["Security posture", [3, 9, 27, 52, 29]]] as [string, number[]][],
  scaleMin: "Not ready", scaleMax: "Fully ready",
  rankingQuestion: "Rank our 2027 priorities",
  ranking: [["Customer data platform", 1.8, 58], ["AI assistant for support", 2.3, 37], ["Cloud cost program", 2.9, 19], ["Developer portal", 3.4, 8], ["Office network refresh", 4.6, 4]] as [string, number, number][],
  quizQuestion: "What share of our workloads already runs in the cloud?",
  quizOptions: ["About 25%", "About 45%", "About 65%", "About 85%"],
  leaderboard: "Quiz leaderboard",
  leaders: [["Quiet Heron", 4820, 2], ["Rafa", 4610, 0], ["Team Lisbon", 4475, 3], ["Ana S.", 4190, -1], ["Blue Otter", 3980, 1], ["Kofi", 3815, -2], ["Night Owl", 3660, 0], ["M. Duarte", 3502, 4]] as [string, number, number][],
  qaTitle: "Questions for the CTO",
  qa: [["How will we fund the GPU capacity we need next year?", 41, false], ["Which teams pilot the internal assistant first?", 27, false], ["Do we keep a sovereign-cloud option for EU customer data?", 22, false], ["Will the data platform replace the current warehouse?", 15, true]] as [string, number, boolean][],
  notes: "Pause on Quantum. Ask the people who chose it to explain why before moving on. Then show the bars for exact numbers.",
  ui: {
    joinAt: "Join at", code: "Code", answers: "answers", of: "of", people: "people", here: "people are here",
    answered: (a: number, n: number) => `${a} of ${n} people answered`,
    hidden: "Results are hidden until the presenter reveals them",
    eachDot: (u: number) => `Each dot is ${u} people. A partly filled dot is the remainder.`,
    oneDot: "Each dot is one person.",
    waitingTitle: "Get your phone ready",
    waitingSub: "We start in a moment. Scan the code or type it at",
    votes: "votes", avg: "average", firsts: "ranked it first", likes: "likes", answeredQ: "Answered",
    respondents: (n: number) => `${n} responses`,
    pts: "points",
    joinTitle: "Join a presentation", enterCode: "Enter the code on the screen", nameLabel: "Your name, if you want to share it",
    namePh: "Optional", join: "Join", youreIn: "You are in.", waitFor: "Waiting for Marina Duarte to start.",
    othersHere: (n: number) => `${n} people are here with you`,
    chooseOne: "Choose one", chooseTwo: "Choose up to two", chosen: (a: number, b: number) => `${a} of ${b} chosen`,
    send: "Send answer", choose: "Choose an answer", sent: "Your answer is in.", youChose: "You chose",
    joined: (a: number, n: number) => `${a} of ${n} people have answered. Results appear on the main screen.`,
    change: "Change answer", react: "React",
    addWord: "Add a word", wordsLeft: (k: number) => `${k} of 3 words left`, sendWords: "Send words", wordsSent: "Your words are on the screen.",
    quizTime: "seconds left", lockedIn: "Locked in", quizWait: "The answer is revealed on the main screen.",
    reconnecting: "Reconnecting", lost: "The connection dropped.", saved: (l: string) => `Your answer ${l} is saved on this phone and will be sent as soon as you are back online.`, retry: "Try again now",
    question: (i: number, n: number) => `Question ${i} of ${n}`,
  },
};

const pt: typeof en = {
  deck: "Estratégia de Nuvem e IA 2027",
  deckSub: "Encontro de lideranças, primeiro dia",
  question: "Qual tecnologia terá o maior impacto na sua organização?",
  options: ["IA generativa", "Nuvem híbrida", "Computação quântica", "Cibersegurança"],
  longQuestion: "Pensando nos próximos dois anos, qual tecnologia terá o maior impacto mensurável na forma como sua organização atende clientes e conduz as operações?",
  longOptions: ["IA generativa e agentes autônomos", "Infraestrutura híbrida e multinuvem", "Computação quântica para otimização", "Cibersegurança, identidade e proteção de dados"],
  multiQuestion: "Quais duas capacidades devemos financiar primeiro?",
  multiOptions: ["Assistente interno de IA", "Modernização da plataforma de dados", "Rede de confiança zero", "Controle de custos de nuvem", "Portal do desenvolvedor"],
  cloudQuestion: "Em uma palavra, o que atrasa a adoção de IA?",
  words: [["qualidade dos dados", 31], ["capacitação", 24], ["governança", 19], ["custo", 17], ["confiança", 15], ["legado", 12], ["segurança", 11], ["orçamento", 8], ["talentos", 7], ["cultura", 6], ["latência", 4], ["fornecedores", 3]],
  openQuestion: "O que devemos parar de fazer em 2027?",
  open: [
    ["Aprovar toda compra de nuvem em três comitês diferentes.", 34],
    ["Criar ferramentas internas que já existem como código aberto.", 27],
    ["Tratar a revisão de segurança como a última etapa, e não a primeira.", 22],
    ["Rodar pilotos sem definir o que é sucesso.", 19],
    ["Reuniões semanais de status que poderiam ser um texto.", 17],
    ["Guardar dados de clientes em seis lugares diferentes.", 12],
  ],
  scalesQuestion: "Quão preparada sua equipe está para 2027?",
  scales: [["Plataforma de dados", [6, 14, 38, 41, 21]], ["Letramento em IA", [18, 37, 40, 19, 6]], ["Postura de segurança", [3, 9, 27, 52, 29]]],
  scaleMin: "Nada preparada", scaleMax: "Totalmente preparada",
  rankingQuestion: "Ordene nossas prioridades para 2027",
  ranking: [["Plataforma de dados de clientes", 1.8, 58], ["Assistente de IA para o atendimento", 2.3, 37], ["Programa de custos de nuvem", 2.9, 19], ["Portal do desenvolvedor", 3.4, 8], ["Renovação da rede dos escritórios", 4.6, 4]],
  quizQuestion: "Que parcela das nossas cargas de trabalho já roda na nuvem?",
  quizOptions: ["Cerca de 25%", "Cerca de 45%", "Cerca de 65%", "Cerca de 85%"],
  leaderboard: "Placar do quiz",
  leaders: [["Garça Tranquila", 4820, 2], ["Rafa", 4610, 0], ["Time Lisboa", 4475, 3], ["Ana S.", 4190, -1], ["Lontra Azul", 3980, 1], ["Kofi", 3815, -2], ["Coruja", 3660, 0], ["M. Duarte", 3502, 4]],
  qaTitle: "Perguntas para o CTO",
  qa: [["Como vamos financiar a capacidade de GPU que precisaremos no próximo ano?", 41, false], ["Quais equipes testam primeiro o assistente interno?", 27, false], ["Manteremos uma opção de nuvem soberana para dados de clientes da UE?", 22, false], ["A plataforma de dados vai substituir o data warehouse atual?", 15, true]],
  notes: "Pare na computação quântica. Peça para quem escolheu explicar o motivo antes de seguir. Depois mostre as barras com os números exatos.",
  ui: {
    joinAt: "Entre em", code: "Código", answers: "respostas", of: "de", people: "pessoas", here: "pessoas presentes",
    answered: (a, n) => `${a} de ${n} pessoas responderam`,
    hidden: "Os resultados ficam ocultos até a apresentadora revelar",
    eachDot: (u) => `Cada ponto representa ${u} pessoas. Um ponto parcialmente preenchido é o restante.`,
    oneDot: "Cada ponto é uma pessoa.",
    waitingTitle: "Prepare o seu celular",
    waitingSub: "Já vamos começar. Escaneie o código ou digite em",
    votes: "votos", avg: "média", firsts: "colocaram em primeiro", likes: "curtidas", answeredQ: "Respondida",
    respondents: (n) => `${n} respostas`,
    pts: "pontos",
    joinTitle: "Entrar em uma apresentação", enterCode: "Digite o código que aparece na tela", nameLabel: "Seu nome, se quiser compartilhar",
    namePh: "Opcional", join: "Entrar", youreIn: "Você está dentro.", waitFor: "Aguardando Marina Duarte começar.",
    othersHere: (n) => `${n} pessoas estão aqui com você`,
    chooseOne: "Escolha uma", chooseTwo: "Escolha até duas", chosen: (a, b) => `${a} de ${b} escolhidas`,
    send: "Enviar resposta", choose: "Escolha uma resposta", sent: "Sua resposta foi registrada.", youChose: "Você escolheu",
    joined: (a, n) => `${a} de ${n} pessoas já responderam. Os resultados aparecem na tela principal.`,
    change: "Mudar resposta", react: "Reagir",
    addWord: "Adicione uma palavra", wordsLeft: (k) => `Restam ${k} de 3 palavras`, sendWords: "Enviar palavras", wordsSent: "Suas palavras estão na tela.",
    quizTime: "segundos restantes", lockedIn: "Resposta travada", quizWait: "A resposta certa aparece na tela principal.",
    reconnecting: "Reconectando", lost: "A conexão caiu.", saved: (l) => `Sua resposta ${l} está salva neste celular e será enviada assim que a conexão voltar.`, retry: "Tentar agora",
    question: (i, n) => `Pergunta ${i} de ${n}`,
  },
};

export const T = LANG === "pt" ? pt : en;
export const QUESTION = LONG ? T.longQuestion : T.question;
export const LABELS = LONG ? T.longOptions : T.options;
export const WEIGHTS = [52, 34, 14, 26];
export const LETTERS = "ABCDEFGH";

/** Responses for an audience size, split across options by the reference distribution (largest remainder). */
export function distribution(n: number, weights = WEIGHTS, rate = 126 / 148): number[] {
  const total = Math.max(1, Math.round(n * rate));
  const sum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => (w / sum) * total);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) out[i]++; });
  return out;
}

/** Percentages that always add up to 100 (largest remainder). */
export function percents(counts: number[]): number[] {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) return counts.map(() => 0);
  const raw = counts.map((c) => (c / total) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left-- > 0) out[i]++; });
  return out;
}

export const DECKS = LANG === "pt"
  ? [
    { id: "cloud27", title: pt.deck, slides: 9, people: 148, edited: "há 2 min", when: "Ao vivo agora", owner: "Marina Duarte", mine: true, status: "live" as const, cover: 1 },
    { id: "allhands", title: "All-hands de Engenharia do 1º trimestre", slides: 12, people: 212, edited: "ontem", when: "14 de jan.", owner: "Marina Duarte", mine: true, status: "done" as const, cover: 2 },
    { id: "sec", title: "Workshop de Segurança da Plataforma", slides: 14, people: 36, edited: "seg.", when: "9 de jan.", owner: "Kofi Mensah", mine: false, status: "done" as const, cover: 6 },
    { id: "cab", title: "Conselho Consultivo de Clientes, Lisboa", slides: 7, people: 24, edited: "11 de dez.", when: "11 de dez.", owner: "Ana Souza", mine: false, status: "done" as const, cover: 4 },
    { id: "town", title: "Town hall de Dados e IA", slides: 6, people: 1840, edited: "28 de nov.", when: "28 de nov.", owner: "Marina Duarte", mine: true, status: "done" as const, cover: 8 },
    { id: "kick", title: "Kickoff de Parceiros 2027", slides: 3, people: null, edited: "há 3 h", when: "Nunca apresentada", owner: "Ana Souza", mine: false, status: "draft" as const, cover: 0 },
    { id: "onb", title: "Integração: primeira semana", slides: 8, people: 18, edited: "5 de dez.", when: "5 de dez.", owner: "Marina Duarte", mine: true, status: "done" as const, cover: 3 },
    { id: "retro", title: "Retrospectiva da Sprint 48", slides: 5, people: 9, edited: "2 de dez.", when: "2 de dez.", owner: "Kofi Mensah", mine: false, status: "done" as const, cover: 5 },
  ]
  : [
    { id: "cloud27", title: en.deck, slides: 9, people: 148, edited: "2 min ago", when: "Live now", owner: "Marina Duarte", mine: true, status: "live" as const, cover: 1 },
    { id: "allhands", title: "Q1 Engineering All-Hands", slides: 12, people: 212, edited: "Yesterday", when: "Jan 14", owner: "Marina Duarte", mine: true, status: "done" as const, cover: 2 },
    { id: "sec", title: "Platform Security Workshop", slides: 14, people: 36, edited: "Monday", when: "Jan 9", owner: "Kofi Mensah", mine: false, status: "done" as const, cover: 6 },
    { id: "cab", title: "Customer Advisory Board, Lisbon", slides: 7, people: 24, edited: "Dec 11", when: "Dec 11", owner: "Ana Souza", mine: false, status: "done" as const, cover: 4 },
    { id: "town", title: "Data & AI Town Hall", slides: 6, people: 1840, edited: "Nov 28", when: "Nov 28", owner: "Marina Duarte", mine: true, status: "done" as const, cover: 8 },
    { id: "kick", title: "Partner Kickoff 2027", slides: 3, people: null, edited: "3 h ago", when: "Never presented", owner: "Ana Souza", mine: false, status: "draft" as const, cover: 0 },
    { id: "onb", title: "Onboarding: Week One", slides: 8, people: 18, edited: "Dec 5", when: "Dec 5", owner: "Marina Duarte", mine: true, status: "done" as const, cover: 3 },
    { id: "retro", title: "Sprint 48 Retrospective", slides: 5, people: 9, edited: "Dec 2", when: "Dec 2", owner: "Kofi Mensah", mine: false, status: "done" as const, cover: 5 },
  ];
export type DeckD = (typeof DECKS)[number];

/** Inline interface copy: L("Present", "Apresentar"). */
export const L = (en: string, pt: string) => (LANG === "pt" ? pt : en);
