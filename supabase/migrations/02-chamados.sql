-- Suporte técnico (item 20)
create table chamados (
  id uuid primary key default gen_random_uuid(),
  numero bigserial,
  descricao text not null,
  prioridade text not null default 'normal',
  status text not null default 'aberto',
  aberto_por uuid references auth.users default auth.uid(),
  criado_em timestamptz not null default now()
);
alter table chamados enable row level security;
create policy chamados_proprios on chamados for select using (aberto_por = auth.uid() or meu_papel() = 'admin');
create policy chamados_abrir on chamados for insert with check (auth.uid() is not null);
create policy chamados_admin on chamados for update using (meu_papel() = 'admin');
