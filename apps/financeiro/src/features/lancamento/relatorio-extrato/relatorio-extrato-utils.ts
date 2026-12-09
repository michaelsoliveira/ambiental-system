/** Tipos e cálculos compartilhados pelo relatório de extrato (tela, impressão e PDF). */

export interface ParcelamentoInfo {
  /** parcela deste lançamento (ou a próxima em aberto, no modelo de parcelas internas) */
  atual: number
  total: number
  pagas: number
  restantes: number
}

export interface LancamentoExtrato {
  id: string
  numero: string
  tipo: 'RECEITA' | 'DESPESA' | 'TRANSFERENCIA'
  data: string
  created_at?: string | null
  data_vencimento?: string | null
  data_pagamento?: string | null
  pago?: boolean
  status_lancamento?: string | null
  descricao: string
  valor: number
  valor_pago?: number | null
  categoria?: { nome: string } | null
  parceiro_nome?: string | null
  parcelamento?: ParcelamentoInfo | null
}

export interface RelatorioExtratoData {
  lancamentos: LancamentoExtrato[]
  saldo_anterior: number
  saldo_final: number
}

export const MARCA = {
  nome: 'Ambiental Consultoria e Serviços',
  slogan: 'Meio Ambiente e Segurança no Trabalho',
  verde: '#357C10',
  verdeEscuro: '#245708',
  verdeClaro: '#EAF4E2',
  cinza: '#6B7280',
  logo: '/brand/ambiental-logo.png',
} as const

/** "PARC 03/06" */
export function rotuloParcela(p?: ParcelamentoInfo | null): string | null {
  if (!p || p.total <= 1) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `PARC ${pad(p.atual)}/${pad(p.total)}`
}

/** "2 pagas de 10 · faltam 8" */
export function resumoParcelas(p?: ParcelamentoInfo | null): string | null {
  if (!p || p.total <= 1) return null
  if (p.restantes === 0) return `${p.pagas} de ${p.total} pagas · quitado`
  return `${p.pagas} de ${p.total} pagas · faltam ${p.restantes}`
}

export function situacao(l: LancamentoExtrato, hoje = new Date()): 'PAGO' | 'VENCIDO' | 'A VENCER' | 'CANCELADO' {
  if (l.status_lancamento === 'CANCELADO') return 'CANCELADO'
  if (l.pago || l.status_lancamento === 'PAGO' || l.data_pagamento) return 'PAGO'
  if (l.data_vencimento) {
    const venc = new Date(l.data_vencimento.slice(0, 10) + 'T23:59:59')
    if (venc < hoje) return 'VENCIDO'
  }
  return 'A VENCER'
}

export interface ResumoReceitasDespesas {
  receitas: number
  despesas: number
  resultado: number
  receitasPagas: number
  despesasPagas: number
  receitasAbertas: number
  despesasAbertas: number
  /** despesas/receitas por classificação, ordenadas pelo valor */
  porCategoria: { categoria: string; receitas: number; despesas: number }[]
}

export function resumirReceitasDespesas(lancamentos: LancamentoExtrato[]): ResumoReceitasDespesas {
  const r: ResumoReceitasDespesas = {
    receitas: 0, despesas: 0, resultado: 0,
    receitasPagas: 0, despesasPagas: 0, receitasAbertas: 0, despesasAbertas: 0,
    porCategoria: [],
  }
  const cat = new Map<string, { receitas: number; despesas: number }>()
  for (const l of lancamentos) {
    if (l.tipo === 'TRANSFERENCIA' || l.status_lancamento === 'CANCELADO') continue
    const pago = situacao(l) === 'PAGO'
    const nome = l.categoria?.nome || 'Sem classificação'
    const c = cat.get(nome) ?? { receitas: 0, despesas: 0 }
    // Pago: usa valor efetivo (pode incluir juros/multa); aberto: valor previsto
    const valorEfetivo =
      pago && l.valor_pago != null && Number(l.valor_pago) > 0
        ? Number(l.valor_pago)
        : l.valor
    if (l.tipo === 'RECEITA') {
      r.receitas += valorEfetivo
      if (pago) r.receitasPagas += valorEfetivo
      else r.receitasAbertas += l.valor
      c.receitas += valorEfetivo
    } else {
      r.despesas += valorEfetivo
      if (pago) r.despesasPagas += valorEfetivo
      else r.despesasAbertas += l.valor
      c.despesas += valorEfetivo
    }
    cat.set(nome, c)
  }
  r.resultado = r.receitas - r.despesas
  r.porCategoria = [...cat.entries()]
    .map(([categoria, v]) => ({ categoria, ...v }))
    .sort((a, b) => b.receitas + b.despesas - (a.receitas + a.despesas))
  return r
}
