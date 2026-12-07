import { prisma } from '@/lib/prisma'

/** Filtro opcional de status da folha no relatório (TODAS = sem filtro por status). */
export type FolhaStatusRelatorio = 'TODAS' | 'PAGA' | 'FECHADA' | 'ABERTA' | 'CANCELADA'

/**
 * Filtro de quitação dos lançamentos no relatório.
 * NAO_PAGO = em aberto (pendente, confirmado ou atrasado), sem cancelados.
 */
export type StatusLancamentoRelatorio = 'PAGO' | 'NAO_PAGO' | 'TODOS'

const STATUS_NAO_PAGO = ['PENDENTE', 'CONFIRMADO', 'ATRASADO'] as const

function statusLancamentoWhere(filtro: StatusLancamentoRelatorio) {
  if (filtro === 'PAGO') return { status_lancamento: 'PAGO' as const }
  if (filtro === 'NAO_PAGO') return { status_lancamento: { in: [...STATUS_NAO_PAGO] } }
  return { status_lancamento: { not: 'CANCELADO' as const } }
}

function parseCompetencia(competencia: string): { mes: number; ano: number } | null {
  const m = /^(\d{1,2})\/(\d{4})$/.exec(competencia.trim())
  if (!m) return null
  const mes = Number(m[1])
  const ano = Number(m[2])
  if (mes < 1 || mes > 12) return null
  return { mes, ano }
}

function formatCompetencia(mes: number, ano: number) {
  return `${String(mes).padStart(2, '0')}/${ano}`
}

function resolveCompetenciaRange(competencia?: string): {
  monthStart: Date
  monthEnd: Date
  refMes: number
  refAno: number
} {
  const today = new Date()
  let refMes = today.getMonth() + 1
  let refAno = today.getFullYear()
  const competenciaInput = competencia?.trim()
  if (competenciaInput) {
    const parsed = parseCompetencia(competenciaInput)
    if (parsed) {
      refMes = parsed.mes
      refAno = parsed.ano
    }
  }
  return {
    refMes,
    refAno,
    monthStart: new Date(refAno, refMes - 1, 1),
    monthEnd: new Date(refAno, refMes, 0, 23, 59, 59, 999),
  }
}

export type DashboardResumoOptions = {
  /** MM/AAAA — quando omitido, usa o mês calendário atual. */
  competencia?: string
  /** Restringe a folha usada no KPI “folha líquida” ao status (ex.: apenas PAGA). */
  folha_status?: FolhaStatusRelatorio
  /** Quitação dos lançamentos (default: apenas pagos). */
  status_lancamento?: StatusLancamentoRelatorio
}

export type DashboardSeriesOptions = {
  /** MM/AAAA — filtra o card Top categorias (default: mês calendário atual). */
  competencia?: string
  /** Quitação dos lançamentos (default: apenas pagos). */
  status_lancamento?: StatusLancamentoRelatorio
}

export class DashboardFinanceiroService {
  async getResumo(organizationId: string, options?: DashboardResumoOptions) {
    const { monthStart, monthEnd, refMes, refAno } = resolveCompetenciaRange(options?.competencia)

    const folhaStatus = options?.folha_status ?? 'TODAS'
    const statusLancamento = options?.status_lancamento ?? 'PAGO'
    const folhaWhere: Record<string, unknown> = {
      organization_id: organizationId,
      competencia: formatCompetencia(refMes, refAno),
    }
    if (folhaStatus !== 'TODAS') {
      folhaWhere.status = folhaStatus
    }

    const lancamentosWhereBase = {
      organization_id: organizationId,
      ...statusLancamentoWhere(statusLancamento),
      data: { gte: monthStart, lte: monthEnd },
    }

    /** Lista rápida: últimos 8 da organização no status filtrado (sem recorte por competência). */
    const latestLancamentosWhere = {
      organization_id: organizationId,
      ...statusLancamentoWhere(statusLancamento),
    }

    const [receitasMes, despesasMes, parceirosTotal, funcionariosAtivos, lancamentosRecentes, folhaMes] =
      await Promise.all([
        prisma.lancamento.aggregate({
          where: {
            ...lancamentosWhereBase,
            tipo: 'RECEITA',
          },
          _sum: { valor: true },
        }),
        prisma.lancamento.aggregate({
          where: {
            ...lancamentosWhereBase,
            tipo: 'DESPESA',
          },
          _sum: { valor: true },
        }),
        prisma.parceiro.count({ where: { organization_id: organizationId } }),
        (prisma as any).funcionario.count({ where: { organization_id: organizationId, ativo: true } }),
        prisma.lancamento.findMany({
          where: latestLancamentosWhere,
          include: { categoria: { select: { nome: true } } },
          orderBy: { created_at: 'desc' },
          take: 8,
        }),
        (prisma as any).folhaPagamento.findFirst({
          where: folhaWhere,
        }),
      ])

    const receita = Number(receitasMes._sum.valor ?? 0)
    const despesa = Number(despesasMes._sum.valor ?? 0)
    const folhaLiquida = Number(folhaMes?.total_liquido ?? 0)

    return {
      kpis: {
        receita_mes: receita,
        despesa_mes: despesa,
        saldo_mes: receita - despesa,
        folha_liquida_mes: folhaLiquida,
        total_parceiros: parceirosTotal,
        total_funcionarios_ativos: funcionariosAtivos,
      },
      filtros: {
        competencia_aplicada: formatCompetencia(refMes, refAno),
        folha_status: folhaStatus,
        status_lancamento: statusLancamento,
      },
      latest_lancamentos: lancamentosRecentes.map((l) => ({
        ...l,
        valor: Number(l.valor),
      })),
    }
  }

