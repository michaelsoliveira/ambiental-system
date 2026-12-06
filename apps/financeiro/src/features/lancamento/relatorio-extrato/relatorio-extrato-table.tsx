'use client'

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency, formatDate } from '@/lib/export-utils'

import {
  type RelatorioExtratoData,
  resumirReceitasDespesas,
  resumoParcelas,
  rotuloParcela,
  situacao,
} from './relatorio-extrato-utils'

type RelatorioData = RelatorioExtratoData

interface RelatorioExtratoTableProps {
  data: RelatorioData
  mostrarSaldoAnterior?: boolean
  periodoLabel?: string
  filtrosAplicados?: string[]
}

export function RelatorioExtratoTable({
  data,
  mostrarSaldoAnterior = true,
  periodoLabel,
  filtrosAplicados,
}: RelatorioExtratoTableProps) {
  let saldoAtual = mostrarSaldoAnterior ? data.saldo_anterior : 0
  const saldoFinalExibido = mostrarSaldoAnterior
    ? data.saldo_final
    : data.saldo_final - data.saldo_anterior
  const resumo = resumirReceitasDespesas(data.lancamentos)

  return (
    <div className="border rounded-lg overflow-hidden">
      <div className="bg-muted p-4 border-b">
        <div className="flex justify-between items-start gap-4">
          <div className="space-y-1 min-w-0">
            <h3 className="text-lg font-semibold">Relatório de Extrato</h3>
            {periodoLabel && (
              <p className="text-sm text-muted-foreground">Período: {periodoLabel}</p>
            )}
            {filtrosAplicados && filtrosAplicados.length > 0 && (
              <p className="text-sm text-muted-foreground break-words">
                Filtros: {filtrosAplicados.join(' · ')}
              </p>
            )}
            {mostrarSaldoAnterior && (
              <p className="text-sm text-muted-foreground">
                Saldo anterior: {formatCurrency(data.saldo_anterior)}
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <p className="text-sm text-muted-foreground">Saldo final:</p>
            <p className="text-lg font-semibold">{formatCurrency(saldoFinalExibido)}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 border-b p-4 sm:grid-cols-3">
        <div className="rounded-md border p-3">
          <p className="text-xs uppercase text-muted-foreground">Receitas</p>
          <p className="text-lg font-semibold text-green-700">{formatCurrency(resumo.receitas)}</p>
          <p className="text-xs text-muted-foreground">
            Recebido {formatCurrency(resumo.receitasPagas)} · a receber {formatCurrency(resumo.receitasAbertas)}
          </p>
        </div>
        <div className="rounded-md border p-3">
          <p className="text-xs uppercase text-muted-foreground">Despesas</p>
          <p className="text-lg font-semibold text-red-700">{formatCurrency(resumo.despesas)}</p>
          <p className="text-xs text-muted-foreground">
            Pago {formatCurrency(resumo.despesasPagas)} · a pagar {formatCurrency(resumo.despesasAbertas)}
          </p>
        </div>
        <div className="rounded-md border p-3">
          <p className="text-xs uppercase text-muted-foreground">Resultado</p>
          <p className={`text-lg font-semibold ${resumo.resultado >= 0 ? 'text-green-700' : 'text-red-700'}`}>
            {formatCurrency(resumo.resultado)}
          </p>
          <p className="text-xs text-muted-foreground">Receitas − despesas (sem transferências)</p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Vencimento</TableHead>
              <TableHead>Pagamento</TableHead>
              <TableHead>Código do lançamento</TableHead>
              <TableHead>Classificação</TableHead>
              <TableHead>Pessoa</TableHead>
              <TableHead>Descrição do lançamento</TableHead>
              <TableHead>Parcela</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {mostrarSaldoAnterior && (
              <TableRow className="bg-muted/50">
                <TableCell colSpan={9} className="font-medium">
                  Saldo anterior:
                </TableCell>
                <TableCell className="text-right font-medium">
                  {formatCurrency(data.saldo_anterior)}
                </TableCell>
              </TableRow>
            )}
            {data.lancamentos.map((lanc) => {
              if (lanc.tipo === 'RECEITA') {
                saldoAtual += lanc.valor
              } else if (lanc.tipo === 'DESPESA') {
                saldoAtual -= lanc.valor
              }

              const sit = situacao(lanc)
              return (
                <TableRow key={lanc.id}>
                  <TableCell>{formatDate(lanc.data)}</TableCell>
                  <TableCell className={sit === 'VENCIDO' ? 'font-medium text-red-600' : undefined}>
                    {lanc.data_vencimento ? formatDate(lanc.data_vencimento) : '—'}
                    {sit === 'VENCIDO' && <span className="block text-xs">vencido</span>}
                  </TableCell>
                  <TableCell>
                    {lanc.data_pagamento ? formatDate(lanc.data_pagamento) : '—'}
                    {sit === 'A VENCER' && <span className="block text-xs text-muted-foreground">em aberto</span>}
                  </TableCell>
                  <TableCell>{lanc.numero}</TableCell>
                  <TableCell>{lanc.categoria?.nome || '---'}</TableCell>
                  <TableCell>{lanc.parceiro_nome || '---'}</TableCell>
                  <TableCell>{lanc.descricao}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {rotuloParcela(lanc.parcelamento) ? (
                      <>
                        <span className="font-mono text-xs">{rotuloParcela(lanc.parcelamento)}</span>
                        <span className="block text-xs text-muted-foreground">{resumoParcelas(lanc.parcelamento)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                  <TableCell
                    className={`text-right ${
                      lanc.tipo === 'DESPESA' ? 'text-red-600' : 'text-green-600'
                    }`}
                  >
                    {lanc.tipo === 'DESPESA' ? '-' : '+'}
                    {formatCurrency(Math.abs(lanc.valor))}
                  </TableCell>
                  <TableCell className="text-right font-medium">
                    {formatCurrency(saldoAtual)}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
