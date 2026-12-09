'use client'

import { BlobProvider,Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { FileText } from 'lucide-react'
import { useCallback, useEffect, useRef,useState } from 'react'
import React from 'react'

import { Button } from '@/components/ui/button'
import { formatCurrency, formatDate } from '@/lib/export-utils'

import {
  MARCA,
  type RelatorioExtratoData,
  resumirReceitasDespesas,
  resumoParcelas,
  rotuloParcela,
  situacao,
} from './relatorio-extrato-utils'

/**
 * react-pdf não faz overflow-wrap em sequências longas sem espaço; o texto
 * “vaza” para a coluna ao lado. Quebramos em linhas de N caracteres.
 */
function hardWrapForPdf(value: string, maxChars: number): string {
  const s = String(value ?? '')
  if (s.length <= maxChars) return s
  const lines: string[] = []
  for (let i = 0; i < s.length; i += maxChars) {
    lines.push(s.slice(i, i + maxChars))
  }
  return lines.join('\n')
}

interface RelatorioData {
  lancamentos: Array<{
    id: string
    numero: string
    tipo: 'RECEITA' | 'DESPESA' | 'TRANSFERENCIA'
    data: string
    created_at: string
    data_vencimento: string | null
    data_pagamento: string | null
    descricao: string
    valor: number
    categoria?: { nome: string } | null
    parceiro_nome?: string | null
  }>
  saldo_anterior: number
  saldo_final: number
}

interface RelatorioExtratoPDFProps {
  data: RelatorioData
  mostrarSaldoAnterior?: boolean
  periodoLabel?: string
  filtrosAplicados?: string[]
  empresa?: { nome: string; logoUrl: string | null }
}

const BORDA = '#D9E5D0'

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 10,
    fontFamily: 'Helvetica',
  },
  header: {
    marginBottom: 20,
    borderBottomWidth: 2,
    borderBottomColor: '#000',
    borderBottomStyle: 'solid',
    paddingBottom: 10,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  logo: {
    width: 36,
    height: 36,
    objectFit: 'contain',
    marginRight: 8,
  },
  companyName: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 8,
    color: '#666',
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
    padding: 10,
    backgroundColor: '#f5f5f5',
  },
  summaryItem: {
    fontSize: 10,
  },
  summaryLabel: {
    fontSize: 8,
    color: '#666',
    marginBottom: 2,
  },
  table: {
    marginTop: 10,
    width: '100%',
  },
  tableHeader: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'flex-start',
    backgroundColor: '#e5e5e5',
    paddingVertical: 8,
    paddingHorizontal: 4,
    fontWeight: 'bold',
    fontSize: 7,
  },
  tableRow: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#ddd',
    borderBottomStyle: 'solid',
    fontSize: 7,
  },
  /** Larguras fixas (% da linha) evitam sobreposição de colunas no react-pdf */
  colData: { width: '10%', paddingRight: 4, minWidth: 0 },
  colCodigo: { width: '13%', paddingRight: 4, minWidth: 0 },
  colClassif: { width: '14%', paddingRight: 4, minWidth: 0 },
  colPessoa: { width: '14%', paddingRight: 4, minWidth: 0 },
  colDesc: { width: '25%', paddingRight: 4, minWidth: 0 },
  colValor: { width: '12%', paddingRight: 4, minWidth: 0 },
  colSaldo: { width: '12%', paddingLeft: 2, minWidth: 0 },
  textRight: {
    textAlign: 'right',
  },
  textCenter: {
    textAlign: 'center',
  },
  cellText: {
    fontSize: 7,
    /** obrigatório para o motor de texto respeitar a largura da coluna */
    width: '100%',
  },
  footer: {
    marginTop: 20,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#000',
    borderTopStyle: 'solid',
    textAlign: 'center',
    fontSize: 8,
    color: '#666',
  },
  saldoAnteriorRow: {
    backgroundColor: '#f9f9f9',
    fontWeight: 'bold',
  },
})

function Cell({ style, children, sub, textStyle }: { style: any; children: React.ReactNode; sub?: string | null; textStyle?: any }) {
  return (
    <View style={style}>
      <Text style={[styles.td, textStyle]} wrap>{children}</Text>
      {sub ? <Text style={styles.tdSub}>{sub}</Text> : null}
    </View>
  )
}

