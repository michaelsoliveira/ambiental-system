import { useEffect, useMemo } from "react"
import { useParams, useRouter } from "next/navigation"
import { useFormContext } from "react-hook-form"

import { gerarParcelasPadrao } from "@/features/lancamento/utils/parcelas"

import { SelectSearchable } from "@/components/select-searchable"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useParceiroSelect } from "@/hooks/use-parceiro-select"
import { useCategoriaSelect } from "@/hooks/use-categoria-select"
import { useCentroCustoSelect } from "@/hooks/use-centro-custo-select"

interface DadosLancamentoTabProps {
  contas: any
  centrosCusto: any
  parceiros: any
  // categorias removido — agora gerenciado internamente pelo useCategoriaSelect
  categorias?: any
}

export function DadosLancamentoTab({
  contas,
  centrosCusto,
  parceiros,
}: DadosLancamentoTabProps) {
  const form = useFormContext()
  const { watch, setValue } = form
  const { slug: org } = useParams<{ slug: string }>()
  const router = useRouter()
  const parceiroId = watch('parceiro_id')
  const categoriaId = watch('categoria_id')
  const centroCustoId = watch('centro_custo_id')

  const {
    options: parceirosOptions,
    isLoading: loadingParceiros,
    isLoadingMore: loadingMoreParceiros,
    hasMore: hasMoreParceiros,
    onSearchChange: onParceiroSearchChange,
    onLoadMore: onParceiroLoadMore,
  } = useParceiroSelect(org ?? '', parceiroId)

  const {
    options: categoriasOptions,
    isLoading: loadingCategorias,
    onSearchChange: onCategoriaSearchChange,
  } = useCategoriaSelect(org ?? '', categoriaId)

  const {
    options: centrosCustoOptions,
    isLoading: loadingCentrosCusto,
    onSearchChange: onCentroCustoSearchChange,
  } = useCentroCustoSelect(org ?? '', centroCustoId)
  
  const tipoLancamento = watch('tipo')
  const controleInterno = watch('controle_interno')
  const formaParcelamento = watch('forma_parcelamento')
  const numeroParcelas = watch('numero_parcelas')
  const valor = watch('valor')
  const dataVencimento = watch('data_vencimento')
  const parcelasAtuais = watch('parcelas')
  const pago = watch('pago')
  const multaValor = watch('multa_valor')
  const jurosValor = watch('juros_valor')

  const todayLocalDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '01'
    return `${get('year')}-${get('month')}-${get('day')}`
  }

  const parseMoney = (raw?: string | null) => {
    const n = parseFloat(String(raw ?? '').replace(',', '.'))
    return Number.isFinite(n) ? n : 0
  }

  const recalcularValorPago = (multa?: string, juros?: string, baseValor?: string) => {
    const previsto = parseMoney(baseValor ?? valor)
    const m = parseMoney(multa ?? multaValor)
    const j = parseMoney(juros ?? jurosValor)
    return (previsto + m + j).toFixed(2)
  }

  const tiposOptions = [
    { label: 'Receita', value: 'RECEITA' },
    { label: 'Despesa', value: 'DESPESA' },
    { label: 'Transferência', value: 'TRANSFERENCIA' }
  ]

  const formaParcelamentoOptions = [
    { label: 'Única', value: 'UNICA' },
    { label: 'Fixa', value: 'FIXA' },
    { label: 'Progressiva', value: 'PROGRESSIVA' },
    { label: 'Recorrente', value: 'RECORRENTE' }
  ]

  const statusOptions = [
    { label: 'Pendente', value: 'PENDENTE' },
    { label: 'Confirmado', value: 'CONFIRMADO' },
    { label: 'Pago', value: 'PAGO' },
    { label: 'Cancelado', value: 'CANCELADO' },
    { label: 'Atrasado', value: 'ATRASADO' }
  ]

  const contasOptions = useMemo(() => {
    if (!contas || !Array.isArray(contas)) return []
    return contas.map((conta: any) => ({
      label: `${conta.nome} - ${conta.banco}`,
      value: conta.id
    }))
  }, [contas])

  // Gera parcelas só quando a quantidade muda (não sobrescreve edições manuais de data/valor)
  useEffect(() => {
    if (formaParcelamento === 'UNICA') {
      if (parcelasAtuais?.length) {
        setValue('parcelas', [], { shouldDirty: true })
      }
      return
    }

    const numParcelas = parseInt(numeroParcelas || '0', 10)
    const valorNumerico = parseFloat(valor || '0')
    if (!(numParcelas > 0 && valorNumerico > 0)) return

    const qtdAtual = parcelasAtuais?.length ?? 0
    const temParcelasSalvas = parcelasAtuais?.some((p: { id?: string }) => Boolean(p?.id))
    if (qtdAtual === numParcelas && (qtdAtual === 0 || temParcelasSalvas)) return

    const parcelas = gerarParcelasPadrao({
      formaParcelamento,
      numeroParcelas: numParcelas,
      valorTotal: valorNumerico,
      dataVencimento: dataVencimento || undefined,
    })

    setValue('parcelas', parcelas, { shouldDirty: true, shouldValidate: true })
  }, [
    formaParcelamento,
    numeroParcelas,
    valor,
    dataVencimento,
    parcelasAtuais?.length,
    setValue,
  ])

  return (
    <div className="space-y-6">
      {/* Seção 1: Informações Básicas */}
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-4">
          <FormField
            control={form.control}
            name="numero"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Número do Lançamento</FormLabel>
                <FormControl>
                  <Input placeholder="Número único do lançamento" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="col-span-2">
            <FormField
              control={form.control}
              name="parceiro_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Parceiro</FormLabel>
                  <SelectSearchable
                    options={parceirosOptions}
                    value={field.value}
                    onValueChange={field.onChange}
                    placeholder="Selecione o parceiro"
                    emptyText="Nenhum parceiro encontrado"
                    searchPlaceholder="Buscar parceiro..."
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
          <FormField
            control={form.control}
            name="tipo"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo *</FormLabel>
                <SelectSearchable
                  options={tiposOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Selecione o tipo"
                  emptyText="Nenhum tipo encontrado"
                  searchPlaceholder="Buscar tipo..."
                />
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          <FormField
            control={form.control}
            name="data"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Data do Lançamento *</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="data_vencimento"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Data de Vencimento</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Seção 2: Descrição */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-4">
      <div className="md:col-span-2">
        <FormField
          control={form.control}
          name="descricao"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Descrição *</FormLabel>
              <FormControl>
                <Input 
                  placeholder="Descrição do lançamento"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
      <div className="md:col-span-1">
        <FormField
            control={form.control}
            name="valor"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Valor previsto *</FormLabel>
                <FormControl>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                      R$
                    </span>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      className="pl-10"
                      {...field}
                      onChange={(e) => {
                        field.onChange(e)
                      }}
                    />
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          </div>
        </div>
      
      {/* Seção 3: Valores */}
      <div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">

          <FormField
            control={form.control}
            name="categoria_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Categoria *</FormLabel>
                <SelectSearchable
                  options={categoriasOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Selecione categoria"
                  emptyText="Nenhuma categoria encontrada"
                  searchPlaceholder="Buscar categoria..."
                  isLoading={loadingCategorias}
                  onSearchChange={onCategoriaSearchChange}
                />
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="conta_bancaria_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Conta Bancária *</FormLabel>
                <SelectSearchable
                  options={contasOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Selecione conta"
                  emptyText="Nenhuma conta encontrada"
                  emptyActionLabel="Cadastrar conta bancária"
                  onEmptyAction={() => router.push(`/org/${org}/contas?nova=true`)}
                  truncate={true}
                  truncateWidth="100px"
                  searchPlaceholder="Buscar conta..."
                  className="w-full"
                />
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Seção 4: Classificação */}
      <div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          <FormField
            control={form.control}
            name="centro_custo_id"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Centro de Custo</FormLabel>
                <SelectSearchable
                  options={centrosCustoOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Selecione centro de custo"
                  emptyText="Nenhum centro de custo encontrado"
                  searchPlaceholder="Buscar centro de custo..."
                  isLoading={loadingCentrosCusto}
                  onSearchChange={onCentroCustoSearchChange}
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
                <FormLabel>Status</FormLabel>
                <SelectSearchable
                  options={statusOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Selecione status"
                  emptyText="Nenhum status encontrado"
                  searchPlaceholder="Buscar status..."
                />
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>

      {/* Seção 5: Controle interno e integração Asaas */}
      <div>
        <FormField
          control={form.control}
          name="controle_interno"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox 
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              </FormControl>
              <FormLabel className="font-normal cursor-pointer mb-0">
                Apenas controle interno (não gera cobrança no Asaas)
              </FormLabel>
              <FormDescription>
                Marque para registrar apenas internamente, sem integrar com boleto ou PIX.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        {tipoLancamento === 'RECEITA' && !controleInterno && (
          <div className="mt-4 flex flex-wrap gap-6">
            <FormField
              control={form.control}
              name="gerar_boleto"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Checkbox 
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="font-normal cursor-pointer mb-0">
                    Gerar boleto
                  </FormLabel>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="permitir_pix"
              render={({ field }) => (
                <FormItem className="flex items-center gap-2">
                  <FormControl>
                    <Checkbox 
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                  <FormLabel className="font-normal cursor-pointer mb-0">
                    Permitir PIX
                  </FormLabel>
                  <FormMessage />
                </FormItem>
              )}
            />
            {(form.watch('gerar_boleto') || form.watch('permitir_pix')) && (
              <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="multa_percentual"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Multa após o vencimento (%)</FormLabel>
                      <FormControl>
                        <Input inputMode="decimal" placeholder="Ex.: 2" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormDescription>Cobrada uma vez sobre o valor. Vazio = padrão da organização.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="juros_mensal_percentual"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Juros ao mês após o vencimento (%)</FormLabel>
                      <FormControl>
                        <Input inputMode="decimal" placeholder="Ex.: 1" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormDescription>Proporcional aos dias de atraso (máx. 10% a.m.).</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Seção 6: Parcelamento */}
      <div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
          <FormField
            control={form.control}
            name="forma_parcelamento"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Forma de Parcelamento</FormLabel>
                <SelectSearchable
                  options={formaParcelamentoOptions}
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Selecione forma"
                  emptyText="Nenhuma forma encontrada"
                  searchPlaceholder="Buscar forma..."
                />
                <FormMessage />
              </FormItem>
            )}
          />

          {formaParcelamento !== 'UNICA' && (
            <FormField
              control={form.control}
              name="numero_parcelas"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Número de Parcelas</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min="1"
                      placeholder="Número de parcelas"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          )}
          {formaParcelamento === 'RECORRENTE' && (
            <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 md:col-span-2">
              Recorrente gera automaticamente a quantidade informada de lançamentos mensais com o mesmo valor.
              Use para parcelas fixas de financeiro, consórcio, mensalidades e cobranças recorrentes.
            </div>
          )}
        </div>
      </div>

      {/* Seção 7: Pagamento (valor real pode diferir do previsto — ex. juros/multa) */}
      <div className="space-y-4">
        <FormField
          control={form.control}
          name="pago"
          render={({ field }) => (
            <FormItem className="flex items-center gap-2">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    const next = Boolean(checked)
                    field.onChange(next)
                    if (next) {
                      setValue('status_lancamento', 'PAGO', { shouldDirty: true })
                      if (!form.getValues('data_pagamento')) {
                        setValue('data_pagamento', todayLocalDate(), { shouldDirty: true })
                      }
                      if (!form.getValues('valor_pago')) {
                        setValue(
                          'valor_pago',
                          recalcularValorPago(
                            form.getValues('multa_valor'),
                            form.getValues('juros_valor'),
                            form.getValues('valor'),
                          ),
                          { shouldDirty: true },
                        )
                      }
                    } else {
                      if (form.getValues('status_lancamento') === 'PAGO') {
                        setValue('status_lancamento', 'PENDENTE', { shouldDirty: true })
                      }
                      setValue('data_pagamento', '', { shouldDirty: true })
                      setValue('valor_pago', '', { shouldDirty: true })
                      setValue('multa_valor', '', { shouldDirty: true })
                      setValue('juros_valor', '', { shouldDirty: true })
                    }
                  }}
                />
              </FormControl>
              <FormLabel className="font-normal cursor-pointer mb-0">
                Marcar como pago
              </FormLabel>
              <FormMessage />
            </FormItem>
          )}
        />

        {pago && (
          <div className="rounded-md border border-border bg-muted/30 p-4 space-y-4">
            <p className="text-sm text-muted-foreground">
              O valor previsto do lançamento permanece o mesmo. Informe o valor realmente
              pago — útil em financiamentos com atraso (juros e multa).
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
              <FormField
                control={form.control}
                name="data_pagamento"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data do pagamento *</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} value={field.value ?? ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="valor_pago"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Valor pago *</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                          R$
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          className="pl-10"
                          {...field}
                          value={field.value ?? ''}
                        />
                      </div>
                    </FormControl>
                    <FormDescription>
                      Previsto: R$ {parseMoney(valor).toFixed(2)}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="multa_valor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Multa (R$)</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                          R$
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          className="pl-10"
                          {...field}
                          value={field.value ?? ''}
                          onChange={(e) => {
                            field.onChange(e)
                            setValue(
                              'valor_pago',
                              recalcularValorPago(e.target.value, form.getValues('juros_valor')),
                              { shouldDirty: true },
                            )
                          }}
                        />
                      </div>
                    </FormControl>
                    <FormDescription>Opcional — soma no valor pago</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="juros_valor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Juros (R$)</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                          R$
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0.00"
                          className="pl-10"
                          {...field}
                          value={field.value ?? ''}
                          onChange={(e) => {
                            field.onChange(e)
                            setValue(
                              'valor_pago',
                              recalcularValorPago(form.getValues('multa_valor'), e.target.value),
                              { shouldDirty: true },
                            )
                          }}
                        />
                      </div>
                    </FormControl>
                    <FormDescription>Opcional — soma no valor pago</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </div>
        )}
      </div>

      {/* Seção 8: Observações */}
      <div>
        <FormField
          control={form.control}
          name="observacoes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Observações</FormLabel>
              <FormControl>
                <Textarea
                  placeholder="Observações adicionais"
                  rows={4}
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="text-xs text-gray-500">
        * Campos obrigatórios
      </div>
    </div>
  )
}
