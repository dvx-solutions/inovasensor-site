import {useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type ReactNode} from 'react';
import {CTA} from '../cta';
import {Icon} from '../icons';
import {calcular, calculoGuardado, EVENTOS, faixa, guardarCalculo, LEITURA, medir, reais, type Calculo} from '../medir';
import {gsap, reduzido} from '../motion';
import './faltas.css';

// A calculadora começa em branco: sem conta pronta, o resultado só aparece com os números da clínica.
const CADEIRAS = 20;
type Campo = 'consultas' | 'faltas' | 'ticket' | 'dias';
const FAIXAS: Record<Campo, [number, number]> = {consultas: [1, 1000], faltas: [0, 100], ticket: [1, 100_000], dias: [1, 31]};
const MAXLEN: Record<Campo, number> = {consultas: 4, faltas: 3, ticket: 6, dias: 2};
const valido = (k: Campo, v: string) => v !== '' && Number(v) >= FAIXAS[k][0] && Number(v) <= FAIXAS[k][1];

// Na página /diagnostico (quem vem do formulário do anúncio) o botão vai direto para o WhatsApp do Gustavo,
// com a conta escrita na mensagem. No site principal ele desce para o formulário do diagnóstico.
export type DestinoWhatsApp = {rotulo: string; link: (c: Calculo | null) => string;
  kicker: string; titulo: ReactNode; lead: string};

