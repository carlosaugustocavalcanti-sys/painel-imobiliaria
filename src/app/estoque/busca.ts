import { Categoria, Dorm, Fase, Mercado, Origem, Predio, RegistroUnidade, Unidade } from './modelo';

/* ---------- lugares: a orla de Praia Grande em ordem geográfica ---------- */

/** Bairros de praia de Praia Grande, do Canto do Forte (divisa com São Vicente) a Solemar (divisa com Mongaguá). */
export const ORLA = [
  'Canto do Forte',
  'Boqueirão',
  'Guilhermina',
  'Aviação',
  'Tupi',
  'Ocian',
  'Mirim',
  'Maracanã',
  'Caiçara',
  'Imperador',
  'Real',
  'Flórida',
  'Solemar',
] as const;
export const MONGAGUA = 'Mongaguá';

/** Onde o prédio fica na faixa da orla (bairro de praia, Mongaguá) ou fora dela. */
export function lugarDe(p: Pick<Predio, 'cidade' | 'bairro'>): string {
  if (p.cidade === MONGAGUA) return MONGAGUA;
  if (p.cidade === 'Praia Grande' && (ORLA as readonly string[]).includes(p.bairro)) return p.bairro;
  if (p.bairro === 'A confirmar') return `${p.cidade} · bairro a confirmar`;
  return p.bairro;
}
export const naOrla = (lugar: string) => lugar === MONGAGUA || (ORLA as readonly string[]).includes(lugar);

/* ---------- texto ---------- */

export const normalizar = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/* ---------- entrega ---------- */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Ano/mês previsto de entrega, ou null quando já entregue / pronto. */
export function entregaPrevista(texto: string | undefined, fase: Fase): { ano: number; mes: number } | null {
  const t = String(texto || '');
  if (/^entregue|pronto/i.test(t) || (!t && fase === 'pronto')) return null;
  const m = t.match(/([a-zç]{3})[a-zç]*\.?\/(20\d\d)/i);
  if (m) {
    const i = MESES.indexOf(normalizar(m[1]));
    if (i >= 0) return { ano: +m[2], mes: i };
  }
  const n = t.match(/\b(\d{1,2})\/(20\d\d)/);
  if (n && +n[1] >= 1 && +n[1] <= 12) return { ano: +n[2], mes: +n[1] - 1 };
  const y = t.match(/(20\d\d)/);
  return y ? { ano: +y[1], mes: -1 } : { ano: 0, mes: -1 };
}
/** Rótulo do filtro de entrega: "Entregue", "2027" ou "A confirmar". */
export function anoEntrega(texto: string | undefined, fase: Fase): string {
  const e = entregaPrevista(texto, fase);
  if (!e) return 'Entregue';
  return e.ano ? String(e.ano) : 'A confirmar';
}

/* ---------- linhas de busca ---------- */

/** Uma unidade pronta para filtrar: o registro principal com o prédio e campos derivados. */
export interface Linha {
  u: Unidade;
  p: Predio;
  lugar: string;
  mercados: Mercado[];
  entrega: string;
  texto: string;
  /** Formas de pagamento aceitas: lançamentos pela modalidade do prédio, usados pelo texto da tabela. */
  pagamentos: Pagto[];
  /** A tabela diz "frente mar" (ou frente ao mar / frente praia), ou o prédio fica na Av. Castelo Branco. */
  frenteMar: boolean;
  /** Vista para o mar: a tabela diz, ou a posição na planta da construtora (frente mar ou lateral). */
  vistaMar: boolean;
  /** Apartamento de cobertura, como a tabela descreve. */
  cobertura: boolean;
  /** Comissão que a tabela informa: 5% sobre o valor da tabela, ou fifty (metade com o parceiro). Vazio = a tabela não diz. */
  comissoes: Comissao[];
  /** Vagas de garagem lidas do texto da tabela ("2 privativas" = 2, "coletiva" = 1, "sem vaga" = 0). null = a tabela não diz. */
  vagas: number | null;
  /** Itens de lazer do condomínio que as tabelas, a lista de lazer ou o book citam. */
  lazer: Lazer[];
  /** O prédio tem algum lazer citado (inclui "área de lazer" sem a lista de itens). */
  temLazer: boolean;
  /** Mobília que a tabela da unidade cita. Vazio = a tabela não diz. */
  mobilia: Mobilia;
  /** Entrada que a tabela informa (sozinha ou no fluxo de pagamento direto). 0 = a tabela não diz. */
  entrada: number;
}

