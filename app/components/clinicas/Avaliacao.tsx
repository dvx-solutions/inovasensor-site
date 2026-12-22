import {useEffect, useRef, useState, type CSSProperties, type FormEvent} from 'react';
import {Icon} from './icons';
import {envioSchema, ordemPerguntas, perguntas, type Pergunta} from './model';
import {CTA} from './cta';
import {EVENTOS, medir, reais, useCalculo, type Calculo} from './medir';
import {origemDoEnvio} from './origem';

type Respostas = Record<Pergunta, string>;
type Contato = {nome: string; whatsapp: string; cidade: string; clinica: string};
type Estado = 'preenchendo' | 'enviando' | 'enviado' | 'erro';

const passos: {titulo: string; apoio: string; campos: Pergunta[]}[] = [
  {titulo: 'Sua clínica', apoio: 'Com isso o diagnóstico já chega focado na rotina da sua recepção.', campos: ['tipo_clinica', 'papel', 'profissionais', 'atendimentos_mes', 'buracos_semana', 'ticket']},
  {titulo: 'Sua prioridade', apoio: 'Começamos pelo que mais pesa.', campos: ['dor', 'quando']},
];
const TOTAL = passos.length + 1;
const vazio = Object.fromEntries(ordemPerguntas.map(k => [k, ''])) as Respostas;
const contatoVazio: Contato = {nome: '', whatsapp: '', cidade: '', clinica: ''};
const rotulos: Record<keyof Contato, [string, string, string]> = {
  nome: ['Seu nome', 'name', 'text'],
  whatsapp: ['WhatsApp com DDD', 'tel', 'tel'],
  cidade: ['Cidade', 'address-level2', 'text'],
  clinica: ['Nome da clínica', 'organization', 'text'],
};
const maximo: Record<keyof Contato, number> = {nome: 100, whatsapp: 22, cidade: 80, clinica: 120};
const limpar = (k: keyof Contato, v: string) => (k === 'whatsapp' ? v.replace(/\./g, ' ') : v).trim();
const RASCUNHO = 'cl-avaliacao';
const falhaEnvio = 'Não conseguimos enviar agora. Suas respostas continuam aqui: confira a internet e tente de novo.';
class ErroServidor extends Error {}

// O lead fala primeiro: depois do envio, ele abre o WhatsApp do Gustavo com a dor e a conta já escritas.
const WHATSAPP_GUSTAVO = '5512996496687';
const papelNaFrase: Record<string, string> = {dono: 'dono(a)', gestor: 'gestor(a)', recepcao: 'da recepção'};
function mensagemWhatsApp(resp: Respostas, contato: Contato, calculo: Calculo | null) {
  const nome = contato.nome.trim().split(' ')[0];
  const papel = papelNaFrase[resp.papel];
  const dor = perguntas.dor.opcoes.find(([v]) => v === resp.dor)?.[1].toLowerCase();
  const partes = [`Oi, Gustavo! Sou ${nome}, ${papel ? `${papel} ` : ''}da ${contato.clinica.trim()}, em ${contato.cidade.trim()}.`,
    'Pedi o Diagnóstico de 1 hora no site.'];
  if (dor) partes.push(`O que mais pesa hoje: ${dor}.`);
  if (calculo && calculo.perda_mes > 0) partes.push(`Pela calculadora, são ${calculo.buracos_mes} horários vazios e ${reais(calculo.perda_mes)} por mês de agenda vazia.`);
  partes.push('Quando podemos conversar?');
  return `https://wa.me/${WHATSAPP_GUSTAVO}?text=${encodeURIComponent(partes.join(' '))}`;
}

const erroContato: Record<keyof Contato, string> = {
  nome: 'Escreva seu nome.',
  whatsapp: 'Confira o número com DDD, só com números.',
  cidade: 'Escreva a cidade da clínica.',
  clinica: 'Escreva o nome da clínica.',
};

// Quem usou a calculadora não responde de novo: as três perguntas de números já chegam marcadas
// (e podem ser trocadas). buracos/semana = buracos/mês ÷ 4,33; atendimentos/mês = consultas/dia × dias.
const DA_CONTA = ['buracos_semana', 'ticket', 'atendimentos_mes'] as const;
const faixaDe = (v: number, limites: [number, string][], acima: string) => limites.find(([max]) => v <= max)?.[1] ?? acima;
function respostasDaConta(c: Calculo): Pick<Respostas, (typeof DA_CONTA)[number]> {
  return {
    buracos_semana: faixaDe(Math.round(c.buracos_mes / 4.33), [[2, 'b0_2'], [5, 'b3_5'], [10, 'b6_10'], [20, 'b11_20']], 'b20'),
    ticket: faixaDe(c.ticket, [[100, 't100'], [200, 't100_200'], [400, 't200_400'], [800, 't400_800']], 't800'),
    atendimentos_mes: faixaDe(c.consultas_dia * c.dias, [[100, 'a100'], [300, 'a100_300'], [600, 'a300_600'], [1200, 'a600_1200']], 'a1200'),
  };
}

