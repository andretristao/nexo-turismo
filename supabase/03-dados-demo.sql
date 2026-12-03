-- Dados de DEMONSTRAÇÃO (fictícios). Rodar depois de 01 e 02. Valor da taxa é provisório até termos a Lei 980/2025.
insert into taxa_regras(vigencia_inicio, valor_por_pessoa, cobra_por_dia, dias_maximos, idade_isencao_ate, idade_isencao_desde)
values ('2026-01-01', 10.00, false, null, 11, 60);

insert into atrativos(nome, descricao, capacidade_dia) values
 ('Portal do Vale do Capão', 'Ponto de controle de entrada do distrito de Caeté-Açu', 2000),
 ('Morro do Pai Inácio', 'Mirante e trilha de acesso', 800),
 ('Cachoeira da Fumaça (por cima)', 'Trilha a partir do Vale do Capão', 400),
 ('Cachoeira do Riachinho', 'Poço e cachoeira', 300);

insert into estabelecimentos(tipo, razao_social, nome_fantasia, cnpj, telefone, email) values
 ('hospedagem', 'Pousada Serra Azul Ltda', 'Pousada Serra Azul', '11.111.111/0001-11', '(75) 99999-0001', 'contato@serraazul.demo'),
 ('hospedagem', 'Camping Capão Verde ME', 'Camping Capão Verde', '22.222.222/0001-22', '(75) 99999-0002', 'contato@capaoverde.demo'),
 ('hospedagem', 'Hostel Caeté-Açu Ltda', 'Hostel Caeté-Açu', '33.333.333/0001-33', '(75) 99999-0003', 'contato@hostelcaete.demo'),
 ('operadora', 'Chapada Trilhas Turismo Ltda', 'Chapada Trilhas', '44.444.444/0001-44', '(75) 99999-0004', 'contato@chapadatrilhas.demo'),
 ('agencia', 'Rota Diamantina Viagens Ltda', 'Rota Diamantina', '55.555.555/0001-55', '(71) 99999-0005', 'contato@rotadiamantina.demo');

-- 90 visitantes nos últimos 30 dias + próximos 5
insert into visitantes(nome, documento, data_nascimento, cidade, uf, chegada, saida, estabelecimento_id)
select (array['Ana','Bruno','Carla','Diego','Elisa','Fábio','Gabriela','Heitor','Isabela','João','Larissa','Marcos','Natália','Otávio','Paula','Rafael'])[1 + i % 16]
       || ' ' || (array['Souza','Lima','Santos','Oliveira','Pereira','Costa','Almeida','Ribeiro'])[1 + (i * 7) % 8],
       lpad((i * 7919 % 99999999)::text, 8, '0'),
       date '1960-01-01' + (i * 211 % 20000),
       (array['Salvador','São Paulo','Feira de Santana','Belo Horizonte','Rio de Janeiro','Brasília','Vitória da Conquista','Recife'])[1 + i % 8],
       (array['BA','SP','BA','MG','RJ','DF','BA','PE'])[1 + i % 8],
       current_date - 30 + (i % 35),
       current_date - 30 + (i % 35) + 1 + (i % 4),
       (select id from estabelecimentos order by razao_social offset (i % 5) limit 1)
from generate_series(1, 90) i;

-- Vouchers em grupos de 1 a 3 visitantes
do $$
declare r record; grupo uuid[] := '{}'; est uuid; vc vouchers;
begin
  for r in select id, estabelecimento_id, chegada from visitantes order by chegada, estabelecimento_id loop
    if est is distinct from r.estabelecimento_id or array_length(grupo,1) = 3 then
      if array_length(grupo,1) > 0 then perform emitir_voucher(grupo, est); end if;
      grupo := '{}';
    end if;
    grupo := grupo || r.id; est := r.estabelecimento_id;
  end loop;
  if array_length(grupo,1) > 0 then perform emitir_voucher(grupo, est); end if;
end $$;

update vouchers set criado_em = least(valido_de - 1 + time '18:00', now() - interval '1 hour');

-- 85% pagos (exceto os que chegam no futuro)
select baixar_cobranca(c.id, 'demo') from cobrancas c join vouchers v on v.id = c.voucher_id
 where v.valido_de <= current_date and abs(hashtext(c.id::text)) % 100 < 85;
update cobrancas c set pago_em = v.valido_de + time '10:30' from vouchers v
 where v.id = c.voucher_id and c.status = 'paga';

-- Acessos aos atrativos
insert into acessos(voucher_id, atrativo_id, codigo_lido, pessoas, resultado, data_hora)
select v.id, a.id, v.codigo, (select count(*) from voucher_visitantes where voucher_id = v.id),
       case when v.status in ('pago','isento') then 'liberado' else 'negado: taxa não paga' end,
       v.valido_de + time '08:00' + (abs(hashtext(a.id::text || v.id::text)) % 480) * interval '1 minute'
  from vouchers v cross join atrativos a
 where v.valido_de <= current_date and abs(hashtext(a.id::text || v.id::text)) % 100 < 55;