function PDFDocument({
  data,
  mostrarSaldoAnterior = true,
  periodoLabel,
  filtrosAplicados,
  empresa,
}: RelatorioExtratoPDFProps) {
  let saldoAtual = mostrarSaldoAnterior ? data.saldo_anterior : 0
  const saldoFinalExibido = mostrarSaldoAnterior
    ? data.saldo_final
    : data.saldo_final - data.saldo_anterior
  const resumo = resumirReceitasDespesas(data.lancamentos)
  const logoSrc = typeof window !== 'undefined' ? `${window.location.origin}${MARCA.logo}` : MARCA.logo
  const geradoEm = `${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')}`
  const parcelados = data.lancamentos.filter((l) => l.parcelamento && l.parcelamento.total > 1)

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.brand}>
            {empresa?.logoUrl && <Image src={empresa.logoUrl} style={styles.logo} />}
            <Text style={styles.companyName}>{empresa?.nome || 'Ambiental System'}</Text>
          </View>
          <Text style={styles.title}>Relatório de Extrato</Text>
          <Text style={styles.subtitle}>
            Gerado em: {new Date().toLocaleDateString('pt-BR')} às{' '}
            {new Date().toLocaleTimeString('pt-BR')}
          </Text>
          {periodoLabel && <Text style={styles.subtitle}>Período: {periodoLabel}</Text>}
          {filtrosAplicados && filtrosAplicados.length > 0 && (
            <Text style={styles.subtitle}>Filtros: {filtrosAplicados.join(' · ')}</Text>
          )}
        </View>

        {/* Relação de receitas e despesas */}
        <View style={styles.cards}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Receitas</Text>
            <Text style={[styles.cardValor, styles.receita]}>{formatCurrency(resumo.receitas)}</Text>
            <Text style={styles.cardDetalhe}>Recebido {formatCurrency(resumo.receitasPagas)} · a receber {formatCurrency(resumo.receitasAbertas)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Despesas</Text>
            <Text style={[styles.cardValor, styles.despesa]}>{formatCurrency(resumo.despesas)}</Text>
            <Text style={styles.cardDetalhe}>Pago {formatCurrency(resumo.despesasPagas)} · a pagar {formatCurrency(resumo.despesasAbertas)}</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Resultado (receitas − despesas)</Text>
            <Text style={[styles.cardValor, resumo.resultado >= 0 ? styles.receita : styles.despesa]}>{formatCurrency(resumo.resultado)}</Text>
          </View>
          {mostrarSaldoAnterior ? (
            <View style={styles.card}>
              <Text style={styles.cardLabel}>Saldo anterior</Text>
              <Text style={styles.cardValor}>{formatCurrency(data.saldo_anterior)}</Text>
            </View>
          ) : null}
          <View style={[styles.card, styles.cardUltimo]}>
            <Text style={styles.cardLabel}>Saldo final</Text>
            <Text style={styles.cardValor}>{formatCurrency(saldoFinalExibido)}</Text>
          </View>
        </View>

        <Text style={styles.secao}>Lançamentos</Text>
        <View style={styles.tableHeader} fixed>
          <View style={styles.colData}><Text style={[styles.th, styles.center]}>Data</Text></View>
          <View style={styles.colVenc}><Text style={[styles.th, styles.center]}>Vencimento</Text></View>
          <View style={styles.colPgto}><Text style={[styles.th, styles.center]}>Pagamento</Text></View>
          <View style={styles.colCodigo}><Text style={[styles.th, styles.center]}>Código</Text></View>
          <View style={styles.colClassif}><Text style={styles.th}>Classificação</Text></View>
          <View style={styles.colPessoa}><Text style={styles.th}>Pessoa</Text></View>
          <View style={styles.colDesc}><Text style={styles.th}>Descrição</Text></View>
          <View style={styles.colParc}><Text style={[styles.th, styles.center]}>Parcela</Text></View>
          <View style={styles.colValor}><Text style={[styles.th, styles.right]}>Valor</Text></View>
          <View style={styles.colSaldo}><Text style={[styles.th, styles.right]}>Saldo</Text></View>
        </View>

        {mostrarSaldoAnterior && (
          <View style={[styles.tableRow, { backgroundColor: MARCA.verdeClaro }]}>
            <View style={{ width: '84%' }}><Text style={[styles.td, { fontFamily: 'Helvetica-Bold' }]}>Saldo anterior</Text></View>
            <View style={{ width: '16%' }}><Text style={[styles.td, styles.right, { fontFamily: 'Helvetica-Bold' }]}>{formatCurrency(data.saldo_anterior)}</Text></View>
          </View>
        )}

        {data.lancamentos.map((lanc, i) => {
          if (lanc.tipo === 'RECEITA') saldoAtual += lanc.valor
          else if (lanc.tipo === 'DESPESA') saldoAtual -= lanc.valor
          const sit = situacao(lanc)
          return (
            <View key={lanc.id} style={[styles.tableRow, i % 2 ? styles.zebra : {}]} wrap={false}>
              <Cell style={styles.colData} textStyle={styles.center}>{formatDate(lanc.data)}</Cell>
              <Cell style={styles.colVenc} textStyle={[styles.center, sit === 'VENCIDO' ? styles.vencido : {}]}
                sub={sit === 'VENCIDO' ? 'vencido' : null}>
                {lanc.data_vencimento ? formatDate(lanc.data_vencimento) : '—'}
              </Cell>
              <Cell style={styles.colPgto} textStyle={styles.center} sub={sit !== 'PAGO' && sit !== 'CANCELADO' ? 'em aberto' : null}>
                {lanc.data_pagamento ? formatDate(lanc.data_pagamento) : '—'}
              </Cell>
              <Cell style={styles.colCodigo} textStyle={styles.center}>{hardWrapForPdf(lanc.numero, 10)}</Cell>
              <Cell style={styles.colClassif}>{lanc.categoria?.nome || '—'}</Cell>
              <Cell style={styles.colPessoa}>{lanc.parceiro_nome || '—'}</Cell>
              <Cell style={styles.colDesc}>{lanc.descricao}</Cell>
              <Cell style={styles.colParc} textStyle={styles.center} sub={resumoParcelas(lanc.parcelamento)}>
                {rotuloParcela(lanc.parcelamento) ?? '—'}
              </Cell>
              <Cell style={styles.colValor} textStyle={[styles.right, lanc.tipo === 'DESPESA' ? styles.despesa : lanc.tipo === 'RECEITA' ? styles.receita : {}]}>
                {lanc.tipo === 'DESPESA' ? '-' : lanc.tipo === 'RECEITA' ? '+' : ''}
                {formatCurrency(Math.abs(lanc.valor))}
              </Cell>
              <Cell style={styles.colSaldo} textStyle={styles.right}>{formatCurrency(saldoAtual)}</Cell>
            </View>
          )
        })}

        {resumo.porCategoria.length > 0 && (
          <View wrap={false}>
            <Text style={[styles.secao, { marginTop: 12 }]}>Relação de receitas e despesas por classificação</Text>
            <View style={[styles.relRow, { backgroundColor: MARCA.verdeClaro }]}>
              <Text style={[styles.relCat, { fontFamily: 'Helvetica-Bold' }]}>Classificação</Text>
              <Text style={[styles.relNum, { fontFamily: 'Helvetica-Bold' }]}>Receitas</Text>
              <Text style={[styles.relNum, { fontFamily: 'Helvetica-Bold' }]}>Despesas</Text>
              <Text style={[styles.relNum, { fontFamily: 'Helvetica-Bold' }]}>Resultado</Text>
            </View>
            {resumo.porCategoria.map((c) => (
              <View key={c.categoria} style={styles.relRow}>
                <Text style={styles.relCat}>{c.categoria}</Text>
                <Text style={[styles.relNum, styles.receita]}>{c.receitas ? formatCurrency(c.receitas) : '—'}</Text>
                <Text style={[styles.relNum, styles.despesa]}>{c.despesas ? formatCurrency(c.despesas) : '—'}</Text>
                <Text style={styles.relNum}>{formatCurrency(c.receitas - c.despesas)}</Text>
              </View>
            ))}
            <View style={[styles.relRow, { backgroundColor: MARCA.verdeClaro }]}>
              <Text style={[styles.relCat, { fontFamily: 'Helvetica-Bold' }]}>Total</Text>
              <Text style={[styles.relNum, styles.receita, { fontFamily: 'Helvetica-Bold' }]}>{formatCurrency(resumo.receitas)}</Text>
              <Text style={[styles.relNum, styles.despesa, { fontFamily: 'Helvetica-Bold' }]}>{formatCurrency(resumo.despesas)}</Text>
              <Text style={[styles.relNum, { fontFamily: 'Helvetica-Bold' }]}>{formatCurrency(resumo.resultado)}</Text>
            </View>
          </View>
        )}

            return (
              <View key={lanc.id} style={styles.tableRow}>
                <View style={styles.colData}>
                  <Text style={[styles.cellText, styles.textCenter]} wrap>
                    {`Lanç.: ${formatDate(lanc.data)}\nCriação: ${formatDate(lanc.created_at)}\nPagamento: ${lanc.data_pagamento ? formatDate(lanc.data_pagamento) : '---'}\nVencimento: ${lanc.data_vencimento ? formatDate(lanc.data_vencimento) : '---'}`}
                  </Text>
                </View>
                <View style={styles.colCodigo}>
                  <Text style={[styles.cellText, styles.textCenter]} wrap>
                    {hardWrapForPdf(lanc.numero, 12)}
                  </Text>
                </View>
                <View style={styles.colClassif}>
                  <Text style={styles.cellText} wrap>
                    {lanc.categoria?.nome || '---'}
                  </Text>
                </View>
                <View style={styles.colPessoa}>
                  <Text style={styles.cellText} wrap>
                    {lanc.parceiro_nome || '---'}
                  </Text>
                </View>
                <View style={styles.colDesc}>
                  <Text style={styles.cellText} wrap>
                    {lanc.descricao}
                  </Text>
                </View>
                <View style={styles.colValor}>
                  <Text style={[styles.cellText, styles.textRight]} wrap>
                    {lanc.tipo === 'DESPESA' ? '-' : '+'}
                    {formatCurrency(Math.abs(lanc.valor))}
                  </Text>
                </View>
                <View style={styles.colSaldo}>
                  <Text style={[styles.cellText, styles.textRight]} wrap>
                    {formatCurrency(saldoAtual)}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.footer} fixed>
          <Text>{MARCA.nome} · {MARCA.slogan}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  )
}