/** Entrada da unidade: o campo da tabela ou a entrada do fluxo direto, na primeira tabela que informar. */
export function entradaDe(regs: RegistroUnidade[]): number {
  for (const r of regs) {
    const e = r.entrada || r.fluxo?.entrada;
    if (e && e > 0) return e;
  }
  return 0;
}

export type Mobilia = '' | 'mobiliado' | 'semi';
/** Opções do filtro de mobília, na ordem da tela. */
export const MOBILIA_OPCOES: [Mobilia, string][] = [
  ['', 'Qualquer'],
  ['mobiliado', 'Mobiliado'],
  ['semi', 'Semimobiliado'],
];
/** O que fala de mobília sem dizer que a unidade é mobiliada: negações e o mobiliário das áreas comuns. */
const SEM_MOBILIA = /sem mobili\w*|nao (e |vem |esta |sera )?mobiliad\w*|mobiliario|mobilia (das|da area)/g;
const SEMIMOBILIADO = /semi[\s-]?mobiliad/;
/** "Porteira fechada" é vendido com tudo dentro: conta como mobiliado. */
const MOBILIADO = /mobiliad[oa]s?\b|porteira fechada|\bmobilia\b/;

/** Mobília citada no texto da tabela da unidade. Semimobiliado vence quando as duas palavras aparecem. */
export function mobiliaDeTexto(texto: string): Mobilia {
  const t = normalizar(texto).replace(SEM_MOBILIA, ' ');
  if (SEMIMOBILIADO.test(t)) return 'semi';
  return MOBILIADO.test(t) ? 'mobiliado' : '';
}

/** Número de vagas num texto livre de tabela, ou null quando não dá para saber. "2 ou 3" conta 2. */
export function vagasDeTexto(texto: string | undefined): number | null {
  const t = normalizar(texto).trim();
  if (!t || t === '—' || t === '-') return null;
  if (/sem vaga|nao (tem|possui) vaga/.test(t)) return 0;
  const n = t.match(/^(\d+)/);
  if (n) return +n[1];
  return /vaga|coletiva|privativa|rotativa|livre|demarcada|determinada|coberta/.test(t) ? 1 : null;
}

/** Vagas de uma unidade: a primeira tabela que informa. */
export function vagasDe(u: Unidade): number | null {
  for (const r of [u, ...(u.outras ?? [])]) {
    const v = vagasDeTexto(r.vagas);
    if (v != null) return v;
  }
  return null;
}

const PREFIXO_PREDIO = /^(residencial|res\.?|edificio|ed\.?|condominio|cond\.?)$/;
const FRENTE_MAR = /frente\s*(ao\s+|para\s+o\s+|p\/\s*o\s+)?(mar|praia)/;
const CASTELO_BRANCO = /castelo\s+branco/;

/** Frente mar: a posição na planta da construtora diz (e só ela, quando existe), o texto da unidade ou o nome do prédio
 *  diz frente mar, o endereço é a Av. Castelo Branco, ou veio da pasta Frente Mar. */
export function ehFrenteMar(u: Unidade, p: Predio): boolean {
  if (u.posicao) return /^frente mar/i.test(u.posicao);
  if (u.origens.includes('frente-mar') || CASTELO_BRANCO.test(normalizar(p.endereco))) return true;
  const regs = [u, ...(u.outras ?? [])];
  return FRENTE_MAR.test(normalizar([p.nome, ...regs.flatMap((r) => [r.vista, r.obs, r.det, r.tipologia, r.promo])].join(' ')));
}

/** Vista mar: com posição na planta da construtora, só frente mar e lateral (fundos e o lado de outra torre, não),
 *  mesmo que a tabela diga outra coisa. Sem posição, vale a tabela. */
export function ehVistaMar(u: Unidade): boolean {
  if (u.posicao) return /^(frente mar|lateral)/i.test(u.posicao);
  return !!u.vistaMar;
}

/** Etiqueta de mar da unidade: "Frente mar" (com o detalhe da tabela, se houver), a vista da tabela, ou vazio.
 *  Prédio na Av. Castelo Branco sem "frente" no texto vira "Frente mar"; "Sacada vista mar" vira "Frente mar · Sacada vista mar". */
