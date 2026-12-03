-- Portal do Visitante: autocadastro, consulta pública de voucher e transparência.
-- Também fecha as funções internas para o papel anônimo.

-- Chamada privilegiada: service role (webhook/edge) ou SQL Editor (sem SET ROLE)
create or replace function eh_servico() returns boolean
language sql stable as
$$ select coalesce(current_setting('role', true), 'none') in ('service_role', 'none') $$;

alter table vouchers add column if not exists origem text not null default 'interno';

-- Núcleo da emissão, sem checagem de permissão (só chamado por funções confiáveis)
create or replace function _emitir_voucher(p_visitantes uuid[], p_estab uuid, p_origem text default 'interno')
returns vouchers language plpgsql security definer set search_path = public as $$
declare vc vouchers; vid uuid; tx numeric; tot numeric := 0; ini date; fim date;
begin
  select min(chegada), max(saida) into ini, fim from visitantes where id = any(p_visitantes);
  insert into vouchers(estabelecimento_id, valido_de, valido_ate, origem)
  values (p_estab, ini, fim, p_origem) returning * into vc;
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

create or replace function emitir_voucher(p_visitantes uuid[], p_estab uuid default null)
returns vouchers language plpgsql security definer set search_path = public as $$
begin
  if not eh_servico() then
    if auth.uid() is null then raise exception 'sem permissão'; end if;
    if coalesce(meu_papel()::text, '') not in ('admin','secretaria') then
      p_estab := meu_estab();
      if p_estab is null or exists (select 1 from visitantes where id = any(p_visitantes) and estabelecimento_id is distinct from p_estab)
      then raise exception 'visitante de outro estabelecimento'; end if;
    end if;
  end if;
  return _emitir_voucher(p_visitantes, p_estab);
end $$;