export default function Faltas({whatsapp}: {whatsapp?: DestinoWhatsApp} = {}) {
  const [v, setV] = useState<Record<Campo, string>>({consultas: '', faltas: '', ticket: '', dias: ''});
  const numRef = useRef<HTMLSpanElement>(null);
  const mostrado = useRef(0);

  // Quem já fez a conta nesta sessão (o navegador do Instagram recarrega a página) vê os próprios números de volta.
  useEffect(() => {
    const c = calculoGuardado();
    if (c) setV({consultas: String(c.consultas_dia), faltas: String(c.faltas_pct), ticket: String(c.ticket), dias: String(c.dias)});
  }, []);

  const completo = (Object.keys(FAIXAS) as Campo[]).every(k => valido(k, v[k]));
  const conta = completo ? calcular(Number(v.consultas), Number(v.faltas), Number(v.ticket), Number(v.dias)) : null;
  const pct = valido('faltas', v.faltas) ? Number(v.faltas) : 0;
  const vazias = Math.round(CADEIRAS * pct / 100);
  const porDia = conta ? Math.round(conta.perda_mes / conta.dias) : 0;
  const perda = conta?.perda_mes ?? 0;

  // O número rola até o valor novo (sem animação com movimento reduzido).
  useEffect(() => {
    const el = numRef.current;
    if (!el || !conta) return;
    const alvo = perda;
    try {
      if (reduzido()) { el.textContent = reais(alvo); mostrado.current = alvo; return; }
      const obj = {v: mostrado.current};
      const tw = gsap.to(obj, {v: alvo, duration: .6, ease: 'power3.out',
        onUpdate: () => { el.textContent = reais(Math.round(obj.v)); }, onComplete: () => { mostrado.current = alvo; }});
      return () => { mostrado.current = Math.round(obj.v); tw.kill(); };
    } catch { el.textContent = reais(alvo); }
  }, [perda, Boolean(conta)]);

  // Só com os quatro números preenchidos: a conta vai para o formulário e o pixel registra o uso.
  useEffect(() => {
    if (!conta) return;
    guardarCalculo(conta);
    const t = setTimeout(() => medir(EVENTOS.calculadora, {value: conta.perda_mes, currency: 'BRL'}), 900);
    return () => clearTimeout(t);
  }, [conta?.resumo]);

  const campo = (k: Campo) => ({
    type: 'text', inputMode: 'numeric' as const, maxLength: MAXLEN[k], value: v[k],
    'aria-invalid': (v[k] !== '' && !valido(k, v[k])) || undefined,
    onChange: (e: ChangeEvent<HTMLInputElement>) => { const n = e.target.value.replace(/\D/g, ''); setV(a => ({...a, [k]: n})); },
  });

  return <section id="faltas" className="s-faltas" data-tema="escuro" aria-labelledby="faltas-titulo">
    <div className="cl-wrap s-faltas__grade">
      <header className="s-faltas__cab">
        {whatsapp ? <>
          <p className="cl-kicker">{whatsapp.kicker}</p>
          <h1 id="faltas-titulo" className="cl-h2">{whatsapp.titulo}</h1>
          <p className="cl-lead">{whatsapp.lead}</p>
        </> : <>
          <p className="cl-kicker">Calculadora de faltas</p>
          <h2 id="faltas-titulo" className="cl-h2">Quanto a cadeira vazia <em>custa por mês?</em></h2>
          <p className="cl-lead">Coloque os números da sua clínica. A conta é simples: consultas marcadas por dia × horários que ficam vazios × dias de atendimento × valor médio da consulta.</p>
        </>}
      </header>

      <div className="s-faltas__painel">
        <div className="s-faltas__campos">
          <label className="s-faltas__campo">
            <span className="s-faltas__rot">Consultas marcadas por dia</span>
            <span className="s-faltas__num"><input {...campo('consultas')} /><i>por dia</i></span>
          </label>
          <label className="s-faltas__campo">
            <span className="s-faltas__rot">Horários marcados que ficam vazios: falta ou cancelamento que ninguém preencheu</span>
            <span className="s-faltas__num"><input {...campo('faltas')} /><i>%</i></span>
          </label>
          <div className="s-faltas__dupla">
            <label className="s-faltas__campo">
              <span className="s-faltas__rot">Valor médio da consulta</span>
              <span className="s-faltas__num"><i>R$</i><input {...campo('ticket')} /></span>
            </label>
            <label className="s-faltas__campo">
              <span className="s-faltas__rot">Dias de atendimento no mês</span>
              <span className="s-faltas__num"><input {...campo('dias')} /><i>dias</i></span>
            </label>
          </div>
          <p className="s-faltas__aviso">Horário que nunca foi marcado não entra na conta.</p>
        </div>

        <div className="s-faltas__resultado">
          <div className="s-faltas__cadeiras" aria-hidden="true">
            {Array.from({length: CADEIRAS}, (_, i) => <span key={i} className={`s-faltas__cadeira${i < vazias ? ' is-vazia' : ''}`} style={{'--i': i} as CSSProperties} />)}
          </div>
          {valido('faltas', v.faltas) && <p className="s-faltas__legenda" aria-hidden="true">A cada 20 horários, {vazias} {vazias === 1 ? 'fica vazio' : 'ficam vazios'}</p>}
          {conta ? <>
            <p className="s-faltas__buracos"><b>{conta.buracos_mes}</b> {conta.buracos_mes === 1 ? 'horário vazio' : 'horários vazios'} por mês</p>
            <p className="s-faltas__rotulo">Deixa de entrar por mês</p>
            <p className="s-faltas__valor"><span className="cl-sr" aria-live="polite">{conta.buracos_mes} horários vazios por mês, {reais(conta.perda_mes)} por mês</span><span ref={numRef} aria-hidden="true">{reais(conta.perda_mes)}</span></p>
            <p className="s-faltas__dia">{reais(porDia)} por dia de atendimento</p>
            <p className="s-faltas__leitura" data-faixa={faixa(conta.perda_mes)}>{LEITURA[faixa(conta.perda_mes)]}</p>
          </> : <p className="s-faltas__vazio">Preencha os quatro números da sua clínica para ver a conta.</p>}
          {conta && faixa(conta.perda_mes) === 'abaixo' ? <p className="s-faltas__nota">Se os seus números mudarem, é só refazer a conta.</p> : whatsapp ? <>
            <a className="cl-btn s-faltas__cta" href={whatsapp.link(conta)} target="_blank" rel="noopener" data-cta="whatsapp" data-cta-pos="calculadora"
              onClick={() => medir(EVENTOS.whatsapp, conta ? {value: conta.perda_mes, currency: 'BRL'} : {})}>
              {whatsapp.rotulo}<Icon name="seta" size={18} />
            </a>
            <p className="s-faltas__nota"><Icon name="check" size={14} />{conta ? 'Essa conta vai escrita na mensagem para o Gustavo.' : 'Preencha os números: a sua conta vai escrita na mensagem para o Gustavo.'}</p>
          </> : <>
            <a className="cl-btn s-faltas__cta" href="#avaliacao" data-cta="avaliacao" data-cta-pos="calculadora">
              {CTA}<Icon name="seta" size={18} />
            </a>
            <p className="s-faltas__nota"><Icon name="check" size={14} />{conta ? 'Essa conta vai junto no pedido do diagnóstico.' : 'Preencha os números: a sua conta vai junto no pedido do diagnóstico.'}</p>
          </>}
        </div>
      </div>
    </div>
  </section>;
}
