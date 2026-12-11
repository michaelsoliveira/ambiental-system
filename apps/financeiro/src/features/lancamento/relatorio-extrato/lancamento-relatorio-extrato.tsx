'use client'

import { useQuery } from '@tanstack/react-query'
import { Download, FileSpreadsheet,FileText, Printer } from 'lucide-react'
import { useParams } from 'next/navigation'
import { useMemo, useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SelectSearchable } from '@/components/select-searchable'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useCategoriaSelect } from '@/hooks/use-categoria-select'
import { useCentroCustoSelect } from '@/hooks/use-centro-custo-select'
import { useContaSelect } from '@/hooks/use-conta-select'
import { useParceiroSelect } from '@/hooks/use-parceiro-select'
import { useVeiculoSelect } from '@/hooks/use-veiculo-select'
import { getLancamentosRelatorio } from '@/http/lancamento/get-lancamentos-relatorio'
import { api } from '@/http/api-client'
import { exportToCSV, exportToXLS, formatCurrency, formatDate, formatDateOnly } from '@/lib/export-utils'
import { zodV4Resolver } from '@/lib/zod-v4-resolver'

import { RelatorioExtratoPDF } from './relatorio-extrato-pdf'
import { RelatorioExtratoPrint } from './relatorio-extrato-print'
import { RelatorioExtratoTable } from './relatorio-extrato-table'

const relatorioSchema = z.object({
  periodo_tipo: z.enum(['datas', 'mes_ano']).default('datas'),
  tipo_data: z.enum(['data', 'data_vencimento', 'data_pagamento']).default('data'),
  data_inicio: z.string().optional(),
  data_fim: z.string().optional(),
  mes: z.string().optional(),
  ano: z.string().optional(),
  descricao: z.string().optional(),
  conta_bancaria_id: z.string().optional().or(z.literal('all-contas')),
  categoria_id: z.string().optional().or(z.literal('all-categorias')),
  centro_custo_id: z.string().optional().or(z.literal('all-centros')),
  veiculo_id: z.string().optional().or(z.literal('all-veiculos')),
  parceiro_id: z.string().optional().or(z.literal('all-parceiros')),
  tipo: z.enum(['RECEITA', 'DESPESA', 'TRANSFERENCIA']).optional().or(z.literal('all-tipos')),
  status_lancamento: z
    .enum(['todos', 'PENDENTE', 'CONFIRMADO', 'PAGO', 'CANCELADO', 'ATRASADO'])
    .default('todos'),
}).refine((data) => {
  if (data.periodo_tipo === 'datas') {
    return !!data.data_inicio && !!data.data_fim
  } else {
    return !!data.mes && !!data.ano
  }
}, {
  message: 'Período é obrigatório',
  path: ['data_inicio'],
})

type RelatorioFormData = z.infer<typeof relatorioSchema>

type EmpresaRelatorio = {
  nome_exibicao?: string | null
  razao_social?: string | null
  nome_fantasia?: string | null
  logo_url?: string | null
  logo_documentos_url?: string | null
}

const MESES = [
  { value: '1', label: 'Janeiro' },
  { value: '2', label: 'Fevereiro' },
  { value: '3', label: 'Março' },
  { value: '4', label: 'Abril' },
  { value: '5', label: 'Maio' },
  { value: '6', label: 'Junho' },
  { value: '7', label: 'Julho' },
  { value: '8', label: 'Agosto' },
  { value: '9', label: 'Setembro' },
  { value: '10', label: 'Outubro' },
  { value: '11', label: 'Novembro' },
  { value: '12', label: 'Dezembro' },
] as const

function resolveSelectedId(value?: string | null) {
  if (!value || value.startsWith('all-')) return null
  return value
}

function getPeriodoLabel(filters: RelatorioFormData | null): string {
  if (!filters) return ''

  if (filters.periodo_tipo === 'mes_ano') {
    const mesLabel = MESES.find(
      (m) => String(m.value) === String(filters.mes ?? ''),
    )?.label
    if (mesLabel && filters.ano) {
      if (filters.data_inicio && filters.data_fim) {
        return `${mesLabel}/${filters.ano} (${formatDateOnly(filters.data_inicio)} até ${formatDateOnly(filters.data_fim)})`
      }
      return `${mesLabel}/${filters.ano}`
    }
    return ''
  }

  if (filters.data_inicio && filters.data_fim) {
    return `${formatDateOnly(filters.data_inicio)} até ${formatDateOnly(filters.data_fim)}`
  }

  return ''
}

