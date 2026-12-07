'use client';
import { ColumnDef } from '@tanstack/react-table';

import { Badge } from '@/components/ui/badge';
import { formatCurrency, formatDateShort } from '@/lib/format';

import { CellAction } from './cell-action';
import { StatusQuickAction } from './status-quick-action';


export type ColumnsProps = {
  onRowClick?: (row: any) => void;
};

export const getColumns = (onRowClick?: (row: any) => void): ColumnDef<any>[] => [
  {
    id: 'quick-status',
    header: '',
    cell: ({ row }) => (
      <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
        <StatusQuickAction data={row.original} />
      </div>
    ),
    size: 40
  },
  {
    header: 'Parceiro',
    size: 260,
    cell: ({ row }) => {
      const pessoa_nome = row.original.parceiro_nome || 'N/A'
      const descricao = row.original.descricao || '';
      const numero = row.original.numero || '';

      return (
        <div
          className="cursor-pointer min-w-0 overflow-hidden whitespace-nowrap"
          onClick={() => onRowClick?.(row.original)}
        >
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="font-medium text-foreground break-words text-wrap block">
              {pessoa_nome}
            </span>
            <span className="text-sm text-muted-foreground break-words text-wrap block">
              {descricao}
            </span>
            {numero && (
              <span className="text-xs text-muted-foreground truncate block">
                #{numero}
              </span>
            )}
          </div>
        </div>
      );
    }
  },
  {
    header: 'Tipo',
    size: 110,
    cell: ({ row }) => {
      const tipo = row.original.tipo || 'N/A';
      const tipoColors = {
        'RECEITA': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
        'DESPESA': 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200',
        'TRANSFERENCIA': 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200'
      };

      return (
        <div className="whitespace-nowrap">
          <Badge className={tipoColors[tipo as keyof typeof tipoColors] || ''}>
            {tipo}
          </Badge>
        </div>
      );
    }
  },
  {
    header: 'Valor',
    size: 120,
    cell: ({ row }) => {
      const valor = row.original.valor || 0;
      const valorPago = row.original.valor_pago;
      const pago = row.original.pago;
      const tipo = row.original.tipo;
      const isNegative = tipo === 'DESPESA';
      const exibir =
        pago && valorPago != null && Number(valorPago) > 0
          ? Number(valorPago)
          : valor;
      const divergente =
        pago &&
        valorPago != null &&
        Number(valorPago) > 0 &&
        Number(valorPago) !== Number(valor);

      return (
        <div
          className={`cursor-pointer font-semibold whitespace-nowrap ${
            isNegative ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'
          }`}
          onClick={() => onRowClick?.(row.original)}
          title={
            divergente
              ? `Previsto: ${formatCurrency(valor)} · Pago: ${formatCurrency(Number(valorPago))}`
              : undefined
          }
        >
          {isNegative ? '-' : '+'} {formatCurrency(exibir)}
          {divergente ? (
            <span className="ml-1 text-[10px] font-normal text-muted-foreground">
              (pago)
            </span>
          ) : null}
        </div>
      );
    }
  },
  {
    header: 'Data',
    size: 90,
    cell: ({ row }) => {
      const data = row.original.data || null;

      return (
        <div
          className="text-muted-foreground cursor-pointer text-sm whitespace-nowrap"
          onClick={() => onRowClick?.(row.original)}
        >
          {data ? formatDateShort(data) : 'N/A'}
        </div>
      );
    }
  },
  {
    header: 'Vencimento',
    size: 100,
    cell: ({ row }) => {
      const data_vencimento = row.original.data_vencimento || null;
      const pago = row.original.pago;

      return (
        <div
          className={`text-sm cursor-pointer whitespace-nowrap ${
            pago
              ? 'text-green-600 dark:text-green-400'
              : 'text-muted-foreground'
          }`}
          onClick={() => onRowClick?.(row.original)}
        >
          {data_vencimento ? formatDateShort(data_vencimento) : 'N/A'}
        </div>
      );
    }
  },
  {
    header: 'Pagamento',
    size: 100,
    cell: ({ row }) => {
      const dataPagamento = row.original.data_pagamento || null;

      return (
        <div
          className="text-sm cursor-pointer whitespace-nowrap text-muted-foreground"
          onClick={() => onRowClick?.(row.original)}
        >
          {dataPagamento ? formatDateShort(dataPagamento) : 'N/A'}
        </div>
      );
    }
  },
  {
    header: 'Status',
    size: 110,
    cell: ({ row }) => {
      const statusLancamento = row.original.pago
        ? 'PAGO'
        : row.original.status_lancamento || 'PENDENTE';
      const statusColors = {
        'PENDENTE': 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200',
        'CONFIRMADO': 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
        'PAGO': 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
        'CANCELADO': 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200',
        'ATRASADO': 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
      };

      return (
        <div className="whitespace-nowrap">
          <Badge className={statusColors[statusLancamento as keyof typeof statusColors] || ''}>
            {statusLancamento}
          </Badge>
        </div>
      );
    }
  },
  {
    header: 'Categoria',
    accessorKey: 'categoria',
    size: 150,
    cell: ({ row }) => {
      const categoria = row.original.categoria?.nome || '-';

      return (
        <div className="min-w-0 overflow-hidden whitespace-nowrap">
          <span className="text-muted-foreground text-sm break-words text-wrap" title={categoria}>
            {categoria}
          </span>
        </div>
      );
    }
  },
  {
    header: 'Conta',
    id: 'conta',
    size: 180,
    cell: ({ row }) => {
      const contaNome = row.original.conta_bancaria?.nome || 'N/A';

      return (
        <div className="relative w-full whitespace-nowrap">
          <span className="break-words text-wrap text-muted-foreground text-sm group-hover:opacity-0 transition-opacity block" title={contaNome}>
            {contaNome}
          </span>
          <div className="absolute top-1/2 -translate-y-1/2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-auto z-10">
            <CellAction
              data={row.original}
              onEdit={onRowClick}
            />
          </div>
        </div>
      );
    }
  }
];
