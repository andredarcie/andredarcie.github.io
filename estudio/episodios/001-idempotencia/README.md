# Um clique, dois pedidos?

**Regra do episódio** — Para o mesmo cliente e a mesma chave de compra, pode existir no máximo um pedido confirmado. O aplicativo gera a chave antes da primeira tentativa. Uma compra nova recebe uma chave nova, ainda que os itens sejam iguais.

| Tempo aproximado | O que observar |
| --- | --- |
| 0–8 s | Uma resposta lenta leva o aplicativo a repetir a requisição. Outra instância recebe a cópia. |
| 8–20 s | Os dois serviços consultam o mesmo estado antes da primeira gravação. Ambos recebem uma resposta vazia e criam pedidos distintos. |
| 20–29 s | A chave K7F3 acompanha as duas tentativas. O índice único cobre cliente e chave. |
| 29–37 s | Uma inserção aguarda a decisão da outra. O primeiro pedido é confirmado. |
| 37–47 s | A repetição com os mesmos dados devolve o pedido 841. Alterar a quantidade e manter a chave leva à rejeição. |

## Por que o GET não basta

O GET no diagrama representa uma consulta comum do serviço, traduzida em uma leitura no banco. Entre o SELECT e o INSERT, outra instância pode fazer a mesma leitura. Um bloqueio em memória de uma única instância deixa as demais livres para agir. O exemplo usa uma tabela PostgreSQL compartilhada por todas as instâncias que criam pedidos.

## Exemplo em PostgreSQL

```sql
CREATE TABLE pedidos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cliente bigint NOT NULL,
    chave text NOT NULL,
    dados_iniciais jsonb NOT NULL
);

CREATE UNIQUE INDEX ux_pedido ON pedidos (cliente, chave);
```

Use os parâmetros da compra em uma representação estável. A API obtém o cliente da sessão autenticada e preserva os dados originais para comparar tentativas futuras.

```sql
INSERT INTO pedidos (cliente, chave, dados_iniciais)
VALUES ($1, $2, $3::jsonb)
ON CONFLICT (cliente, chave) DO NOTHING
RETURNING id, dados_iniciais;
```

Quando duas transações disputam a chave, a segunda pode esperar. Se a primeira desistir, a outra poderá inserir. Se a primeira confirmar, o conflito faz a segunda inserção retornar zero linhas. A [documentação sobre verificação de unicidade](https://www.postgresql.org/docs/current/index-unique-checks.html) detalha a espera e a [referência do INSERT](https://www.postgresql.org/docs/current/sql-insert.html) explica o tratamento do conflito.

Em [READ COMMITTED](https://www.postgresql.org/docs/current/transaction-iso.html), se o INSERT não retornar linha, faça a leitura em **um comando seguinte**. A nova consulta pode ver a confirmação concorrente. O exemplo pressupõe que o pedido continue disponível durante o período de repetição.

```sql
SELECT id, dados_iniciais FROM pedidos
WHERE cliente = $1 AND chave = $2;
```

Com os mesmos dados, devolva o número original. Se a quantidade mudou, informe que a chave já foi usada para outra intenção. A [AWS Builders’ Library](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/) descreve o uso de um identificador por cliente e o tratamento de parâmetros diferentes.

A garantia termina na tabela. Um pagamento externo precisa da própria proteção contra repetição. Outras arquiteturas podem usar uma escrita condicional atômica em outro armazenamento compartilhado. O requisito é que todas as instâncias respeitem a mesma decisão para aquela chave.