type FiltroOption = { label: string; value: string }

function buildFiltrosAplicados(
  filters: RelatorioFormData,
  options: {
    contas: FiltroOption[]
    categorias: FiltroOption[]
    tipos: FiltroOption[]
    centros: FiltroOption[]
    veiculos: FiltroOption[]
    parceiros: FiltroOption[]
  },
): string[] {
  const items: string[] = []
  const isAll = (value?: string) => !value || value.startsWith('all-')

  if (filters.descricao?.trim()) {
    items.push(`Descrição: ${filters.descricao.trim()}`)
  }

  if (!isAll(filters.conta_bancaria_id)) {
    const label = options.contas.find((o) => o.value === filters.conta_bancaria_id)?.label
    if (label) items.push(`Conta: ${label}`)
  }

  if (!isAll(filters.categoria_id)) {
    const label = options.categorias.find((o) => o.value === filters.categoria_id)?.label
    if (label) items.push(`Categoria: ${label}`)
  }

  if (!isAll(filters.tipo)) {
    const label = options.tipos.find((o) => o.value === filters.tipo)?.label
    if (label) items.push(`Tipo: ${label}`)
  }

  if (!isAll(filters.centro_custo_id)) {
    const label = options.centros.find((o) => o.value === filters.centro_custo_id)?.label
    if (label) items.push(`Centro de Custo: ${label}`)
  }

  if (!isAll(filters.veiculo_id)) {
    const label = options.veiculos.find((o) => o.value === filters.veiculo_id)?.label
    if (label) items.push(`Veículo: ${label}`)
  }

  if (!isAll(filters.parceiro_id)) {
    const label = options.parceiros.find((o) => o.value === filters.parceiro_id)?.label
    if (label) items.push(`Parceiro: ${label}`)
  }

  if (filters.status_lancamento && filters.status_lancamento !== 'todos') {
    const statusLabel: Record<string, string> = {
      PENDENTE: 'Pendente',
      CONFIRMADO: 'Confirmado',
      PAGO: 'Pago',
      CANCELADO: 'Cancelado',
      ATRASADO: 'Atrasado',
    }
    items.push(`Status do Lançamento: ${statusLabel[filters.status_lancamento] ?? filters.status_lancamento}`)
  }

  return items
}

