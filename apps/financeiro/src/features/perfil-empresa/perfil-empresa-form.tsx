'use client'

import { Building2, Eye, Loader2, Save, Upload } from 'lucide-react'
import { useParams } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/http/api-client'

type Perfil = Record<string, string | null | undefined>

const groups = [
  { title: 'Dados cadastrais', description: 'Informações oficiais da empresa.', fields: [['razao_social', 'Razão social *'], ['nome_fantasia', 'Nome fantasia *'], ['cnpj', 'CNPJ *'], ['inscricao_estadual', 'Inscrição estadual'], ['inscricao_municipal', 'Inscrição municipal'], ['natureza_juridica', 'Natureza jurídica'], ['cnae_principal', 'CNAE principal'], ['segmento_atuacao', 'Segmento de atuação'], ['porte_empresa', 'Porte da empresa'], ['data_fundacao', 'Data de fundação', 'date']] },
  { title: 'Endereço', description: 'O CEP permite o preenchimento automático na próxima etapa de integração.', fields: [['cep', 'CEP'], ['logradouro', 'Logradouro'], ['numero', 'Número'], ['complemento', 'Complemento'], ['bairro', 'Bairro'], ['cidade', 'Cidade'], ['estado', 'Estado'], ['pais', 'País']] },
  { title: 'Informações de contato', description: 'Canais institucionais e redes sociais.', fields: [['email_institucional', 'E-mail institucional', 'email'], ['email_financeiro', 'E-mail financeiro', 'email'], ['email_suporte', 'E-mail de suporte', 'email'], ['telefone_comercial', 'Telefone comercial', 'tel'], ['whatsapp', 'WhatsApp', 'tel'], ['site', 'Site institucional', 'url'], ['instagram', 'Instagram'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn']] },
] as const

export function PerfilEmpresaForm({ initialData }: { initialData: Perfil | null }) {
  const { slug } = useParams<{ slug: string }>()
  const [data, setData] = useState<Perfil>({ nome_exibicao: '', razao_social: '', nome_fantasia: '', cnpj: '', pais: 'Brasil', ...initialData })
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)
  const set = (name: string, value: string) => setData((current) => ({ ...current, [name]: value }))

  async function uploadImage(name: string, file?: File) {
    if (!file) return
    setUploading(name)
    try {
      const body = new FormData()
      body.append('file', file)
      const { url } = await api.post(`organizations/${slug}/perfil-empresa/imagens`, { body, timeout: 300_000 }).json<{ url: string }>()
      set(name, url)
      toast.success('Imagem enviada com sucesso.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível enviar a imagem.')
    } finally {
      setUploading(null)
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      await api.put(`organizations/${slug}/perfil-empresa`, { json: data })
      toast.success('Perfil da empresa salvo com sucesso.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar o perfil.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Building2 className="size-5" />Identidade visual</CardTitle>
          <CardDescription>Defina como a empresa será apresentada no sistema, documentos e relatórios.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <Field label="Nome de exibição *" name="nome_exibicao" value={data.nome_exibicao} onChange={set} />
          <ImageUploadField label="Logotipo" name="logo_url" url={data.logo_url} uploading={uploading === 'logo_url'} onChange={uploadImage} />
          <ImageUploadField label="Imagem de capa" name="imagem_capa_url" url={data.imagem_capa_url} uploading={uploading === 'imagem_capa_url'} onChange={uploadImage} />
          <ImageUploadField label="Logo para documentos e relatórios" name="logo_documentos_url" url={data.logo_documentos_url} uploading={uploading === 'logo_documentos_url'} onChange={uploadImage} />
          <Field label="Cor primária" name="cor_primaria" type="color" value={data.cor_primaria || '#2563eb'} onChange={set} />
          <Field label="Cor secundária" name="cor_secundaria" type="color" value={data.cor_secundaria || '#0f172a'} onChange={set} />
          <div className="md:col-span-2 overflow-hidden rounded-lg border">
            <div className="h-24 bg-cover bg-center" style={{ backgroundImage: data.imagem_capa_url ? `url(${data.imagem_capa_url})` : undefined, backgroundColor: data.cor_secundaria || '#0f172a' }} />
            <div className="flex items-center gap-3 p-4" style={{ borderLeft: `4px solid ${data.cor_primaria || '#2563eb'}` }}>
              {data.logo_url ? <img src={data.logo_url} alt="Logo da empresa" className="size-12 rounded object-contain" /> : <Building2 className="size-10 text-muted-foreground" />}
              <div><p className="font-semibold">{data.nome_exibicao || 'Nome da empresa'}</p><p className="text-sm text-muted-foreground">Pré-visualização da identidade visual</p></div>
              <Eye className="ml-auto size-5 text-muted-foreground" />
            </div>
          </div>
        </CardContent>
      </Card>

      {groups.map((group) => <Card key={group.title}>
        <CardHeader><CardTitle>{group.title}</CardTitle><CardDescription>{group.description}</CardDescription></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {group.fields.map(([name, label, type]) => <Field key={name} label={label} name={name} type={type} value={data[name]} onChange={set} />)}
          {group.title === 'Dados cadastrais' && <div className="md:col-span-2"><Label htmlFor="descricao">Descrição da empresa</Label><Textarea id="descricao" value={data.descricao || ''} onChange={(event) => set('descricao', event.target.value)} /></div>}
          {group.title === 'Endereço' && <div className="md:col-span-2"><Label htmlFor="filiais_unidades">Filiais e unidades</Label><Textarea id="filiais_unidades" placeholder="Informe filiais e unidades, uma por linha." value={data.filiais_unidades || ''} onChange={(event) => set('filiais_unidades', event.target.value)} /></div>}
        </CardContent>
      </Card>)}

      <div className="flex justify-end"><Button type="submit" disabled={saving || uploading !== null}><Save className="mr-2 size-4" />{saving ? 'Salvando...' : 'Salvar perfil'}</Button></div>
    </form>
  )
}

function Field({ label, name, type = 'text', value, onChange }: { label: string; name: string; type?: string; value: string | null | undefined; onChange: (name: string, value: string) => void }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} type={type} value={value || ''} onChange={(event) => onChange(name, event.target.value)} /></div>
}

function ImageUploadField({ label, name, url, uploading, onChange }: { label: string; name: string; url: string | null | undefined; uploading: boolean; onChange: (name: string, file?: File) => Promise<void> }) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><div className="flex items-center gap-3 rounded-md border p-2">{url ? <img src={url} alt={label} className="size-12 rounded object-cover" /> : <div className="grid size-12 place-items-center rounded bg-muted"><Upload className="size-4 text-muted-foreground" /></div>}<Input id={name} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" disabled={uploading} onChange={(event) => onChange(name, event.target.files?.[0])} />{uploading && <Loader2 className="size-4 shrink-0 animate-spin" />}</div></div>
}