export default function Avaliacao() {
  const [passo, setPasso] = useState(0);
  const [resp, setResp] = useState<Respostas>(vazio);
  const [contato, setContato] = useState<Contato>(contatoVazio);
  const [aceite, setAceite] = useState(false);
  const [mostrarErros, setMostrarErros] = useState(false);
  const [estado, setEstado] = useState<Estado>('preenchendo');
  const [mensagem, setMensagem] = useState('');
  const id = useRef('');
  // Respostas de números que a pessoa trocou à mão: a conta da calculadora não passa por cima delas.
  const trocadas = useRef(new Set<Pergunta>());
  const titulo = useRef<HTMLHeadingElement>(null);
  const armadilha = useRef<HTMLInputElement>(null);
  const primeiraVez = useRef(true);
  // Depois de trocar de passo, ignora toques por um instante: o segundo toque de um
  // toque duplo não pode cair na opção ou na caixa que acabou de aparecer embaixo do dedo.
  const [travado, setTravado] = useState(false);
  const travaAte = useRef(0);
  const irPara = (n: number) => { travaAte.current = Date.now() + 450; setPasso(n); };

  const [montado, setMontado] = useState(false);
  const calculo = useCalculo();

  // Rascunho só com as escolhas (sem nome nem WhatsApp, como diz a política de privacidade):
  // o navegador do Instagram costuma recarregar a página quando a pessoa volta do WhatsApp.
  useEffect(() => {
    id.current = crypto.randomUUID();
    try {
      const r = JSON.parse(sessionStorage.getItem(RASCUNHO) || 'null');
      if (r && typeof r.id === 'string') {
        id.current = r.id;
        // Só as perguntas de agora: rascunho antigo pode trazer chaves que saíram (recepcao, consultas_dia).
        const salvo = {...vazio} as Respostas;
        for (const k of ordemPerguntas) if (typeof r.resp?.[k] === 'string') salvo[k] = r.resp[k];
        if (Array.isArray(r.trocadas)) for (const k of r.trocadas) if (ordemPerguntas.includes(k)) trocadas.current.add(k);
        setResp(salvo);
        // Rascunho de antes de uma pergunta nova: volta para o passo que ficou incompleto.
        const incompleto = passos.findIndex(p => p.campos.some(c => !salvo[c]));
        const alvo = incompleto < 0 ? r.passo : Math.min(r.passo, incompleto);
        if (Number.isInteger(alvo) && alvo > 0 && alvo < TOTAL) setPasso(alvo);
      }
    } catch { /* sem rascunho */ }
    setMontado(true);
  }, []);
  useEffect(() => {
    if (!montado) return;
    try {
      if (estado === 'enviado') sessionStorage.removeItem(RASCUNHO);
      else sessionStorage.setItem(RASCUNHO, JSON.stringify({id: id.current, passo, resp, trocadas: [...trocadas.current]}));
    } catch { /* armazenamento bloqueado */ }
  }, [montado, passo, resp, estado]);
  // A conta da calculadora preenche (ou atualiza) as três perguntas de números.
  useEffect(() => {
    if (!montado || !calculo) return;
    const da = respostasDaConta(calculo);
    setResp(r => {
      const nova = {...r};
      for (const k of DA_CONTA) if (!trocadas.current.has(k)) nova[k] = da[k];
      return nova;
    });
  }, [montado, calculo?.resumo]);
  useEffect(() => {
    if (primeiraVez.current) { primeiraVez.current = false; return; }
    setTravado(true);
    const t = setTimeout(() => setTravado(false), 450);
    titulo.current?.focus({preventScroll: true});
    titulo.current?.closest('.cl-form')?.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    return () => clearTimeout(t);
  }, [passo, estado === 'enviado']);

  const faltando = (campos: Pergunta[]) => campos.filter(c => !resp[c]);
  const contatoInvalido = (k: keyof Contato) => !envioSchema.shape[k].safeParse(limpar(k, contato[k])).success;
  const focarErro = () => requestAnimationFrame(() =>
    document.querySelector<HTMLInputElement>('.cl-form .cl-campo--erro input, .cl-form .cl-aceite.cl-campo--erro input')?.focus());

  function avancar() {
    if (faltando(passos[passo].campos).length) { setMostrarErros(true); focarErro(); return; }
    setMostrarErros(false);
    medir(passo === 0 ? EVENTOS.passo2 : EVENTOS.passo3);
    irPara(passo + 1);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (travado || Date.now() < travaAte.current) return;
    if (passo < passos.length) { avancar(); return; }
    if (estado === 'enviando') return;
    const corpo = {id: id.current, ...resp,
      ...Object.fromEntries((Object.keys(contato) as (keyof Contato)[]).map(k => [k, limpar(k, contato[k])])),
      consentimento: aceite, website: armadilha.current?.value || '', origem: origemDoEnvio(),
      ...(calculo ? {calculo_faltas: calculo} : {})};
    if (!aceite || !envioSchema.safeParse(corpo).success) {
      setMostrarErros(true);
      const algumCampo = !aceite || (Object.keys(contato) as (keyof Contato)[]).some(contatoInvalido);
      if (!algumCampo) { setEstado('erro'); setMensagem('Revise as respostas e tente de novo.'); }
      focarErro();
      return;
    }
    setEstado('enviando');
    setMensagem('');
    try {
      const r = await fetch('/api/leads', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(corpo), signal: AbortSignal.timeout(15_000)});
      const dados = await r.json().catch(() => ({}));
      if (!r.ok) throw new ErroServidor(typeof dados.error === 'string' ? dados.error : falhaEnvio);
      setEstado('enviado');
      medir(EVENTOS.lead, calculo ? {value: calculo.perda_mes, currency: 'BRL'} : {}, {eventID: id.current});
    } catch (erro) {
      setEstado('erro');
      setMensagem(erro instanceof ErroServidor ? erro.message : falhaEnvio);
    }
  }

  if (estado === 'enviado') {
    return <div className="cl-form cl-form--ok" role="status">
      <span className="cl-form__ok-icone" aria-hidden="true">
        <span className="cl-form__ok-onda" /><span className="cl-form__ok-onda cl-form__ok-onda--2" />
        {Array.from({length: 8}, (_, i) => <span key={i} className="cl-form__ok-faisca" style={{'--i': i} as CSSProperties} />)}
        <Icon name="check" size={44} />
      </span>
      <p className="cl-form__ok-rotulo">Falta só 1 passo</p>
      <h3 ref={titulo} tabIndex={-1}>{contato.nome.trim().split(' ')[0]}, você está a 1 passo de mudar a realidade da sua clínica.</h3>
      {calculo && calculo.perda_mes > 0 && <p className="cl-form__ok-perda">As faltas custam <b>{reais(calculo.perda_mes)} por mês</b> para a {contato.clinica.trim()}.</p>}
      <p className="cl-form__ok-texto">Toque no botão e envie a mensagem que já está escrita para o Gustavo, com a sua prioridade{calculo && calculo.perda_mes > 0 ? ' e a sua conta' : ''}. A Lia, nossa inteligência artificial, te liga de segunda a sexta, das 9h às 18h, para confirmar a conta. Se fechar, o Gustavo confirma o horário do diagnóstico.</p>
      <a className="cl-btn cl-form__whats" href={mensagemWhatsApp(resp, contato, calculo)} target="_blank" rel="noopener"
        data-cta="whatsapp" onClick={() => medir(EVENTOS.whatsapp, {}, {eventID: `${id.current}-wa`})}>
        <Icon name="conversa" size={20} />Mandar mensagem no WhatsApp
      </a>
      <button type="button" className="cl-form__voltar cl-form__corrigir"
        onClick={() => { id.current = crypto.randomUUID(); setEstado('preenchendo'); irPara(TOTAL - 1); }}>Corrigir meus dados</button>
    </div>;
  }

  const etapa = passo < passos.length ? passos[passo] : null;
  const nomesPassos = [...passos.map(p => p.titulo), 'Contato'];
  return <form className={`cl-form${travado ? ' is-travado' : ''}`} onSubmit={enviar} noValidate
    onClickCapture={e => { if (Date.now() < travaAte.current) { e.preventDefault(); e.stopPropagation(); } }}>
    <ol className="cl-form__trilha" aria-hidden="true">
      {nomesPassos.map((n, i) => <li key={n} className={i < passo ? 'is-feito' : i === passo ? 'is-atual' : undefined}>
        <span className="cl-form__trilha-num">{i < passo ? <Icon name="check" size={12} /> : i + 1}</span>{n}
      </li>)}
    </ol>

    <div key={passo} className={`cl-form__corpo${etapa ? '' : ' cl-form__corpo--contato'}`}>
      <div className="cl-form__cab">
        <p className="cl-form__passo">Passo {passo + 1} de {TOTAL}</p>
        <h3 ref={titulo} tabIndex={-1}>{etapa ? etapa.titulo : 'Para onde a gente responde'}</h3>
        <p className="cl-form__apoio">{etapa ? etapa.apoio : 'A Lia, nossa inteligência artificial, liga para confirmar a conta. O Gustavo confirma o horário do diagnóstico pelo WhatsApp.'}</p>
        {calculo && calculo.perda_mes > 0 && <p className="cl-form__conta"><Icon name="agenda" size={16} />
          <span>Sua conta de faltas vai junto: <b>{reais(calculo.perda_mes)} por mês</b></span></p>}
        {!etapa && !(calculo && calculo.perda_mes > 0) && <p className="cl-form__conta"><Icon name="agenda" size={16} />
          <span>Ainda não fez a conta? <a href="#faltas">Veja quanto as faltas custam por mês</a> e volte aqui.</span></p>}
      </div>

    {etapa && etapa.campos.map(c => {
      const erro = mostrarErros && !resp[c];
      return <fieldset key={c} data-campo={c} className={`cl-campo${erro ? ' cl-campo--erro' : ''}`} aria-describedby={erro ? `${c}-erro` : undefined}>
        <legend>{perguntas[c].titulo}</legend>
        {calculo && (DA_CONTA as readonly Pergunta[]).includes(c) && !trocadas.current.has(c) &&
          <p className="cl-campo__da-conta">Marcado pela sua conta da calculadora. Troque se precisar.</p>}
        <div className="cl-opcoes">
          {perguntas[c].opcoes.map(([valor, texto]) => <label key={valor} className="cl-opcao">
            <input type="radio" name={c} value={valor} checked={resp[c] === valor} aria-invalid={erro || undefined}
              onChange={() => { trocadas.current.add(c); setResp(r => ({...r, [c]: valor})); }} />
            <span>{texto}</span>
          </label>)}
        </div>
        {erro && <p id={`${c}-erro`} className="cl-erro" role="alert">Escolha uma opção.</p>}
      </fieldset>;
    })}

    {!etapa && <>
      {(Object.keys(rotulos) as (keyof Contato)[]).map(k => {
        const [rotulo, auto, tipo] = rotulos[k];
        const erro = mostrarErros && contatoInvalido(k);
        return <div key={k} className={`cl-campo${erro ? ' cl-campo--erro' : ''}`}>
          <label htmlFor={`cl-${k}`}>{rotulo}</label>
          <input id={`cl-${k}`} name={k} type={tipo} autoComplete={auto} inputMode={k === 'whatsapp' ? 'tel' : undefined}
            maxLength={maximo[k]} value={contato[k]} aria-invalid={erro || undefined}
            aria-describedby={erro ? `cl-${k}-erro` : undefined}
            onChange={e => { const v = e.target.value; setContato(c => ({...c, [k]: v})); }} />
          {erro && <p id={`cl-${k}-erro`} className="cl-erro" role="alert">{erroContato[k]}</p>}
        </div>;
      })}
      <div className="cl-armadilha" aria-hidden="true">
        <label htmlFor="cl-website">Site</label>
        <input id="cl-website" ref={armadilha} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="cl-aceite-bloco">
        <label className={`cl-aceite${mostrarErros && !aceite ? ' cl-campo--erro' : ''}`}>
          <input type="checkbox" checked={aceite} onChange={e => setAceite(e.target.checked)} />
          <span>Concordo que a InovaSensor use estes dados para falar comigo sobre o diagnóstico, por WhatsApp e por ligação, inclusive com assistente de inteligência artificial, como explica a <a href="/privacidade" target="_blank" rel="noopener">política de privacidade</a>.</span>
        </label>
        {mostrarErros && !aceite && <p className="cl-erro" role="alert">Marque a concordância para enviar.</p>}
      </div>
    </>}
    </div>

    {estado === 'erro' && <p className="cl-erro cl-erro--geral" role="alert">{mensagem}</p>}

    <div className="cl-form__acoes">
      {etapa
        ? <button type="submit" className="cl-btn cl-form__ir" disabled={!montado}>Continuar<Icon name="seta" size={18} /></button>
        : <button type="submit" className="cl-btn cl-form__ir" disabled={!montado || estado === 'enviando'} data-cta="avaliacao" data-cta-pos="envio">
            {estado === 'enviando' ? <><span className="cl-form__giro" aria-hidden="true" />Enviando…</> : <>{CTA}<Icon name="seta" size={18} /></>}
          </button>}
      {passo > 0 && <button type="button" className="cl-form__voltar" onClick={() => { setMostrarErros(false); irPara(passo - 1); }}>Voltar</button>}
    </div>
    <p className="cl-form__nota"><Icon name="cadeado" size={14} />Não pedimos dados de pacientes.</p>
  </form>;
}