export function rotuloMar(u: Unidade, p: Predio): string {
  const vista = u.vistaMar ? u.vista?.trim() || '' : '';
  if (u.posicao) return [!ehFrenteMar(u, p) && ehVistaMar(u) ? 'Vista mar' : '', u.posicao].filter(Boolean).join(' · ');
  if (!ehFrenteMar(u, p)) return u.vistaMar ? vista || 'Vista mar' : '';
  const t = normalizar(vista);
  if (FRENTE_MAR.test(t)) return vista;
  if (!t || CASTELO_BRANCO.test(t) || /^vista (para o )?mar$/.test(t)) return 'Frente mar';
  return `Frente mar · ${vista}`;
}

/** Na observação só conta quando a frase começa em "Cobertura" ("Cobertura duplex com piscina privativa") ou a tabela diz
 *  "toda a cobertura"; "lazer na cobertura" fala do prédio. */
const COBERTURA_OBS = /(^|[.·|;]\s*)cobertura\b(?! com (lazer|area de lazer))|toda a cobertura/;

/** Cobertura: o nome da unidade ou a tipologia diz, ou a observação a descreve assim. Duplex em andar comum não conta. */
export function ehCobertura(u: Unidade): boolean {
  if (u.categoria && u.categoria !== 'apartamento') return false;
  return [u, ...(u.outras ?? [])].some(
    (r) =>
      /\bcob(ertura)?\b/.test(normalizar([r.unidade, r.tipologia].join(' '))) ||
      [r.obs, r.det, r.vista, r.promo].some((t) => COBERTURA_OBS.test(normalizar(t).trim())),
  );
}

export type Comissao = 'cinco' | 'fifty';

const COMISSAO_5 = /comiss[a-z]*[^|;]{0,40}?(?<![\d,.])5\s*%|(?<![\d,.])5\s*%\s*(de\s+)?comiss/;
const COMISSAO_FIFTY = /fif(t|i)y|fyfty/;

/** Lê a comissão no texto livre de uma tabela. "5% (abaixo do valor: fifty)" é 5%: o fifty só vale para proposta abaixo da tabela. */
export function comissoesDeTexto(texto: string | undefined): Comissao[] {
  const t = normalizar(texto).replace(/abaixo[^|;.]{0,60}fif(t|i)y/g, '');
  const r: Comissao[] = [];
  if (COMISSAO_5.test(t)) r.push('cinco');
  if (COMISSAO_FIFTY.test(t)) r.push('fifty');
  return r;
}

/** Comissão de uma unidade: o que as tabelas dela dizem; sem isso, o que a tabela do prédio diz.
 *  A Lesan não trabalha com fifty: unidade anunciada por ela é comissão normal, mesmo que outra imobiliária ofereça fifty. */
export function comissoesDe(u: Unidade, p: Predio): Comissao[] {
  const regs = [u, ...(u.outras ?? [])];
  const daUnidade = new Set(regs.flatMap((r) => comissoesDeTexto([r.obs, r.det, r.promo].join(' | '))));
  const r = daUnidade.size ? [...daUnidade] : comissoesDeTexto([...(p.notas ?? []), ...(p.diferenciais ?? [])].join(' | '));
  return regs.some((x) => x.origem === 'lesan' || x.origem === 'site-lesan') ? r.filter((c) => c !== 'fifty') : r;
}

export type Pagto = 'bancario' | 'direto';

/** Lê o texto livre de um usado e diz se aceita banco, parcelamento direto com o vendedor, ou os dois. */
export function pagamentosDeTexto(obs: string | undefined): Pagto[] {
  const t = normalizar(obs);
  // frases separadas por . ; | para que "NÃO aceita parcelamento direto" não contamine a frase vizinha
  const frases = t.split(/[.;|]/);
  const r = new Set<Pagto>();
  for (const f of frases) {
    const negada = (re: RegExp) => new RegExp('(nao aceita|\\bsem\\b|nao permite|nao tem)[^,]*(?:' + re.source + ')').test(f);
    const direto = /parcelamento direto|financiamento direto|parcelas? (corrigidas?|a prazo)|parcelad|estuda parcelamento|e direto\b|entrada \+|entrada r\$[^+]*\+/;
    const banco = /financ(ia|iamento|iar)?\b|\bbancos?\b|bancari/;
    if (direto.test(f) && !negada(direto)) r.add('direto');
    const semDireto = f.replace(/financiamento direto/g, '');
    if (banco.test(semDireto) && !negada(banco) && !/financia:\s*(somente )?(a vista|valor a vista|troca|estuda veiculo|aceita permuta)\s*$/.test(f)) r.add('bancario');
  }
  return [...r];
}

