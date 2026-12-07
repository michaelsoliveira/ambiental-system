import type { FastifyInstance } from 'fastify'
import type { ZodTypeProvider } from 'fastify-type-provider-zod'
import { z } from 'zod'

import { auth } from '@/http/middlewares/auth'
import { BadRequestError } from '@/http/routes/_errors/bad-request-error'
import { UnauthorizedError } from '@/http/routes/_errors/unauthorized-error'
import { prisma } from '@/lib/prisma'
import { landingMediaStorageService } from '@/services/landing-media-storage.service'
import { getUserPermissions } from '@/utils/get-user-permissions'

// O perfil pode ser preenchido gradualmente; os campos cadastrais só são
// obrigatórios quando a organização decidir informá-los.
const optionalCompanyText = z.string().trim().min(2).or(z.literal(''))
const optionalCnpj = z.string().trim().min(14).or(z.literal(''))

const perfilSchema = z.object({
  logo_url: z.string().url().or(z.literal('')).optional(),
  imagem_capa_url: z.string().url().or(z.literal('')).optional(),
  logo_documentos_url: z.string().url().or(z.literal('')).optional(),
  cor_primaria: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  cor_secundaria: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  nome_exibicao: optionalCompanyText,
  razao_social: optionalCompanyText,
  nome_fantasia: optionalCompanyText,
  cnpj: optionalCnpj,
  inscricao_estadual: z.string().optional(),
  inscricao_municipal: z.string().optional(),
  natureza_juridica: z.string().optional(),
  cnae_principal: z.string().optional(),
  segmento_atuacao: z.string().optional(),
  porte_empresa: z.string().optional(),
  data_fundacao: z.string().optional(),
  descricao: z.string().optional(),
  cep: z.string().optional(),
  logradouro: z.string().optional(),
  numero: z.string().optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  cidade: z.string().optional(),
  estado: z.string().optional(),
  pais: z.string().optional(),
  filiais_unidades: z.string().optional(),
  email_institucional: z.string().email().or(z.literal('')).optional(),
  email_financeiro: z.string().email().or(z.literal('')).optional(),
  email_suporte: z.string().email().or(z.literal('')).optional(),
  telefone_comercial: z.string().optional(),
  whatsapp: z.string().optional(),
  site: z.string().url().or(z.literal('')).optional(),
  instagram: z.string().optional(),
  facebook: z.string().optional(),
  linkedin: z.string().optional(),
})

export async function perfilEmpresaRoutes(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().register(auth).post(
    '/organizations/:slug/perfil-empresa/imagens',
    {
      schema: {
        params: z.object({ slug: z.string() }),
        consumes: ['multipart/form-data'],
      },
    },
    async (request) => {
      const userId = await request.getCurrentUserId()
      const { organization, membership } = await request.getUserMembership(request.params.slug)
      const { cannot } = getUserPermissions(userId, membership.members_roles.map((item: any) => item.roles.name))
      if (cannot('update', 'Organization')) {
        throw new UnauthorizedError('Você não tem permissão para enviar imagens da empresa.')
      }

      const file = await request.file()
      if (!file) throw new BadRequestError('Nenhuma imagem foi enviada.')
      if (!file.mimetype.startsWith('image/')) throw new BadRequestError('Envie um arquivo de imagem válido.')

      const media = await landingMediaStorageService.upload({
        orgSlug: organization.slug,
        filename: `perfil-${file.filename}`,
        mimetype: file.mimetype,
        buffer: await file.toBuffer(),
      })
      return { url: media.url }
    },
  )

  app.withTypeProvider<ZodTypeProvider>().register(auth).get(
    '/organizations/:slug/perfil-empresa',
    { schema: { params: z.object({ slug: z.string() }) } },
    async (request) => {
      const { organization } = await request.getUserMembership(request.params.slug)
      const perfil = await prisma.perfilEmpresa.findUnique({ where: { organization_id: organization.id } })
      return { perfil: perfil ? { ...(perfil.dados as object), logo_url: perfil.logo_url, cor_primaria: perfil.cor_primaria, cor_secundaria: perfil.cor_secundaria } : null }
    },
  )

  app.withTypeProvider<ZodTypeProvider>().register(auth).put(
    '/organizations/:slug/perfil-empresa',
    { schema: { params: z.object({ slug: z.string() }), body: perfilSchema } },
    async (request) => {
      const userId = await request.getCurrentUserId()
      const { organization, membership } = await request.getUserMembership(request.params.slug)
      const { cannot } = getUserPermissions(userId, membership.members_roles.map((item: any) => item.roles.name))

      if (cannot('update', 'Organization')) {
        throw new UnauthorizedError('Você não tem permissão para atualizar o perfil da empresa.')
      }

      const { logo_url, cor_primaria, cor_secundaria, ...dados } = request.body
      const perfil = await prisma.perfilEmpresa.upsert({
        where: { organization_id: organization.id },
        create: { organization_id: organization.id, logo_url: logo_url || null, cor_primaria: cor_primaria || null, cor_secundaria: cor_secundaria || null, dados },
        update: { logo_url: logo_url || null, cor_primaria: cor_primaria || null, cor_secundaria: cor_secundaria || null, dados },
      })
      return { perfil }
    },
  )
}
