-- NEXO Turismo – schema v1 (Palmeiras/BA DE 059/2026, checklist Anexo IX com 20 itens)
-- Rodar no SQL Editor de um projeto Supabase NOVO.

create extension if not exists pgcrypto;

-- ===== Perfis (item 2) =====
create type papel_t as enum ('admin','secretaria','estabelecimento','fiscal');
create type tipo_estab_t as enum ('hospedagem','operadora','agencia');

create table estabelecimentos (                       -- itens 14 e 15
  id uuid primary key default gen_random_uuid(),
  tipo tipo_estab_t not null,
  razao_social text not null,
  nome_fantasia text,
  cnpj text unique,
  cadastur text,
  responsavel text, telefone text, email text, endereco text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text not null,
  papel papel_t not null default 'estabelecimento',
  estabelecimento_id uuid references estabelecimentos,
  ativo boolean not null default true
);

create table atrativos (                              -- item 17: pontos de controle
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  descricao text,
  capacidade_dia int,
  ativo boolean not null default true
);

-- ===== Taxa (item 10) – parametrizável até termos o texto da Lei 980/2025 =====
create table taxa_regras (
  id uuid primary key default gen_random_uuid(),
  vigencia_inicio date not null,
  vigencia_fim date,
  valor_por_pessoa numeric(10,2) not null,
  cobra_por_dia boolean not null default false,       -- true = valor × dias de permanência
  dias_maximos int,                                   -- teto de diárias cobradas
  idade_isencao_ate int default 11,                   -- isento até X anos
  idade_isencao_desde int default 60,                 -- isento a partir de X anos
  base_legal text default 'Lei Municipal nº 980/2025'
);

-- ===== Visitantes (itens 6, 7 e 16) =====
create table visitantes (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  documento text,
  data_nascimento date,
  cidade text, uf char(2), pais text default 'Brasil',
  telefone text, email text,
  chegada date not null,
  saida date not null check (saida >= chegada),
  estabelecimento_id uuid references estabelecimentos,
  criado_por uuid references auth.users default auth.uid(),
  criado_em timestamptz not null default now()
);

-- ===== Vouchers (itens 8, 9 e 16) =====
create type voucher_status_t as enum ('pendente','pago','utilizado','cancelado','isento');

create table vouchers (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null default upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
  estabelecimento_id uuid references estabelecimentos,
  valido_de date not null,
  valido_ate date not null,
  valor_total numeric(10,2) not null default 0,
  status voucher_status_t not null default 'pendente',
  motivo_cancelamento text,
  criado_por uuid references auth.users default auth.uid(),
  criado_em timestamptz not null default now()
);

create table voucher_visitantes (
  voucher_id uuid references vouchers on delete cascade,
  visitante_id uuid references visitantes on delete cascade,
  valor_taxa numeric(10,2) not null default 0,
  isento boolean not null default false,
  primary key (voucher_id, visitante_id)
);

-- ===== Cobrança e baixa (item 11) =====
create type cobranca_status_t as enum ('pendente','paga','cancelada','expirada');

create table cobrancas (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null references vouchers on delete cascade,
  valor numeric(10,2) not null,
  gateway text default 'asaas',
  gateway_id text,
  pix_copia_cola text,
  link_pagamento text,
  status cobranca_status_t not null default 'pendente',
  pago_em timestamptz,
  criado_em timestamptz not null default now()
);

-- ===== Controle de acesso (itens 17 e 18) =====
create table acessos (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid references vouchers,
  atrativo_id uuid not null references atrativos,
  codigo_lido text not null,
  pessoas int not null default 1,
  resultado text not null,             -- 'liberado' | 'negado: motivo'
  operador uuid references auth.users default auth.uid(),
  data_hora timestamptz not null default now()
);

-- ===== Auditoria (item 4) =====
create table auditoria (
  id bigserial primary key,
  tabela text, operacao text, registro_id text,
  usuario uuid default auth.uid(),
  dados_antes jsonb, dados_depois jsonb,
  quando timestamptz not null default now()
);

