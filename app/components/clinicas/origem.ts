// Origem da visita (utm_*, fbclid, gclid e referrer), lida na PRIMEIRA página em que o visitante chega
// e guardada na sessão: assim ela sobrevive à navegação até o formulário (/, /blog, /sobre, /diagnostico...).
const CHAVE = 'cl-origem';
const PARAMETROS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'];

export type Origem = Record<string, string>;

function daPagina(): Origem {
  const origem: Origem = {};
  const p = new URLSearchParams(location.search);
  for (const k of PARAMETROS) {
    const v = p.get(k);
    if (v) origem[k] = v.slice(0, 160);
  }
  if (document.referrer) {
    try {
      const host = new URL(document.referrer).host;
      // Navegação dentro do próprio site não é origem.
      if (host && host !== location.host) origem.referrer = host.slice(0, 160);
    } catch { /* ignora */ }
  }
  return origem;
}

const temCampanha = (o: Origem) => PARAMETROS.some(k => o[k]);

function lerGuardada(): Origem | null {
  try {
    const o = JSON.parse(sessionStorage.getItem(CHAVE) || 'null');
    return o && typeof o === 'object' ? o as Origem : null;
  } catch { return null; }
}

// Chamada em toda página. Grava só na primeira; depois, só troca se a primeira veio sem campanha
// e esta chegou com uma (ex.: abriu o site direto e depois clicou no anúncio na mesma aba).
export function capturarOrigem() {
  if (typeof window === 'undefined') return;
  const atual = daPagina();
  const guardada = lerGuardada();
  if (guardada && (temCampanha(guardada) || !temCampanha(atual))) return;
  try { sessionStorage.setItem(CHAVE, JSON.stringify(atual)); } catch { /* armazenamento bloqueado */ }
}

// O que vai no envio: a origem guardada; sem armazenamento, a da página atual.
export function origemDoEnvio(): Origem {
  if (typeof window === 'undefined') return {};
  return lerGuardada() ?? daPagina();
}