/** Formas de pagamento de uma unidade (juntando as tabelas em que ela aparece). */
export function pagamentosDe(u: Unidade, p: Predio): Pagto[] {
  const r = new Set<Pagto>();
  for (const reg of [u, ...(u.outras ?? [])]) {
    if (reg.mercado === 'construtora') {
      const mod = p.lanc?.modalidade ?? 'bancario';
      if (mod !== 'direto') r.add('bancario');
      if (mod !== 'bancario') r.add('direto');
    } else for (const x of pagamentosDeTexto(reg.obs)) r.add(x);
  }
  return [...r];
}

export type Lazer = 'piscina' | 'festas' | 'jogos' | 'academia' | 'gourmet' | 'brinquedoteca' | 'playground' | 'sauna' | 'quadra' | 'cinema' | 'pet';
/** Itens do filtro de lazer, na ordem da tela. */
export const LAZER_ROTULO: Record<Lazer, string> = {
  piscina: 'Piscina',
  festas: 'Salão de festas',
  jogos: 'Salão de jogos',
  academia: 'Academia',
  gourmet: 'Churrasqueira / gourmet',
  brinquedoteca: 'Brinquedoteca',
  playground: 'Playground',
  sauna: 'Sauna / spa',
  quadra: 'Quadra',
  cinema: 'Cinema',
  pet: 'Espaço pet',
};
const LAZER_RE: Record<Lazer, RegExp> = {
  piscina: /piscina/,
  festas: /(salao|saloes|sala|espaco)\b[^,.;|]{0,22}\bfestas?\b/,
  jogos: /\bjogos\b|games? ?(room|station)|espaco (gamer|teen)|lan house/,
  academia: /academia|fitness|ginastica|crossfit/,
  gourmet: /churrasq|grill|barbecue|(espaco|salao|area|deck|terraco) gourmet/,
  brinquedoteca: /brinquedoteca/,
  playground: /playground|parquinho|recreacao infantil|espaco kids/,
  sauna: /sauna|\bspa\b/,
  quadra: /quadra/,
  cinema: /cinema|espaco movie|home theater/,
  pet: /pet (place|care|center|space|play)|(espaco|area) (de convivio )?pet/,
};
/** Lazer sem dizer quais itens ("área de lazer", "lazer completo"). */
const LAZER_GERAL = /area de lazer|lazer completo|lazer na cobertura|\blazer:/;
/** O que parece lazer mas não é do condomínio: a churrasqueira e o terraço gourmet do apartamento, a quadra da praia, e o que vem negado. */
const NAO_LAZER = [
  /\b(sem|nao tem|nao possui|nao ha)\b[^,.;|]*/g,
  /churrasqueira[^,.;|]{0,25}\b(sacada|varanda|terraco|privativa|eletrica)|\b(sacada|varanda|terraco)\b[^,.;|]{0,25}churrasqueira|\b(varanda|sacada) gourmet/g,
  /(sala|cozinha|lavabo|banheiro|servico)[^.;|]{0,40}terraco gourmet|terraco gourmet integrado/g,
  /quadras? (da|do|ao) (praia|mar)/g,
];

/** Itens de lazer citados num texto de tabela, lista de lazer ou book. */
export function lazerDeTexto(texto: string): { itens: Lazer[]; algum: boolean } {
  let t = normalizar(texto);
  for (const re of NAO_LAZER) t = t.replace(re, ' ');
  const itens = (Object.keys(LAZER_RE) as Lazer[]).filter((k) => LAZER_RE[k].test(t));
  return { itens, algum: itens.length > 0 || LAZER_GERAL.test(t) };
}

