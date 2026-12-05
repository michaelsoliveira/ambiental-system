import { Heading } from '@/components/ui/heading'
import { Separator } from '@/components/ui/separator'
import { PerfilEmpresaForm } from '@/features/perfil-empresa/perfil-empresa-form'
import { api } from '@/http/api-client'

export default async function PerfilEmpresaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { perfil } = await api.get(`organizations/${slug}/perfil-empresa`).json<{ perfil: Record<string, string | null> | null }>()
  return <div className="space-y-6 p-6"><Heading title="Perfil da empresa" description="Gerencie identidade visual, dados cadastrais, endereço e canais de contato." /><Separator /><PerfilEmpresaForm initialData={perfil} /></div>
}
