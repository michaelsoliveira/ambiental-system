import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'
import { auth } from '@/http/middlewares/auth'
import { UnauthorizedError } from '@/http/routes/_errors/unauthorized-error'
import { getUserPermissions } from '@/utils/get-user-permissions'
import { LancamentoService } from '@/services/lancamento.service'
import { addDaysToDateOnly } from '@/utils/date-only'
import { prisma } from '@/lib/prisma'

export async function getLancamentosRelatorio(app: FastifyInstance) {
  app
    .withTypeProvider<ZodTypeProvider>()
    .register(auth)
    .get(
      '/organizations/:slug/financeiro/lancamentos/relatorio',
      {
        schema: {
          tags: ['Financeiro - Lançamentos'],
          summary: 'Buscar lançamentos para relatório (sem paginação)',
          security: [{ bearerAuth: [] }],
          params: z.object({ slug: z.string() }),
          querystring: z.object({
            // Filtros de data
            data_inicio: z.string().optional(),
            data_fim: z.string().optional(),
            filtrar_por: z.enum(['data', 'data_vencimento', 'data_pagamento']).optional(),
            descricao: z.string().optional(),
            conta_bancaria_id: z.string().uuid().optional(),
            categoria_id: z.string().uuid().optional(),
            centro_custo_id: z.string().uuid().optional(),
            veiculo_id: z.string().uuid().optional(),
            parceiro_id: z.string().uuid().optional(),
            tipo: z.enum(['RECEITA', 'DESPESA', 'TRANSFERENCIA']).optional(),
            status: z.enum(['PENDENTE', 'CONFIRMADO', 'PAGO', 'CANCELADO', 'ATRASADO']).optional(),
            pago: z.string().transform(v => v === 'true').optional(),
          }),
          response: {
            200: z.object({
              lancamentos: z.array(z.any()),
              saldo_anterior: z.number(),
              saldo_final: z.number(),
            }),
            403: z.object({ error: z.string() }),
          },
        },
      },
      async (request, reply) => {
        const { slug } = request.params
        const filters = request.query
        const userId = await request.getCurrentUserId()
        const { organization, membership } = await request.getUserMembership(slug)

        const { cannot } = getUserPermissions(
          userId,
          membership.members_roles.map((mr: any) => mr.roles.name),
        )

        if (cannot('get', 'Lancamento')) {
          throw new UnauthorizedError('Você não tem permissão para visualizar lançamentos.')
        }

        // Filtros base usados no relatório
        const baseFilters: any = {
          filtrar_por: filters.filtrar_por ?? 'data',
          descricao: filters.descricao?.trim() || undefined,
          conta_bancaria_id: filters.conta_bancaria_id,
          categoria_id: filters.categoria_id,
          centro_custo_id: filters.centro_custo_id,
          veiculo_id: filters.veiculo_id,
          parceiro_id: filters.parceiro_id,
          tipo: filters.tipo,
          status: filters.status,
          pago: filters.pago ? 'true' : filters.pago === false ? 'false' : undefined,
        }

        // O serviço lista no máximo 100 por página; para relatório, precisamos varrer todas as páginas.
        const listAllLancamentos = async (extraFilters: Record<string, any>) => {
          let page = 1
          let totalPages = 1
          const allLancamentos: any[] = []

          do {
            const pageResult = await LancamentoService.list(organization.id, {
              ...extraFilters,
              page,
              limit: 100,
              orderBy: 'data',
              order: 'asc',
            })

            allLancamentos.push(...pageResult.lancamentos)
            totalPages = pageResult.pagination.pages || 1
            page++
          } while (page <= totalPages)

          return allLancamentos
        }

        const lancamentos = await listAllLancamentos({
          ...baseFilters,
          data_inicio: filters.data_inicio,
          data_fim: filters.data_fim,
        })
        
        // Parcelamento: "PARC 03/06" e quantas faltam pagar (ata 03/2026).
        // Dois modelos coexistem: lançamentos-filhos (parcela_atual/lancamento_origem_id)
        // ou um lançamento com linhas na tabela `parcelas`.
        const ehPago = (x: { pago?: boolean | null; status_lancamento?: string | null; status_parcela?: string | null }) =>
          Boolean(x.pago) || x.status_lancamento === 'PAGO' || x.status_parcela === 'PAGO'
        const origens = [
          ...new Set(
            lancamentos
              .filter((l: any) => (l.numero_parcelas ?? 1) > 1 && l.parcela_atual)
              .map((l: any) => (l.lancamento_origem_id ?? l.id) as string),
          ),
        ]
        const serie = origens.length
          ? await prisma.lancamento.findMany({
              where: {
                organization_id: organization.id,
                OR: [{ id: { in: origens } }, { lancamento_origem_id: { in: origens } }],
              },
              select: { id: true, lancamento_origem_id: true, pago: true, status_lancamento: true },
            })
          : []
        const pagasPorOrigem = new Map<string, number>()
        const canceladasPorOrigem = new Map<string, number>()
        const origensComFilhos = new Set(
          serie.flatMap((x) => (x.lancamento_origem_id ? [x.lancamento_origem_id] : [])),
        )
        for (const x of serie) {
          // No modelo legado, o lançamento-origem é só o cabeçalho da série;
          // somente os filhos representam parcelas efetivamente cobradas.
          if (!x.lancamento_origem_id && origensComFilhos.has(x.id)) continue
          const k = x.lancamento_origem_id ?? x.id
          if (x.status_lancamento === 'CANCELADO') {
            canceladasPorOrigem.set(k, (canceladasPorOrigem.get(k) ?? 0) + 1)
          } else if (ehPago(x)) {
            pagasPorOrigem.set(k, (pagasPorOrigem.get(k) ?? 0) + 1)
          }
        }
        const semSerie = lancamentos.filter((l: any) => !((l.numero_parcelas ?? 1) > 1 && l.parcela_atual)).map((l: any) => l.id)
        const linhasParcela = semSerie.length
          ? await prisma.parcela.findMany({
              where: { organization_id: organization.id, lancamento_id: { in: semSerie } },
              select: { lancamento_id: true, numero_parcela: true, pago: true, status_parcela: true },
            })
          : []
        const parcelasPorLanc = new Map<string, { total: number; pagas: number; proxima: number | null }>()
        for (const p of linhasParcela) {
          const c = parcelasPorLanc.get(p.lancamento_id) ?? { total: 0, pagas: 0, proxima: null }
          if (p.status_parcela === 'CANCELADA') continue
          c.total += 1
          if (ehPago(p)) c.pagas += 1
          else c.proxima = c.proxima == null ? p.numero_parcela : Math.min(c.proxima, p.numero_parcela)
          parcelasPorLanc.set(p.lancamento_id, c)
        }
        for (const l of lancamentos as any[]) {
          if ((l.numero_parcelas ?? 1) > 1 && l.parcela_atual) {
            const total = l.numero_parcelas as number
            const pagas = pagasPorOrigem.get(l.lancamento_origem_id ?? l.id) ?? 0
            const canceladas = canceladasPorOrigem.get(l.lancamento_origem_id ?? l.id) ?? 0
            const totalAtivo = Math.max(0, total - canceladas)
            l.parcelamento = { atual: l.parcela_atual, total: totalAtivo, pagas, restantes: Math.max(0, totalAtivo - pagas) }
          } else {
            const c = parcelasPorLanc.get(l.id)
            l.parcelamento =
              c && c.total > 1
                ? { atual: c.proxima ?? c.total, total: c.total, pagas: c.pagas, restantes: c.total - c.pagas }
                : null
          }
        }

        // Calcular saldo anterior (lançamentos antes da data inicial)
        let saldoAnterior = 0
        if (filters.data_inicio) {
          const saldoAnteriorLancamentos = await listAllLancamentos({
            ...baseFilters,
            data_fim: addDaysToDateOnly(filters.data_inicio, -1),
          })

          saldoAnterior = saldoAnteriorLancamentos.reduce((acc: number, lanc: any) => {
            if (lanc.tipo === 'RECEITA') return acc + lanc.valor
            if (lanc.tipo === 'DESPESA') return acc - lanc.valor
            // Transferências não alteram o saldo total
            return acc
          }, 0)
        } else {
          // Sem data inicial, considera o saldo anterior como zero para evitar duplicidade.
          saldoAnterior = 0
        }

        // Calcular saldo final
        const saldoFinal = lancamentos.reduce((acc: number, lanc: any) => {
          if (lanc.tipo === 'RECEITA') return acc + lanc.valor
          if (lanc.tipo === 'DESPESA') return acc - lanc.valor
          return acc
        }, saldoAnterior)

        return reply.send({
          lancamentos,
          saldo_anterior: saldoAnterior,
          saldo_final: saldoFinal,
        })
      },
    )
}