/** Lazer do condomínio: a lista de lazer e o book do prédio, os diferenciais, as notas e o que as tabelas das unidades dizem. */
export function lazerDoPredio(p: Predio): { itens: Lazer[]; algum: boolean } {
  const textos = [
    ...(p.lazer ?? []),
    ...(p.lanc?.book?.lazer ?? []),
    ...(p.lanc?.diferenciais ?? []),
    ...(p.diferenciais ?? []),
    ...(p.notas ?? []),
    ...(p.unidades ?? []).flatMap((u) => [u, ...(u.outras ?? [])].flatMap((r) => [r.obs, r.det])),
  ];
  return lazerDeTexto(textos.filter(Boolean).join(' | '));
}

export function montarLinhas(predios: Predio[]): Linha[] {
  const linhas: Linha[] = [];
  for (const p of predios) {
    // Sem as fontes do prédio: buscar "lesan" traz só as unidades que a Lesan anuncia, não o prédio inteiro.
    const textoPredio = normalizar([p.nome, p.construtora, p.bairro, ...(p.bairroTextos ?? []), p.cidade, p.endereco].join(' '));
    const lazer = lazerDoPredio(p);
    for (const u of p.unidades ?? []) {
      const regs = [u, ...(u.outras ?? [])];
      linhas.push({
        u,
        p,
        lugar: lugarDe(p),
        mercados: [...new Set(regs.map((r) => r.mercado))],
        entrega: anoEntrega(u.entregaUnidade || p.entrega, u.fase),
        pagamentos: pagamentosDe(u, p),
        frenteMar: ehFrenteMar(u, p),
        vistaMar: ehVistaMar(u),
        cobertura: ehCobertura(u),
        comissoes: comissoesDe(u, p),
        vagas: vagasDe(u),
        lazer: lazer.itens,
        temLazer: lazer.algum,
        mobilia: mobiliaDeTexto(regs.map((r) => [r.tipologia, r.det, r.obs, r.vista, r.promo].join(' ')).join(' | ')),
        entrada: entradaDe(regs),
        texto:
          textoPredio +
          ' ' +
          normalizar(regs.map((r) => [r.unidade, r.tipologia, r.det, r.vista, r.obs, r.fonte, r.promo].join(' ')).join(' ')),
      });
    }
  }
  return linhas;
}

/* ---------- filtros ---------- */

export type Tipo = '' | 'usados' | 'lancamentos';
export type Acesso = '' | 'elevador' | 'escada' | 'nd';
/** Cobertura é um recorte dos apartamentos: continua contando em "Apartamentos". */
export type FiltroCategoria = '' | Categoria | 'cobertura';
export const CATEGORIA_ROTULO: Record<Exclude<FiltroCategoria, ''>, string> = { apartamento: 'Apartamentos', cobertura: 'Coberturas', casa: 'Casas e sobrados', comercial: 'Comerciais' };

export interface Filtros {
  q: string;
  /** Usados (revenda das imobiliárias) ou Lançamentos (tabela da construtora). */
  tipo: Tipo;
  /** Apartamentos, coberturas, casas/sobrados ou comerciais (vazio = todos). */
  categoria: FiltroCategoria;
  vista: boolean;
  /** Só frente mar (texto da tabela ou Av. Castelo Branco). */
  frente: boolean;
  /** Só unidades cuja tabela informa essa comissão (vazio = todas). */
  comissao: '' | Comissao;
  dm: '' | Dorm;
  /** Pelo menos esse número de vagas de garagem (0 = qualquer). */
  vagas: number;
  /** Área útil/privativa em m², De/Até (0 = sem limite). */
  amin: number;
  amax: number;
  vmin: number;
  vmax: number;
  /** Entrada informada na tabela, De/Até (0 = sem limite). Unidades sem entrada saem quando o filtro está ligado. */
  emin: number;
  emax: number;
  lugares: string[];
  fase: '' | Fase;
  acesso: Acesso;
  fonte: string;
  /** Nome curto da construtora do prédio (vazio = todas). */
  construtora: string;
  /** Itens de lazer que o condomínio precisa ter, todos ao mesmo tempo; "algum" = qualquer lazer. */
  lazer: ('algum' | Lazer)[];
  /** Só unidades cuja tabela diz mobiliado (ou porteira fechada) ou semimobiliado (vazio = todas). */
  mobilia: Mobilia;
  pagamento: '' | 'bancario' | 'direto';
  entrega: string;
  gravacao: '' | 'pend' | 'grav';
  todas: boolean;
  origem: '' | Origem;
}