  async getSeries(
    organizationId: string,
    months = 12,
    options?: DashboardSeriesOptions,
  ) {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)
    const { monthStart, monthEnd, refMes, refAno } = resolveCompetenciaRange(options?.competencia)
    const competenciaAplicada = formatCompetencia(refMes, refAno)
    const statusLancamento = options?.status_lancamento ?? 'PAGO'
    const statusWhere = statusLancamentoWhere(statusLancamento)

    const [lancamentos, categorias, folhas] = await Promise.all([
      prisma.lancamento.findMany({
        where: {
          organization_id: organizationId,
          ...statusWhere,
          data: { gte: start },
          tipo: { in: ['RECEITA', 'DESPESA'] },
        },
        select: { tipo: true, valor: true, data: true },
      }),
      prisma.lancamento.groupBy({
        by: ['categoria_id'],
        where: {
          organization_id: organizationId,
          ...statusWhere,
          tipo: { in: ['RECEITA', 'DESPESA'] },
          data: { gte: monthStart, lte: monthEnd },
        },
        _sum: { valor: true },
        _count: { _all: true },
      }),
      (prisma as any).folhaPagamento.groupBy({
        by: ['status'],
        where: { organization_id: organizationId },
        _count: { _all: true },
      }),
    ])

    const map = new Map<string, { mes: string; receitas: number; despesas: number; saldo: number }>()
    for (let i = 0; i < months; i++) {
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1)
      const key = `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
      map.set(key, { mes: key, receitas: 0, despesas: 0, saldo: 0 })
    }

    for (const l of lancamentos as any[]) {
      const key = `${String(l.data.getMonth() + 1).padStart(2, '0')}/${l.data.getFullYear()}`
      const item = map.get(key)
      if (!item) continue
      const valor = Number(l.valor)
      if (l.tipo === 'RECEITA') item.receitas += valor
      if (l.tipo === 'DESPESA') item.despesas += valor
      item.saldo = item.receitas - item.despesas
    }

    const categoriasDetalhe = await Promise.all(
      (categorias as any[]).map(async (item: any) => {
        const categoria = await prisma.categoriaFinanceira.findUnique({
          where: { id: item.categoria_id },
          select: { nome: true, tipo: true },
        })

        return {
          categoria_id: item.categoria_id,
          categoria_nome: categoria?.nome ?? 'Sem categoria',
          tipo: categoria?.tipo ?? 'DESPESA',
          total: Number(item._sum.valor ?? 0),
          quantidade: item._count._all,
        }
      }),
    )

    const despesasFixas = await this.getDespesasFixas(organizationId, monthStart, monthEnd, statusWhere)

    return {
      despesas_fixas: despesasFixas,
      serie_mensal: Array.from(map.values()),
      categorias: categoriasDetalhe.sort((a, b) => b.total - a.total).slice(0, 8),
      filtros: {
        competencia_aplicada: competenciaAplicada,
        status_lancamento: statusLancamento,
      },
      status_folha: folhas.map((item: any) => ({
        status: item.status,
        total: item._count._all,
      })),
    }
  }

  /**
   * Despesas fixas da competência (ata 03/2026 — card "Custo fixo" do dashboard).
   * Fixa = lançamento gerado por recorrência OU de categoria (ou categoria-mãe) com "fix" no nome.
   * `previsto_mensal` = soma das recorrências de despesa ativas, normalizada para o mês.
   */
  private async getDespesasFixas(
    organizationId: string,
    monthStart: Date,
    monthEnd: Date,
    statusWhere: Record<string, unknown>,
  ) {
    const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const categorias = await prisma.categoriaFinanceira.findMany({
      where: { organization_id: organizationId },
      select: { id: true, nome: true, parent_id: true },
    })
    const porId = new Map(categorias.map((c) => [c.id, c]))
    const ehFixa = (id: string) => {
      let c = porId.get(id)
      const vistos = new Set<string>()
      while (c && !vistos.has(c.id)) {
        if (semAcento(c.nome).includes('fix')) return true
        vistos.add(c.id)
        c = c.parent_id ? porId.get(c.parent_id) : undefined
      }
      return false
    }
    const idsFixas = categorias.filter((c) => ehFixa(c.id)).map((c) => c.id)

    const lancamentos = await prisma.lancamento.findMany({
      where: {
        organization_id: organizationId,
        ...statusWhere,
        tipo: 'DESPESA',
        data: { gte: monthStart, lte: monthEnd },
        OR: [
          { lancamento_recorrente_id: { not: null } },
          { tipo_repeticao: 'RECORRENTE' },
          { forma_parcelamento: 'RECORRENTE' },
          ...(idsFixas.length ? [{ categoria_id: { in: idsFixas } }] : []),
        ],
      },
      select: { id: true, descricao: true, valor: true, pago: true, status_lancamento: true, categoria_id: true },
    })

    const recorrentes = await prisma.lancamentoRecorrente.findMany({
      where: {
        organization_id: organizationId,
        tipo: 'DESPESA',
        ativo: true,
        data_inicio: { lte: monthEnd },
        OR: [{ data_fim: null }, { data_fim: { gte: monthStart } }],
      },
      select: { valor: true, periodicidade: true },
    })
    const fatorMensal: Record<string, number> = {
      DIARIA: 30, SEMANAL: 52 / 12, QUINZENAL: 2, MENSAL: 1, BIMESTRAL: 1 / 2,
      TRIMESTRAL: 1 / 3, SEMESTRAL: 1 / 6, ANUAL: 1 / 12,
    }
    const previsto = recorrentes.reduce(
      (t, r) => t + Number(r.valor) * (fatorMensal[String(r.periodicidade)] ?? 1),
      0,
    )

    const porCategoria = new Map<string, number>()
    let total = 0
    let pago = 0
    for (const l of lancamentos) {
      const v = Number(l.valor)
      total += v
      if (l.pago || l.status_lancamento === 'PAGO') pago += v
      const nome = porId.get(l.categoria_id)?.nome ?? 'Sem categoria'
      porCategoria.set(nome, (porCategoria.get(nome) ?? 0) + v)
    }

    return {
      total,
      pago,
      em_aberto: total - pago,
      quantidade: lancamentos.length,
      previsto_mensal: Math.round(previsto * 100) / 100,
      recorrencias_ativas: recorrentes.length,
      por_categoria: [...porCategoria.entries()]
        .map(([categoria_nome, valor]) => ({ categoria_nome, total: valor }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 6),
    }
  }

  async getFolhaResumoMes(
    organizationId: string,
    competencia: string,
    folhaStatus: FolhaStatusRelatorio = 'TODAS',
  ) {
    const where: Record<string, unknown> = { organization_id: organizationId, competencia }
    if (folhaStatus !== 'TODAS') {
      where.status = folhaStatus
    }

    const folha = await (prisma as any).folhaPagamento.findFirst({
      where,
      include: { itens: true },
    })

    if (!folha) {
      return {
        competencia,
        total_proventos: 0,
        total_descontos: 0,
        total_encargos: 0,
        total_liquido: 0,
        status: null,
      }
    }

    const resumoEncargos = folha.itens
      .filter((item: any) => item.natureza === 'ENCARGO')
      .reduce((acc: number, item: any) => acc + Number(item.valor), 0)

    return {
      competencia,
      total_proventos: Number(folha.total_proventos),
      total_descontos: Number(folha.total_descontos),
      total_encargos: Number(folha.total_encargos || resumoEncargos),
      total_liquido: Number(folha.total_liquido),
      status: folha.status,
    }
  }
}
