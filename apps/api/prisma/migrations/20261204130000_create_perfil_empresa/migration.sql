CREATE TABLE IF NOT EXISTS common.perfis_empresa (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL UNIQUE REFERENCES common.organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  logo_url VARCHAR(2048), cor_primaria VARCHAR(7), cor_secundaria VARCHAR(7), dados JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE IF NOT EXISTS common.perfis_empresa_auditoria (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(), organization_id UUID NOT NULL REFERENCES common.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES common.users(id) ON DELETE CASCADE, created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  alteracoes JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS perfis_empresa_auditoria_org_data_idx ON common.perfis_empresa_auditoria(organization_id, created_at DESC);
