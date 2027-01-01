# Um clique, dois pedidos?

Esta edição acompanha a compra de um livro. O mesmo cliente pode comprar o livro duas vezes. Só uma repetição da mesma intenção deve receber o resultado anterior.

## Exemplo do episódio

As instâncias usam a mesma tabela PostgreSQL. O serviço identifica o cliente pela sessão autenticada e valida os dados antes de gravar. Aqui, o livro é sempre o mesmo e apenas a quantidade varia.

```sql
CREATE TABLE pedidos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cliente bigint NOT NULL,
    chave text NOT NULL,
    quantidade integer NOT NULL CHECK (quantidade > 0)
);

CREATE UNIQUE INDEX ux_pedido ON pedidos (cliente, chave);

INSERT INTO pedidos (cliente, chave, quantidade)
VALUES (27, 'K7F3', 1)
ON CONFLICT (cliente, chave) DO NOTHING
RETURNING id;
```

No exemplo, o primeiro pedido recebeu o número 841. O número real depende da sequência do banco. Em caso de conflito sem linha retornada, a aplicação executa um **novo comando** em READ COMMITTED.

```sql
SELECT id, quantidade FROM pedidos
WHERE cliente = 27 AND chave = 'K7F3';
```

Compare a quantidade com a tentativa atual. Em produção, preserve e compare todos os dados relevantes da solicitação original, incluindo o produto. Mantenha o registro pelo prazo em que uma tentativa puder ser repetida. Se a chave for reutilizada com dados incompatíveis, rejeite a solicitação.

A garantia do índice cobre as linhas da tabela. Uma cobrança externa exige coordenação com o provedor. No exemplo, PG-841 identifica uma única cobrança, inclusive quando o serviço repete o envio após uma falha de comunicação.

## Referências

- [Verificação de unicidade no PostgreSQL](https://www.postgresql.org/docs/current/index-unique-checks.html)
- [INSERT e ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html)
- [Isolamento READ COMMITTED](https://www.postgresql.org/docs/current/transaction-iso.html)