export function LancamentoRelatorioExtrato() {
  const { slug } = useParams<{ slug: string }>()
  const [filters, setFilters] = useState<RelatorioFormData | null>(null)
  const [periodoLabel, setPeriodoLabel] = useState('')
  const [filtrosAplicados, setFiltrosAplicados] = useState<string[]>([])
  const [showPrint, setShowPrint] = useState(false)
  const [mostrarSaldoAnterior, setMostrarSaldoAnterior] = useState(true)

  const { data: relatorioData, isLoading } = useQuery({
    queryKey: ['lancamentos-relatorio', slug, filters],
    queryFn: () => {
      if (!filters) return Promise.resolve(null)
      
      // Calcular datas baseado no tipo de período
      let data_inicio = filters.data_inicio
      let data_fim = filters.data_fim
      
      if (filters.periodo_tipo === 'mes_ano' && filters.mes && filters.ano) {
        // Primeiro dia do mês
        const mesNum = parseInt(filters.mes)
        const anoNum = parseInt(filters.ano)
        data_inicio = `${anoNum}-${String(mesNum).padStart(2, '0')}-01`
        // Último dia do mês
        const ultimoDia = new Date(anoNum, mesNum, 0).getDate()
        data_fim = `${anoNum}-${String(mesNum).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`
      }
      
      // Garantir que os valores "all-*" sejam removidos antes de enviar
      const cleanFilters = {
        filtrar_por: filters.tipo_data,
        data_inicio,
        data_fim,
        descricao: filters.descricao?.trim() || undefined,
        conta_bancaria_id: filters.conta_bancaria_id === 'all-contas' ? undefined : filters.conta_bancaria_id,
        categoria_id: filters.categoria_id === 'all-categorias' ? undefined : filters.categoria_id,
        centro_custo_id: filters.centro_custo_id === 'all-centros' ? undefined : filters.centro_custo_id,
        veiculo_id: filters.veiculo_id === 'all-veiculos' ? undefined : filters.veiculo_id,
        parceiro_id: filters.parceiro_id === 'all-parceiros' ? undefined : filters.parceiro_id,
        tipo: filters.tipo === 'all-tipos' ? undefined : filters.tipo as 'RECEITA' | 'DESPESA' | 'TRANSFERENCIA' | undefined,
        status:
          filters.status_lancamento && filters.status_lancamento !== 'todos'
            ? filters.status_lancamento
            : undefined,
      }
      return getLancamentosRelatorio(slug!, cleanFilters)
    },
    enabled: !!slug && !!filters,
  })

  const { data: perfilEmpresa } = useQuery({
    queryKey: ['perfil-empresa', slug],
    queryFn: async () => {
      const result = await api.get(`organizations/${slug}/perfil-empresa`).json<{ perfil: EmpresaRelatorio | null }>()
      return result.perfil
    },
    enabled: !!slug,
  })

  const empresaRelatorio = {
    nome: perfilEmpresa?.nome_exibicao || perfilEmpresa?.nome_fantasia || perfilEmpresa?.razao_social || 'Ambiental System',
    logoUrl: perfilEmpresa?.logo_documentos_url || perfilEmpresa?.logo_url || null,
  }

  const form = useForm<RelatorioFormData>({
    resolver: zodV4Resolver(relatorioSchema) as any,
    defaultValues: {
      periodo_tipo: 'datas',
      tipo_data: 'data',
      data_inicio: '',
      data_fim: '',
      mes: undefined,
      ano: new Date().getFullYear().toString(),
      descricao: '',
      conta_bancaria_id: 'all-contas',
      categoria_id: 'all-categorias',
      centro_custo_id: 'all-centros',
      veiculo_id: 'all-veiculos',
      parceiro_id: 'all-parceiros',
      tipo: 'all-tipos',
      status_lancamento: 'todos',
    },
  })

  const periodoTipo = form.watch('periodo_tipo')
  const contaBancariaId = form.watch('conta_bancaria_id')
  const categoriaId = form.watch('categoria_id')
  const centroCustoId = form.watch('centro_custo_id')
  const veiculoId = form.watch('veiculo_id')
  const parceiroId = form.watch('parceiro_id')

  const {
    options: contasFromApi,
    isLoading: loadingContas,
    onSearchChange: onContaSearchChange,
  } = useContaSelect(slug ?? '', resolveSelectedId(contaBancariaId))

  const {
    options: categoriasFromApi,
    isLoading: loadingCategorias,
    onSearchChange: onCategoriaSearchChange,
  } = useCategoriaSelect(slug ?? '', resolveSelectedId(categoriaId))

  const {
    options: centrosFromApi,
    isLoading: loadingCentros,
    onSearchChange: onCentroSearchChange,
  } = useCentroCustoSelect(slug ?? '', resolveSelectedId(centroCustoId))

  const {
    options: parceirosFromApi,
    isLoading: loadingParceiros,
    isLoadingMore: loadingMoreParceiros,
    hasMore: hasMoreParceiros,
    onSearchChange: onParceiroSearchChange,
    onLoadMore: onParceiroLoadMore,
  } = useParceiroSelect(slug ?? '', resolveSelectedId(parceiroId))

  const {
    options: veiculosFromApi,
    isLoading: loadingVeiculos,
    isLoadingMore: loadingMoreVeiculos,
    hasMore: hasMoreVeiculos,
    onSearchChange: onVeiculoSearchChange,
    onLoadMore: onVeiculoLoadMore,
  } = useVeiculoSelect(slug ?? '', resolveSelectedId(veiculoId))
  
  // Resetar campos quando mudar o tipo de período
  const handlePeriodoTipoChange = (value: 'datas' | 'mes_ano') => {
    form.setValue('periodo_tipo', value)
    if (value === 'datas') {
      form.setValue('mes', undefined)
      form.setValue('ano', new Date().getFullYear().toString())
    } else {
      form.setValue('data_inicio', '')
      form.setValue('data_fim', '')
    }
  }

  const onSubmit = (data: RelatorioFormData) => {
    // Calcular datas se for período por mês/ano
    let data_inicio = data.data_inicio
    let data_fim = data.data_fim
    
    if (data.periodo_tipo === 'mes_ano' && data.mes && data.ano) {
      const mesNum = parseInt(data.mes, 10)
      const anoNum = parseInt(data.ano, 10)
      // Primeiro dia do mês
      data_inicio = `${anoNum}-${String(mesNum).padStart(2, '0')}-01`
      // Último dia do mês
      const ultimoDia = new Date(anoNum, mesNum, 0).getDate()
      data_fim = `${anoNum}-${String(mesNum).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`
    }
    
    // Limpar valores "all-*" para não enviar ou enviar undefined
    const cleanData: RelatorioFormData = {
      ...data,
      data_inicio,
      data_fim,
      descricao: data.descricao?.trim() || undefined,
      conta_bancaria_id: data.conta_bancaria_id === 'all-contas' ? undefined : data.conta_bancaria_id,
      categoria_id: data.categoria_id === 'all-categorias' ? undefined : data.categoria_id,
      centro_custo_id: data.centro_custo_id === 'all-centros' ? undefined : data.centro_custo_id,
      veiculo_id: data.veiculo_id === 'all-veiculos' ? undefined : data.veiculo_id,
      parceiro_id: data.parceiro_id === 'all-parceiros' ? undefined : data.parceiro_id,
      tipo: data.tipo === 'all-tipos' ? undefined : data.tipo,
    }
    setFilters(cleanData)
  }

  const onInvalidSubmit = (errors: any) => {
    const firstErrorMessage =
      errors?.data_inicio?.message ||
      errors?.data_fim?.message ||
      errors?.mes?.message ||
      errors?.ano?.message ||
      'Verifique os campos obrigatórios'

    toast.error(firstErrorMessage)
  }

  const handleExportCSV = () => {
    if (!relatorioData) return
    
    let saldoAtual = mostrarSaldoAnterior ? relatorioData.saldo_anterior : 0
    const csvData = relatorioData.lancamentos.map(lanc => {
      if (lanc.tipo === 'RECEITA') {
        saldoAtual += lanc.valor
      } else if (lanc.tipo === 'DESPESA') {
        saldoAtual -= lanc.valor
      }
      
      return {
        Data: formatDate(lanc.data),
        'Data de criação': formatDate(lanc.created_at),
        'Data de pagamento': lanc.data_pagamento ? formatDate(lanc.data_pagamento) : '---',
        Vencimento: lanc.data_vencimento ? formatDate(lanc.data_vencimento) : '---',
        'Código': lanc.numero,
        'Classificação': lanc.categoria?.nome || '---',
        'Pessoa': lanc.parceiro_nome || '---',
        'Descrição': lanc.descricao,
        'Valor': formatCurrency(lanc.valor),
        'Saldo': formatCurrency(saldoAtual),
      }
    })

    exportToCSV(csvData, `extrato-${new Date().toISOString().split('T')[0]}`)
  }

  const handleExportXLS = () => {
    if (!relatorioData) return
    
    let saldoAtual = mostrarSaldoAnterior ? relatorioData.saldo_anterior : 0
    const xlsData = relatorioData.lancamentos.map(lanc => {
      if (lanc.tipo === 'RECEITA') {
        saldoAtual += lanc.valor
      } else if (lanc.tipo === 'DESPESA') {
        saldoAtual -= lanc.valor
      }
      
      return {
        Data: formatDate(lanc.data),
        'Data de criação': formatDate(lanc.created_at),
        'Data de pagamento': lanc.data_pagamento ? formatDate(lanc.data_pagamento) : '---',
        Vencimento: lanc.data_vencimento ? formatDate(lanc.data_vencimento) : '---',
        'Código': lanc.numero,
        'Classificação': lanc.categoria?.nome || '---',
        'Pessoa': lanc.parceiro_nome || '---',
        'Descrição': lanc.descricao,
        'Valor': lanc.valor,
        'Saldo': saldoAtual,
      }
    })

    exportToXLS(xlsData, `extrato-${new Date().toISOString().split('T')[0]}`)
  }

  const handlePrint = () => {
    setShowPrint(true)
    setTimeout(() => {
      window.print()
      setShowPrint(false)
    }, 100)
  }

  const contasOptions = useMemo(
    () => [{ label: 'Todas as contas', value: 'all-contas' }, ...contasFromApi],
    [contasFromApi],
  )

  const categoriasOptions = useMemo(
    () => [{ label: 'Todas as categorias', value: 'all-categorias' }, ...categoriasFromApi],
    [categoriasFromApi],
  )

  const tipoOptions = useMemo(
    () => [
      { label: 'Todos os tipos', value: 'all-tipos' },
      { label: 'Receita', value: 'RECEITA' },
      { label: 'Despesa', value: 'DESPESA' },
      { label: 'Transferência', value: 'TRANSFERENCIA' },
    ],
    [],
  )

  const centrosOptions = useMemo(
    () => [{ label: 'Todos os centros de custo', value: 'all-centros' }, ...centrosFromApi],
    [centrosFromApi],
  )

  const veiculosOptions = useMemo(
    () => [{ label: 'Todos os veículos', value: 'all-veiculos' }, ...veiculosFromApi],
    [veiculosFromApi],
  )

  const parceirosOptions = useMemo(
    () => [{ label: 'Todos os parceiros', value: 'all-parceiros' }, ...parceirosFromApi],
    [parceirosFromApi],
  )

  const anos = Array.from({ length: 11 }, (_, i) => {
    const ano = new Date().getFullYear() - 5 + i
    return ano.toString()
  })

  const mesesOptions = useMemo(
    () => MESES.map((mes) => ({ label: mes.label, value: mes.value })),
    [],
  )

  const anosOptions = useMemo(
    () => anos.map((ano) => ({ label: ano, value: ano })),
    [anos],
  )

  // Recalcula o cabeçalho quando o relatório é gerado e quando as opções
  // assíncronas (ex.: veículo selecionado) terminam de carregar.
  useEffect(() => {
    if (!filters) {
      setPeriodoLabel('')
      setFiltrosAplicados([])
      return
    }
    setPeriodoLabel(getPeriodoLabel(filters))
    setFiltrosAplicados(
      buildFiltrosAplicados(filters, {
        contas: contasOptions,
        categorias: categoriasOptions,
        tipos: tipoOptions,
        centros: centrosOptions,
        veiculos: veiculosOptions,
        parceiros: parceirosOptions,
      }),
    )
  }, [
    filters,
    contasOptions,
    categoriasOptions,
    tipoOptions,
    centrosOptions,
    veiculosOptions,
    parceirosOptions,
  ])

  return (
    <div className="space-y-6">
      <div className="border rounded-lg p-6 bg-card print:hidden">
        <h2 className="text-lg font-semibold mb-4">Filtros do Relatório</h2>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit, onInvalidSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Tipo de Período */}
            <FormField
              control={form.control}
              name="periodo_tipo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de Período *</FormLabel>
                  <Select onValueChange={handlePeriodoTipoChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-48">
                        <SelectValue placeholder="Selecione o tipo de período" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="datas">Entre Datas</SelectItem>
                      <SelectItem value="mes_ano">Por Mês/Ano</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="tipo_data"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo de Data</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className="w-48">
                        <SelectValue placeholder="Selecione o tipo de data" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="data_vencimento">Data de vencimento</SelectItem>
                      <SelectItem value="data_pagamento">Data de pagamento</SelectItem>
                      <SelectItem value="data">Data de lançamento</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Campos condicionais baseado no tipo de período */}
              {periodoTipo === 'datas' ? (
                <>
                  <FormField
                    control={form.control}
                    name="data_inicio"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Data Inicial *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="data_fim"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Data Final *</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              ) : (
                <>
                  <FormField
                    control={form.control}
                    name="mes"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Mês *</FormLabel>
                        <FormControl>
                          <SelectSearchable
                            options={mesesOptions}
                            value={field.value || ''}
                            onValueChange={field.onChange}
                            placeholder="Selecione o mês"
                            searchPlaceholder="Buscar mês..."
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="ano"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Ano *</FormLabel>
                        <FormControl>
                          <SelectSearchable
                            options={anosOptions}
                            value={field.value || ''}
                            onValueChange={field.onChange}
                            placeholder="Selecione o ano"
                            searchPlaceholder="Buscar ano..."
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </>
              )}

              <FormField
                control={form.control}
                name="descricao"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descrição</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Filtrar por descrição..."
                        {...field}
                        value={field.value ?? ''}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="conta_bancaria_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conta Bancária</FormLabel>
                      <SelectSearchable
                        options={contasOptions}
                        value={field.value ?? 'all-contas'}
                        onValueChange={field.onChange}
                        sentinelValues={['all-contas']}
                      placeholder="Todas as contas"
                      searchPlaceholder="Buscar conta..."
                      emptyText="Nenhuma conta encontrada"
                      isLoading={loadingContas}
                      onSearchChange={onContaSearchChange}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="categoria_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Categoria</FormLabel>
                      <SelectSearchable
                        options={categoriasOptions}
                        value={field.value ?? 'all-categorias'}
                        onValueChange={field.onChange}
                        sentinelValues={['all-categorias']}
                      placeholder="Todas as categorias"
                      searchPlaceholder="Buscar categoria..."
                      emptyText="Nenhuma categoria encontrada"
                      isLoading={loadingCategorias}
                      onSearchChange={onCategoriaSearchChange}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status_lancamento"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status do Lançamento</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? 'todos'}>
                      <FormControl>
                        <SelectTrigger className='w-full'>
                          <SelectValue placeholder="Todos" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="todos">Todos</SelectItem>
                        <SelectItem value="PENDENTE">Pendente</SelectItem>
                        <SelectItem value="CONFIRMADO">Confirmado</SelectItem>
                        <SelectItem value="PAGO">Pago</SelectItem>
                        <SelectItem value="CANCELADO">Cancelado</SelectItem>
                        <SelectItem value="ATRASADO">Atrasado</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Tipo</FormLabel>
                    <SelectSearchable
                      options={tipoOptions}
                      value={field.value ?? 'all-tipos'}
                      onValueChange={field.onChange}
                      placeholder="Todos os tipos"
                      searchPlaceholder="Buscar tipo..."
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="centro_custo_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Centro de Custo</FormLabel>
                      <SelectSearchable
                        options={centrosOptions}
                        value={field.value ?? 'all-centros'}
                        onValueChange={field.onChange}
                        sentinelValues={['all-centros']}
                      placeholder="Todos os centros de custo"
                      searchPlaceholder="Buscar centro de custo..."
                      emptyText="Nenhum centro de custo encontrado"
                      isLoading={loadingCentros}
                      onSearchChange={onCentroSearchChange}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="veiculo_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Veículo</FormLabel>
                      <SelectSearchable
                        options={veiculosOptions}
                        value={field.value ?? 'all-veiculos'}
                        onValueChange={field.onChange}
                        sentinelValues={['all-veiculos']}
                      placeholder="Todos os veículos"
                      searchPlaceholder="Buscar por placa ou modelo..."
                      emptyText="Nenhum veículo encontrado"
                      isLoading={loadingVeiculos}
                      onSearchChange={onVeiculoSearchChange}
                      hasMore={hasMoreVeiculos}
                      onLoadMore={onVeiculoLoadMore}
                      isLoadingMore={loadingMoreVeiculos}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parceiro_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Parceiro</FormLabel>
                      <SelectSearchable
                        options={parceirosOptions}
                        value={field.value ?? 'all-parceiros'}
                        onValueChange={field.onChange}
                        sentinelValues={['all-parceiros']}
                      placeholder="Todos os parceiros"
                      searchPlaceholder="Buscar parceiro..."
                      emptyText="Nenhum parceiro encontrado"
                      isLoading={loadingParceiros}
                      onSearchChange={onParceiroSearchChange}
                      hasMore={hasMoreParceiros}
                      onLoadMore={onParceiroLoadMore}
                      isLoadingMore={loadingMoreParceiros}
                    />
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button type="submit">Gerar Relatório</Button>
              {relatorioData && (
                <>
                  <Button type="button" variant="outline" onClick={handlePrint}>
                    <Printer className="h-4 w-4 mr-2" />
                    Imprimir
                  </Button>
                  <Button type="button" variant="outline" onClick={handleExportCSV}>
                    <FileText className="h-4 w-4 mr-2" />
                    Exportar CSV
                  </Button>
                  <Button type="button" variant="outline" onClick={handleExportXLS}>
                    <FileSpreadsheet className="h-4 w-4 mr-2" />
                    Exportar XLS
                  </Button>
                  <RelatorioExtratoPDF
                    data={relatorioData}
                    mostrarSaldoAnterior={mostrarSaldoAnterior}
                    periodoLabel={periodoLabel}
                    filtrosAplicados={filtrosAplicados}
                    empresa={empresaRelatorio}
                  />
                  <label className="flex items-center gap-2 text-sm ml-2">
                    <Checkbox
                      checked={mostrarSaldoAnterior}
                      onCheckedChange={(checked) => setMostrarSaldoAnterior(checked === true)}
                    />
                    Mostrar Saldo Anterior
                  </label>
                </>
              )}
            </div>
          </form>
        </Form>
      </div>

      {isLoading && <div className="text-center py-8">Carregando...</div>}

      {relatorioData && !showPrint && (
        <RelatorioExtratoTable
          data={relatorioData}
          mostrarSaldoAnterior={mostrarSaldoAnterior}
          periodoLabel={periodoLabel}
          filtrosAplicados={filtrosAplicados}
        />
      )}

      {relatorioData && showPrint && (
        <RelatorioExtratoPrint
          data={relatorioData}
          mostrarSaldoAnterior={mostrarSaldoAnterior}
          periodoLabel={periodoLabel}
          filtrosAplicados={filtrosAplicados}
          empresa={empresaRelatorio}
        />
      )}
    </div>
  )
}