export const FILTROS_VAZIOS: Filtros = {
  q: '',
  tipo: '',
  categoria: '',
  vista: false,
  frente: false,
  comissao: '',
  dm: '',
  vagas: 0,
  amin: 0,
  amax: 0,
  vmin: 0,
  vmax: 0,
  emin: 0,
  emax: 0,
  lugares: [],
  fase: '',
  acesso: '',
  fonte: '',
  construtora: '',
  lazer: [],
  mobilia: '',
  pagamento: '',
  entrega: '',
  gravacao: '',
  todas: false,
  origem: '',
};

/** Faixas De/Até de valor (as mesmas dos painéis antigos). */
export const VAL_STEPS = [150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 700, 800, 900, 1000, 1200, 1500, 2000, 3000, 5000, 10000].map(
  (k) => k * 1e3,
);

/** Faixas De/Até de entrada. */
export const ENT_STEPS = [20, 30, 40, 50, 60, 70, 80, 100, 120, 150, 200, 250, 300, 400, 500, 700, 1000].map((k) => k * 1e3);

/** Faixas De/Até de área útil ou privativa, em m². */
export const AREA_STEPS = [30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 200, 300];
/** Opções do filtro de vagas: "pelo menos N". */
export const VAGAS_OPCOES: [number, string][] = [
  [0, 'Qualquer'],
  [1, '1 ou mais'],
  [2, '2 ou mais'],
  [3, '3 ou mais'],
];

export type ChaveFiltro = keyof Filtros;

/** A linha passa nos filtros? `ignorar` deixa um filtro de fora (para contar as opções dele). */
export function passa(l: Linha, f: Filtros, ignorar?: ChaveFiltro): boolean {
  const { u, p } = l;
  const usa = (k: ChaveFiltro) => k !== ignorar;
  if (usa('todas') && !f.todas && u.status !== 'disponivel') return false;
  if (usa('tipo') && f.tipo && !l.mercados.includes(f.tipo === 'usados' ? 'revenda' : 'construtora')) return false;
  if (usa('categoria') && f.categoria && !(f.categoria === 'cobertura' ? l.cobertura : (u.categoria ?? 'apartamento') === f.categoria)) return false;
  if (usa('vista') && f.vista && !l.vistaMar) return false;
  if (usa('frente') && f.frente && !l.frenteMar) return false;
  if (usa('comissao') && f.comissao && !l.comissoes.includes(f.comissao)) return false;
  if (usa('dm') && f.dm && u.dm !== f.dm) return false;
  if (usa('vagas') && f.vagas && !((l.vagas ?? 0) >= f.vagas)) return false;
  if (usa('amin') && usa('amax') && (f.amin || f.amax)) {
    const a = u.area ?? 0;
    if (!(a > 0) || (f.amin && a < f.amin) || (f.amax && a > f.amax)) return false;
  }
  if (usa('vmin') && usa('vmax') && (f.vmin || f.vmax)) {
    const v = u.valor ?? 0;
    if (!(v > 0) || (f.vmin && v < f.vmin) || (f.vmax && v > f.vmax)) return false;
  }
  if (usa('emin') && usa('emax') && (f.emin || f.emax)) {
    const e = l.entrada;
    if (!(e > 0) || (f.emin && e < f.emin) || (f.emax && e > f.emax)) return false;
  }
  if (usa('lugares') && f.lugares.length && !f.lugares.includes(l.lugar)) return false;
  if (usa('fase') && f.fase && u.fase !== f.fase) return false;
  if (usa('acesso') && f.acesso && (f.acesso === 'nd' ? !!u.acesso : u.acesso !== f.acesso)) return false;
  if (usa('fonte') && f.fonte && ![u, ...(u.outras ?? [])].some((r) => r.fonte === f.fonte)) return false;
  if (usa('construtora') && f.construtora && p.construtora !== f.construtora) return false;
  if (usa('mobilia') && f.mobilia && l.mobilia !== f.mobilia) return false;
  if (usa('lazer') && f.lazer.length && !f.lazer.every((x) => (x === 'algum' ? l.temLazer : l.lazer.includes(x)))) return false;
  if (usa('pagamento') && f.pagamento) {
    if (!l.pagamentos.includes(f.pagamento)) return false;
  }
  if (usa('entrega') && f.entrega && l.entrega !== f.entrega) return false;
  if (usa('gravacao') && f.gravacao) {
    if (!p.lanc || p.fase !== 'lancamento') return false;
    if ((p.lanc.gravacao === 'a_gravar') !== (f.gravacao === 'pend')) return false;
  }
  if (usa('origem') && f.origem && !u.origens.includes(f.origem)) return false;
  if (usa('q') && f.q.trim()) {
    const termos = normalizar(f.q).split(/\s+/).filter(Boolean);
    // "Residencial Torres" acha o prédio cadastrado como "Torres" ou "Ed. Torres": o tipo do prédio não precisa bater
    const nomes = termos.filter((t) => !PREFIXO_PREDIO.test(t));
    for (const termo of nomes.length ? nomes : termos) if (!l.texto.includes(termo)) return false;
  }
  return true;
}