create or replace function fn_auditoria() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into auditoria(tabela, operacao, registro_id, dados_antes, dados_depois)
  values (tg_table_name, tg_op,
          coalesce((case when tg_op='DELETE' then old.id else new.id end)::text, ''),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$ declare t text;
begin
  foreach t in array array['estabelecimentos','perfis','atrativos','taxa_regras','visitantes','vouchers','cobrancas']
  loop execute format('create trigger trg_aud_%1$s after insert or update or delete on %1$s
                       for each row execute function fn_auditoria()', t);
  end loop;
end $$;

-- ===== Funções =====
create or replace function meu_papel() returns papel_t
language sql stable security definer set search_path = public as
$$ select papel from perfis where id = auth.uid() and ativo $$;

create or replace function meu_estab() returns uuid
language sql stable security definer set search_path = public as
$$ select estabelecimento_id from perfis where id = auth.uid() $$;

-- Taxa de um visitante (item 10)
create or replace function calcular_taxa(p_visitante uuid) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v visitantes; r taxa_regras; idade int; dias int;
begin
  select * into v from visitantes where id = p_visitante;
  select * into r from taxa_regras
   where vigencia_inicio <= v.chegada and (vigencia_fim is null or vigencia_fim >= v.chegada)
   order by vigencia_inicio desc limit 1;
  if r.id is null then return 0; end if;
  if v.data_nascimento is not null then
    idade := date_part('year', age(v.chegada, v.data_nascimento));
    if idade <= r.idade_isencao_ate or idade >= r.idade_isencao_desde then return 0; end if;
  end if;
  dias := greatest(v.saida - v.chegada, 1);
  if r.dias_maximos is not null then dias := least(dias, r.dias_maximos); end if;
  return case when r.cobra_por_dia then r.valor_por_pessoa * dias else r.valor_por_pessoa end;
end $$;

-- Emite voucher para um grupo de visitantes (item 8)
create or replace function emitir_voucher(p_visitantes uuid[], p_estab uuid default null)
returns vouchers language plpgsql security definer set search_path = public as $$
declare vc vouchers; vid uuid; tx numeric; tot numeric := 0; ini date; fim date;
begin
  if auth.uid() is not null and meu_papel() not in ('admin','secretaria') then
    p_estab := meu_estab();
    if exists (select 1 from visitantes where id = any(p_visitantes) and estabelecimento_id is distinct from p_estab)
    then raise exception 'visitante de outro estabelecimento'; end if;
  end if;
  select min(chegada), max(saida) into ini, fim from visitantes where id = any(p_visitantes);
  insert into vouchers(estabelecimento_id, valido_de, valido_ate)
  values (coalesce(p_estab, meu_estab()), ini, fim) returning * into vc;
  foreach vid in array p_visitantes loop
    tx := calcular_taxa(vid);
    insert into voucher_visitantes values (vc.id, vid, tx, tx = 0);
    tot := tot + tx;
  end loop;
  update vouchers set valor_total = tot, status = (case when tot = 0 then 'isento' else 'pendente' end)::voucher_status_t
   where id = vc.id returning * into vc;
  if tot > 0 then insert into cobrancas(voucher_id, valor) values (vc.id, tot); end if;
  return vc;
end $$;

-- Baixa de pagamento (item 11) – chamada pelo webhook do gateway (n8n/edge) ou manualmente pelo admin
create or replace function baixar_cobranca(p_cobranca uuid, p_gateway_id text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() nulo = service role (webhook do gateway)
  if auth.uid() is not null and meu_papel() not in ('admin','secretaria') then raise exception 'sem permissão'; end if;
  update cobrancas set status = 'paga', pago_em = now(), gateway_id = coalesce(p_gateway_id, gateway_id)
   where id = p_cobranca and status = 'pendente';
  update vouchers set status = 'pago'
   where id = (select voucher_id from cobrancas where id = p_cobranca) and status = 'pendente';
end $$;

-- Validação no ponto de controle (itens 9 e 17)
create or replace function validar_voucher(p_codigo text, p_atrativo uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare vc vouchers; res text; n int;
begin
  if meu_papel() not in ('admin','secretaria','fiscal') then raise exception 'sem permissão'; end if;
  select * into vc from vouchers where codigo = upper(trim(p_codigo));
  if vc.id is null then res := 'negado: voucher inexistente';
  elsif vc.status = 'cancelado' then res := 'negado: voucher cancelado';
  elsif vc.status = 'pendente' then res := 'negado: taxa não paga';
  elsif current_date not between vc.valido_de and vc.valido_ate then res := 'negado: fora da validade';
  else res := 'liberado';
  end if;
  select count(*) into n from voucher_visitantes where voucher_id = vc.id;
  insert into acessos(voucher_id, atrativo_id, codigo_lido, pessoas, resultado)
  values (vc.id, p_atrativo, p_codigo, coalesce(n,0), res);
  return jsonb_build_object('resultado', res, 'pessoas', n, 'codigo', vc.codigo,
                            'valido_ate', vc.valido_ate, 'status', vc.status);
end $$;

create or replace function cancelar_voucher(p_voucher uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() not in ('admin','secretaria') and
     (select estabelecimento_id from vouchers where id = p_voucher) is distinct from meu_estab()
  then raise exception 'sem permissão'; end if;
  update vouchers set status = 'cancelado', motivo_cancelamento = p_motivo where id = p_voucher;
  update cobrancas set status = 'cancelada' where voucher_id = p_voucher and status = 'pendente';
end $$;

-- ===== Relatórios (itens 12, 13, 18 e 19) =====
create or replace view vw_arrecadacao as
select c.pago_em::date as dia, v.estabelecimento_id, e.nome_fantasia, e.tipo,
       count(*) as cobrancas, sum(c.valor) as valor
  from cobrancas c join vouchers v on v.id = c.voucher_id
  left join estabelecimentos e on e.id = v.estabelecimento_id
 where c.status = 'paga'
 group by 1,2,3,4;

create or replace view vw_fluxo as
select a.data_hora::date as dia, a.atrativo_id, t.nome as atrativo,
       count(*) filter (where a.resultado = 'liberado') as entradas,
       sum(a.pessoas) filter (where a.resultado = 'liberado') as pessoas,
       count(*) filter (where a.resultado <> 'liberado') as negados
  from acessos a join atrativos t on t.id = a.atrativo_id
 group by 1,2,3;

create or replace view vw_procedencia as
select uf, cidade, pais, count(*) as visitantes, chegada
  from visitantes group by uf, cidade, pais, chegada;

alter view vw_arrecadacao set (security_invoker = on);
alter view vw_fluxo set (security_invoker = on);
alter view vw_procedencia set (security_invoker = on);

-- ===== RLS =====
alter table estabelecimentos enable row level security;
alter table perfis enable row level security;
alter table atrativos enable row level security;
alter table taxa_regras enable row level security;
alter table visitantes enable row level security;
alter table vouchers enable row level security;
alter table voucher_visitantes enable row level security;
alter table cobrancas enable row level security;
alter table acessos enable row level security;
alter table auditoria enable row level security;

-- Gestão (admin/secretaria) vê e altera tudo
do $$ declare t text;
begin
  foreach t in array array['estabelecimentos','perfis','atrativos','taxa_regras','visitantes','vouchers','voucher_visitantes','cobrancas','acessos']
  loop execute format('create policy gestao_%1$s on %1$s for all using (meu_papel() in (''admin'',''secretaria'')) with check (meu_papel() in (''admin'',''secretaria''))', t);
  end loop;
end $$;
create policy gestao_auditoria on auditoria for select using (meu_papel() = 'admin');

-- Leitura geral para logados
create policy le_atrativos on atrativos for select using (auth.uid() is not null);
create policy le_taxa on taxa_regras for select using (auth.uid() is not null);
create policy le_proprio_perfil on perfis for select using (id = auth.uid());
create policy le_proprio_estab on estabelecimentos for select using (id = meu_estab());

-- Estabelecimento (hospedagem/operadora) só vê o que é seu
create policy estab_visitantes on visitantes for all
  using (estabelecimento_id = meu_estab()) with check (estabelecimento_id = meu_estab());
create policy estab_vouchers on vouchers for select using (estabelecimento_id = meu_estab());
create policy estab_vv on voucher_visitantes for select
  using (exists (select 1 from vouchers v where v.id = voucher_id and v.estabelecimento_id = meu_estab()));
create policy estab_cobrancas on cobrancas for select
  using (exists (select 1 from vouchers v where v.id = voucher_id and v.estabelecimento_id = meu_estab()));

-- Fiscal do ponto de controle: vê os acessos (registra via validar_voucher)
create policy fiscal_acessos on acessos for select using (meu_papel() = 'fiscal');

-- Novo usuário ganha perfil automaticamente
create or replace function fn_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis(id, nome) values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.email));
  return new;
end $$;
create trigger trg_novo_usuario after insert on auth.users
for each row execute function fn_novo_usuario();
