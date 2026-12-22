// Pixel da Meta e a conta da calculadora de faltas, compartilhados entre as seções.
import {useSyncExternalStore} from 'react';

type Fbq = (...a: unknown[]) => void;
const fbq = (...a: unknown[]) => { try { (window as Window & {fbq?: Fbq}).fbq?.(...a); } catch { /* sem pixel */ } };

// Nomes exatos que o CMO lê no Gerenciador de Eventos.
export const EVENTOS = {
  formulario: 'ViewContent',
  passo2: 'AvaliacaoPasso2',
  passo3: 'AvaliacaoPasso3',
  calculadora: 'CalculadoraUsada',
  lead: 'Lead',
  whatsapp: 'WhatsAppAberto',
} as const;

const jaFoi = new Set<string>();
// Cada evento conta uma vez por carregamento da página.
export function medir(evento: (typeof EVENTOS)[keyof typeof EVENTOS], dados: Record<string, unknown> = {}, opcoes?: {eventID: string}) {
  if (evento !== EVENTOS.lead && jaFoi.has(evento)) return;
  jaFoi.add(evento);
  const padrao = evento === 'ViewContent' || evento === 'Lead';
  fbq(padrao ? 'track' : 'trackCustom', evento, dados, ...(opcoes ? [opcoes] : []));
}

export type Calculo = {consultas_dia: number; faltas_pct: number; ticket: number; dias: number; buracos_mes: number; perda_mes: number; resumo: string};

export const reais = (v: number) => v.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL', maximumFractionDigits: 0});

// Buraco = horário que estava marcado e ficou vazio (falta ou cancelamento que ninguém preencheu).
// Horário que nunca foi marcado não conta. Agenda vazia do mês = buracos/mês × valor médio da consulta.
export function calcular(consultas_dia: number, faltas_pct: number, ticket: number, dias: number): Calculo {
  const buracos = consultas_dia * (faltas_pct / 100) * dias;
  const buracos_mes = Math.round(buracos);
  const perda_mes = Math.round(buracos * ticket);
  const resumo = `Calculadora do site: ${consultas_dia} consultas marcadas/dia × ${faltas_pct}% de horários vazios × ${dias} dias = ${buracos_mes} horários vazios/mês × ${reais(ticket)} = ${reais(perda_mes)} por mês`;
  return {consultas_dia, faltas_pct, ticket, dias, buracos_mes, perda_mes, resumo};
}

// Leitura da conta, sem preço e sem limiar na tela. A régua é interna: os números nunca aparecem na página.
export type Faixa = 'acima' | 'limite' | 'abaixo';
export function faixa(perda_mes: number): Faixa {
  if (perda_mes >= 12_300) return 'acima';
  if (perda_mes >= 5_550) return 'limite';
  return 'abaixo';
}
export const LEITURA: Record<Faixa, string> = {
  acima: 'A conta fecha. Vale abrir a sua agenda no Diagnóstico de 1 hora.',
  limite: 'A conta pode fechar. O Gustavo olha os seus números e te responde.',
  abaixo: 'Com esses números, a conta não fecha. Hoje não faz sentido contratar a operação, e a gente prefere te dizer isso agora.',
};

// A calculadora grava aqui e o formulário lê. Fica na sessão porque o navegador do Instagram recarrega a página.
const CHAVE = 'cl-calculo';
let atual: Calculo | null = null;
let lido = false;
const ouvintes = new Set<() => void>();

function ler() {
  if (!lido && typeof window !== 'undefined') {
    lido = true;
    try {
      const c = JSON.parse(sessionStorage.getItem(CHAVE) || 'null');
      // Conta guardada antes de buracos_mes existir: refaz com os mesmos números.
      atual = c && typeof c.consultas_dia === 'number' ? calcular(c.consultas_dia, c.faltas_pct, c.ticket, c.dias) : null;
    } catch { atual = null; }
  }
  return atual;
}

export const calculoGuardado = () => ler();

export function guardarCalculo(c: Calculo) {
  atual = c;
  lido = true;
  try { sessionStorage.setItem(CHAVE, JSON.stringify(c)); } catch { /* armazenamento bloqueado */ }
  ouvintes.forEach(f => f());
}

export function useCalculo() {
  return useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f); }, ler, () => null);
}