/** Algum filtro que olha para a unidade (e não só para o prédio) está ligado? */
export const filtroDeUnidade = (f: Filtros) =>
  !!(f.categoria || f.vista || f.frente || f.comissao || f.dm || f.vagas || f.amin || f.amax || f.vmin || f.vmax || f.emin || f.emax || f.acesso || f.fonte || f.mobilia || f.tipo === 'usados');

/* ---------- ordenação ---------- */

export type Ordem = 'valor' | '-valor' | 'm2' | 'area' | 'predio';
export const ORDENS: [Ordem, string][] = [
  ['valor', 'Menor valor'],
  ['-valor', 'Maior valor'],
  ['m2', 'Menor R$/m²'],
  ['area', 'Maior área'],
  ['predio', 'Nome do prédio'],
];

const semValorPorUltimo = (a?: number, b?: number) => (!a ? 1 : 0) - (!b ? 1 : 0);
export function ordenar(linhas: Linha[], ordem: Ordem): Linha[] {
  const r = linhas.slice();
  const nome = (a: Linha, b: Linha) => a.p.nome.localeCompare(b.p.nome, 'pt-BR') || String(a.u.unidade).localeCompare(String(b.u.unidade), 'pt-BR', { numeric: true });
  const m2 = (l: Linha) => (l.u.valor && l.u.area ? l.u.valor / l.u.area : 0);
  switch (ordem) {
    case 'valor':
      return r.sort((a, b) => semValorPorUltimo(a.u.valor, b.u.valor) || (a.u.valor ?? 0) - (b.u.valor ?? 0) || nome(a, b));
    case '-valor':
      return r.sort((a, b) => semValorPorUltimo(a.u.valor, b.u.valor) || (b.u.valor ?? 0) - (a.u.valor ?? 0) || nome(a, b));
    case 'm2':
      return r.sort((a, b) => semValorPorUltimo(m2(a), m2(b)) || m2(a) - m2(b) || nome(a, b));
    case 'area':
      return r.sort((a, b) => semValorPorUltimo(a.u.area, b.u.area) || (b.u.area ?? 0) - (a.u.area ?? 0) || nome(a, b));
    default:
      return r.sort(nome);
  }
}

/* ---------- rótulos ---------- */

export const FASE_ROTULO: Record<Fase, string> = { pronto: 'Pronto', obra: 'Em obra', lancamento: 'Na planta' };
export const DORM_ROTULO: Record<Dorm, string> = { k: 'Kitnet', '1': '1 dorm', '2': '2 dorms', '3': '3 dorms', '4': '4+ dorms' };
export const STATUS_ROTULO = { disponivel: 'Disponível', reservado: 'Reservado', vendido: 'Vendido', suspenso: 'Suspenso' } as const;
export const ORIGEM_ROTULO: Record<Origem, string> = {
  usados: 'Painel de usados',
  lancamentos: 'Painel de lançamentos',
  'vista-mar': 'Painel vista mar',
  lesan: 'Pasta Lançamentos (OneDrive)',
  isildo: 'Tabela do Isildo',
  'frente-mar': 'Pasta Frente Mar (Drive)',
  'lanc-drive': 'Pasta Lançamentos (Drive)',
  'drive-mes': 'Tabelas do Drive (mês)',
  'site-lesan': 'Site da Lesan Imóveis',
};
export const valLabel = (v: number) =>
  v >= 1e6 ? 'R$ ' + (v / 1e6).toLocaleString('pt-BR') + ' mi' : 'R$ ' + v / 1e3 + ' mil';