function PDFDownloadButton({ 
  url, 
  loading, 
  error, 
  onReset 
}: { 
  url: string | null
  loading: boolean
  error: Error | null
  onReset: () => void
}) {
  const downloadedRef = useRef(false)

  useEffect(() => {
    if (url && !downloadedRef.current) {
      downloadedRef.current = true
      const link = document.createElement('a')
      link.href = url
      link.download = `extrato-${new Date().toISOString().split('T')[0]}.pdf`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => {
        onReset()
        downloadedRef.current = false
      }, 100)
    }
  }, [url, onReset])

  if (loading) {
    return (
      <Button type="button" variant="outline" disabled>
        <FileText className="h-4 w-4 mr-2" />
        Gerando...
      </Button>
    )
  }

  if (error) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={onReset}
      >
        <FileText className="h-4 w-4 mr-2" />
        Erro ao gerar
      </Button>
    )
  }

  return (
    <Button type="button" variant="outline" disabled>
      <FileText className="h-4 w-4 mr-2" />
      Preparando download...
    </Button>
  )
}

export function RelatorioExtratoPDF({
  data,
  mostrarSaldoAnterior = true,
  periodoLabel,
  filtrosAplicados,
  empresa,
}: RelatorioExtratoPDFProps) {
  const [shouldGenerate, setShouldGenerate] = useState(false)

  const handleGeneratePDF = useCallback(() => {
    setShouldGenerate(true)
  }, [])

  const handleReset = useCallback(() => {
    setShouldGenerate(false)
  }, [])

  if (!shouldGenerate) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={handleGeneratePDF}
      >
        <FileText className="h-4 w-4 mr-2" />
        Exportar PDF
      </Button>
    )
  }

  return (
    <BlobProvider
      document={
        <PDFDocument
          data={data}
          mostrarSaldoAnterior={mostrarSaldoAnterior}
          periodoLabel={periodoLabel}
          filtrosAplicados={filtrosAplicados}
          empresa={empresa}
        />
      }
    >
      {({ blob, url, loading, error }) => (
        <PDFDownloadButton
          url={url}
          loading={loading}
          error={error}
          onReset={handleReset}
        />
      )}
    </BlobProvider>
  )
}
