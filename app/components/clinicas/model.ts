import {z} from 'zod';

// Mesmas perguntas e chaves do formulário do anúncio (guarda-meta/leads.py,
// PERGUNTAS). O CMO lê as chaves; o texto é só para a tela.
export const perguntas = {
  tipo_clinica: {titulo: 'Qual é o tipo da sua clínica?', opcoes: [
    ['odonto', 'Odontológica'], ['medica', 'Médica'], ['estetica', 'Estética'], ['dermato', 'Dermatologia'], ['fisio', 'Fisioterapia'], ['outra', 'Outra'],
  ]},
  papel: {titulo: 'Você é:', opcoes: [
    ['dono', 'Dono(a) ou sócio(a)'], ['gestor', 'Gestor(a)'], ['recepcao', 'Recepção'], ['outro', 'Outro'],
  ]},
  profissionais: {titulo: 'Quantos profissionais atendem na clínica?', opcoes: [
    ['p1', '1'], ['p2_4', '2 a 4'], ['p5_10', '5 a 10'], ['p10', 'Mais de 10'],
  ]},
  // As três abaixo alimentam a leitura do lead (servidor e guarda-meta leem estas chaves e opções).
  atendimentos_mes: {titulo: 'Quantos atendimentos a clínica faz por mês?', opcoes: [
    ['a100', 'Até 100'], ['a100_300', '100 a 300'], ['a300_600', '300 a 600'], ['a600_1200', '600 a 1.200'], ['a1200', 'Mais de 1.200'],
  ]},
  buracos_semana: {titulo: 'Quantos horários marcados ficam vazios por semana (falta ou cancelamento que ninguém preencheu)?', opcoes: [
    ['b0_2', 'Até 2'], ['b3_5', '3 a 5'], ['b6_10', '6 a 10'], ['b11_20', '11 a 20'], ['b20', 'Mais de 20'],
  ]},
  ticket: {titulo: 'Qual o valor médio de uma consulta?', opcoes: [
    ['t100', 'Até R$ 100'], ['t100_200', 'R$ 100 a R$ 200'], ['t200_400', 'R$ 200 a R$ 400'], ['t400_800', 'R$ 400 a R$ 800'], ['t800', 'Mais de R$ 800'],
  ]},
  dor: {titulo: 'O que mais pesa hoje?', opcoes: [
    ['faltas', 'Faltas e agenda com buracos'], ['orcamento', 'Orçamento que não fecha'],
    ['sumido', 'Paciente que sumiu'], ['recepcao', 'Recepção sobrecarregada'], ['numeros', 'Não enxergo os números'],
  ]},
  quando: {titulo: 'Quando quer começar?', opcoes: [
    ['agora', 'Agora'], ['30d', 'Em até 30 dias'], ['pesquisando', 'Só estou pesquisando'],
  ]},
} as const;

export type Pergunta = keyof typeof perguntas;
export const ordemPerguntas = Object.keys(perguntas) as Pergunta[];

const opcao = <K extends Pergunta>(k: K) =>
  z.enum(perguntas[k].opcoes.map(o => o[0]) as unknown as [string, ...string[]]);

const telefone = z.string().trim().regex(/^\+?[0-9 ()-]{10,22}$/)
  .refine(v => {const n = v.replace(/\D/g, ''); return n.length >= 10 && n.length <= 13;}, 'WhatsApp inválido');

// O que o navegador envia. `id` vem do navegador para o reenvio não duplicar.
export const envioSchema = z.object({
  id: z.string().uuid(),
  tipo_clinica: opcao('tipo_clinica'),
  papel: opcao('papel'),
  profissionais: opcao('profissionais'),
  // O formulário sempre manda as três. Opcionais aqui só para a página em cache de antes da troca
  // não perder o lead no dia do deploy.
  atendimentos_mes: opcao('atendimentos_mes').optional(),
  buracos_semana: opcao('buracos_semana').optional(),
  ticket: opcao('ticket').optional(),
  // Perguntas removidas em dez/2026. Aceitas só de páginas antigas em cache; o formulário não pergunta mais.
  recepcao: z.enum(['r1', 'r2', 'r3']).optional(),
  consultas_dia: z.enum(['c20', 'c21_50', 'c50']).optional(),
  dor: opcao('dor'),
  quando: opcao('quando'),
  nome: z.string().trim().min(2).max(100),
  whatsapp: telefone,
  cidade: z.string().trim().min(2).max(80),
  clinica: z.string().trim().min(2).max(120),
  consentimento: z.literal(true),
  website: z.string().max(0),
  origem: z.record(z.string().max(160)).default({}),
  // Conta da calculadora de faltas, se a pessoa usou. buracos_mes = horários marcados que ficaram vazios no mês.
  // resumo é a frase pronta para a nota do lead.
  calculo_faltas: z.object({
    consultas_dia: z.number().int().min(1).max(1000),
    faltas_pct: z.number().min(0).max(100),
    ticket: z.number().min(0).max(100_000),
    dias: z.number().int().min(1).max(31),
    buracos_mes: z.number().int().min(0).max(31_000),
    perda_mes: z.number().min(0).max(1e9),
    resumo: z.string().max(300),
  }).strict().optional(),
}).strict();

export type Envio = z.infer<typeof envioSchema>;

// O que fica guardado e o que GET /api/leads devolve.
// consentimento_versao é a data da política de privacidade aceita no envio.
export const VERSAO_POLITICA = '2026-12-20';
export type Lead = Omit<Envio, 'consentimento' | 'website'> & {
  criado_em: string; consentimento_em: string; consentimento_versao: string;
};
