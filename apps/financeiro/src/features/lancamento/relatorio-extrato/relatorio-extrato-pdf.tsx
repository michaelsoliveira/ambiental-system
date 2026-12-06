'use client'

import { BlobProvider, Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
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

type RelatorioData = RelatorioExtratoData

interface RelatorioExtratoPDFProps {
  data: RelatorioData
  mostrarSaldoAnterior?: boolean
  periodoLabel?: string
  filtrosAplicados?: string[]
}

const BORDA = '#D9E5D0'

const styles = StyleSheet.create({
  page: { paddingTop: 28, paddingBottom: 46, paddingHorizontal: 28, fontSize: 8, fontFamily: 'Helvetica', color: '#1F2937' },
  // Cabeçalho com a identidade visual da Ambiental
  header: { flexDirection: 'row', alignItems: 'center', paddingBottom: 10, marginBottom: 12, borderBottomWidth: 2, borderBottomColor: MARCA.verde, borderBottomStyle: 'solid' },
  logo: { width: 118, height: 54, objectFit: 'contain' },
  headerTexto: { flex: 1, alignItems: 'flex-end' },
  title: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: MARCA.verdeEscuro },
  subtitle: { fontSize: 7.5, color: MARCA.cinza, marginTop: 2, textAlign: 'right' },
  // Cards de resumo
  cards: { flexDirection: 'row', marginBottom: 10 },
  card: { flex: 1, borderWidth: 1, borderColor: BORDA, borderStyle: 'solid', borderRadius: 4, padding: 7, marginRight: 6 },
  cardUltimo: { marginRight: 0 },
  cardLabel: { fontSize: 6.5, color: MARCA.cinza, textTransform: 'uppercase' },
  cardValor: { fontSize: 11, fontFamily: 'Helvetica-Bold', marginTop: 2 },
  cardDetalhe: { fontSize: 6.5, color: MARCA.cinza, marginTop: 2 },
  secao: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: '#FFFFFF', backgroundColor: MARCA.verde, paddingVertical: 4, paddingHorizontal: 6, marginTop: 6, marginBottom: 4 },
  // Tabela
  tableHeader: { flexDirection: 'row', backgroundColor: MARCA.verdeClaro, paddingVertical: 5, paddingHorizontal: 3, borderBottomWidth: 1, borderBottomColor: MARCA.verde, borderBottomStyle: 'solid' },
  th: { fontSize: 6.5, fontFamily: 'Helvetica-Bold', color: MARCA.verdeEscuro, width: '100%' },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingHorizontal: 3, borderBottomWidth: 0.5, borderBottomColor: BORDA, borderBottomStyle: 'solid' },
  zebra: { backgroundColor: '#FAFCF8' },
  td: { fontSize: 6.8, width: '100%' },
  tdSub: { fontSize: 5.8, color: MARCA.cinza, width: '100%', marginTop: 1 },
  // colunas (somam 100%)
  colData: { width: '7.5%', paddingRight: 3 },
  colVenc: { width: '7.5%', paddingRight: 3 },
  colPgto: { width: '7.5%', paddingRight: 3 },
  colCodigo: { width: '8%', paddingRight: 3 },
  colClassif: { width: '12%', paddingRight: 3 },
  colPessoa: { width: '12%', paddingRight: 3 },
  colDesc: { width: '21.5%', paddingRight: 3 },
  colParc: { width: '8%', paddingRight: 3 },
  colValor: { width: '8%', paddingRight: 3 },
  colSaldo: { width: '8%' },
  right: { textAlign: 'right' },
  center: { textAlign: 'center' },
  receita: { color: '#15803D' },
  despesa: { color: '#B91C1C' },
  vencido: { color: '#B91C1C', fontFamily: 'Helvetica-Bold' },
  // Relação receitas x despesas por classificação
  relRow: { flexDirection: 'row', paddingVertical: 3, paddingHorizontal: 3, borderBottomWidth: 0.5, borderBottomColor: BORDA, borderBottomStyle: 'solid' },
  relCat: { width: '46%', fontSize: 7 },
  relNum: { width: '18%', fontSize: 7, textAlign: 'right' },
  footer: { position: 'absolute', bottom: 18, left: 28, right: 28, flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: MARCA.verde, borderTopStyle: 'solid', paddingTop: 5, fontSize: 6.5, color: MARCA.cinza },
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
    <Document title="Relatório de Extrato — Ambiental" author={MARCA.nome}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header} fixed>
          <Image src={logoSrc} style={styles.logo} />
          <View style={styles.headerTexto}>
            <Text style={styles.title}>Relatório de Extrato</Text>
            {periodoLabel ? <Text style={styles.subtitle}>Período: {periodoLabel}</Text> : null}
            {filtrosAplicados && filtrosAplicados.length > 0 ? (
              <Text style={styles.subtitle}>Filtros: {filtrosAplicados.join(' · ')}</Text>
            ) : null}
            <Text style={styles.subtitle}>Gerado em: {geradoEm}</Text>
          </View>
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

        {parcelados.length > 0 && (
          <View wrap={false}>
            <Text style={[styles.secao, { marginTop: 12 }]}>Parcelamentos no período</Text>
            {parcelados.map((l) => (
              <View key={`p-${l.id}`} style={styles.relRow}>
                <Text style={styles.relCat}>{l.descricao}</Text>
                <Text style={styles.relNum}>{rotuloParcela(l.parcelamento)}</Text>
                <Text style={[styles.relNum, { width: '36%' }]}>{resumoParcelas(l.parcelamento)}</Text>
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