create or replace function baixar_cobranca(p_cobranca uuid, p_gateway_id text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not eh_servico() and coalesce(meu_papel()::text, '') not in ('admin','secretaria') then
    raise exception 'sem permissão';
  end if;
  update cobrancas set status = 'paga', pago_em = now(), gateway_id = coalesce(p_gateway_id, gateway_id)
   where id = p_cobranca and status = 'pendente';
  update vouchers set status = 'pago'
   where id = (select voucher_id from cobrancas where id = p_cobranca) and status = 'pendente';
end $$;

revoke execute on function _emitir_voucher(uuid[], uuid, text) from public, anon, authenticated;
revoke execute on function emitir_voucher(uuid[], uuid) from public, anon;
revoke execute on function baixar_cobranca(uuid, text) from public, anon;
revoke execute on function cancelar_voucher(uuid, text) from public, anon;
revoke execute on function validar_voucher(text, uuid) from public, anon;
revoke execute on function calcular_taxa(uuid) from public, anon;

-- ===== Funções públicas =====
create or replace function estabelecimentos_publicos()
returns table(id uuid, nome text, tipo tipo_estab_t)
language sql stable security definer set search_path = public as
$$ select id, coalesce(nome_fantasia, razao_social), tipo from estabelecimentos where ativo order by 2 $$;

-- p: {estabelecimento_id, chegada, saida, visitantes: [{nome, documento, data_nascimento, cidade, uf, pais, email, telefone}]}
create or replace function autocadastro(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; ids uuid[] := '{}'; nid uuid; vc vouchers; est uuid; ch date; sa date;
begin
  est := nullif(p->>'estabelecimento_id', '')::uuid;
  ch := (p->>'chegada')::date; sa := (p->>'saida')::date;
  if ch is null or sa is null or sa < ch then raise exception 'Datas de chegada e saída inválidas'; end if;
  if ch < current_date - 1 or ch > current_date + 365 or sa > ch + 60 then raise exception 'Período fora do permitido'; end if;
  if jsonb_array_length(coalesce(p->'visitantes','[]')) not between 1 and 10 then raise exception 'Informe de 1 a 10 visitantes'; end if;
  if est is not null and not exists (select 1 from estabelecimentos where id = est and ativo) then raise exception 'Hospedagem inválida'; end if;
  for v in select * from jsonb_array_elements(p->'visitantes') loop
    if coalesce(trim(v->>'nome'), '') = '' then raise exception 'Nome obrigatório'; end if;
    insert into visitantes(nome, documento, data_nascimento, cidade, uf, pais, email, telefone, chegada, saida, estabelecimento_id, criado_por)
    values (trim(v->>'nome'), v->>'documento', nullif(v->>'data_nascimento','')::date, v->>'cidade', nullif(v->>'uf',''),
            coalesce(nullif(v->>'pais',''), 'Brasil'), v->>'email', v->>'telefone', ch, sa, est, null)
    returning id into nid;
    ids := ids || nid;
  end loop;
  vc := _emitir_voucher(ids, est, 'visitante');
  return jsonb_build_object('codigo', vc.codigo);
end $$;

create or replace function consultar_voucher(p_codigo text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'codigo', v.codigo, 'status', v.status, 'valido_de', v.valido_de, 'valido_ate', v.valido_ate,
    'valor_total', v.valor_total,
    'pessoas', (select count(*) from voucher_visitantes where voucher_id = v.id),
    'isentos', (select count(*) from voucher_visitantes where voucher_id = v.id and isento),
    'hospedagem', (select coalesce(nome_fantasia, razao_social) from estabelecimentos where id = v.estabelecimento_id),
    'cobranca', (select jsonb_build_object('status', c.status, 'pix', c.pix_copia_cola, 'link', c.link_pagamento, 'pago_em', c.pago_em)
                   from cobrancas c where c.voucher_id = v.id and c.status <> 'cancelada' order by c.criado_em desc limit 1))
  from vouchers v where v.codigo = upper(trim(p_codigo))
$$;

-- Transparência: só agregados, sem dados pessoais
create or replace function estatisticas_publicas()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'atualizado_em', now(),
    'visitantes_mes', (select coalesce(jsonb_agg(x order by x.mes), '[]') from (
        select to_char(date_trunc('month', chegada), 'YYYY-MM') mes, count(*) total
          from visitantes where chegada >= date_trunc('month', current_date) - interval '11 months' and chegada <= current_date
         group by 1) x),
    'arrecadacao_mes', (select coalesce(jsonb_agg(x order by x.mes), '[]') from (
        select to_char(date_trunc('month', pago_em), 'YYYY-MM') mes, sum(valor) total
          from cobrancas where status = 'paga' and pago_em >= date_trunc('month', current_date) - interval '11 months'
         group by 1) x),
    'procedencia_uf', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (
        select coalesce(uf, 'Exterior/NI') uf, count(*) total from visitantes
         where chegada >= current_date - 365 group by 1) x),
    'fluxo_atrativos', (select coalesce(jsonb_agg(x order by x.total desc), '[]') from (
        select t.nome atrativo, coalesce(sum(a.pessoas), 0) total from atrativos t
          left join acessos a on a.atrativo_id = t.id and a.resultado = 'liberado' and a.data_hora >= current_date - 30
         where t.ativo group by 1) x),
    'totais', jsonb_build_object(
        'visitantes_ano', (select count(*) from visitantes where chegada >= date_trunc('year', current_date) and chegada <= current_date),
        'arrecadacao_ano', (select coalesce(sum(valor), 0) from cobrancas where status = 'paga' and pago_em >= date_trunc('year', current_date)),
        'hospedagens', (select count(*) from estabelecimentos where ativo and tipo = 'hospedagem'),
        'operadoras', (select count(*) from estabelecimentos where ativo and tipo <> 'hospedagem')))
$$;

grant execute on function estabelecimentos_publicos() to anon, authenticated;
grant execute on function autocadastro(jsonb) to anon, authenticated;
grant execute on function consultar_voucher(text) to anon, authenticated;
grant execute on function estatisticas_publicas() to anon, authenticated;
