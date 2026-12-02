<!-- FindIt - contrato HTTP atualizado na etapa 4: solicitacoes, RN02 e privacidade. -->
# FindIt — contrato REST da API

> **Status:** autenticação, gerenciamento de itens, devolução, criação e consultas protegidas de solicitações estão implementados. Valide o conjunto de testes antes de entregar.

| Método | Rota | Papel/permissão | Respostas esperadas | Situação |
|---|---|---|---|---|
| GET | `/api/saude` | Público | 200, 500 | **Implementada** |
| POST | `/api/auth/cadastro` | Público; papel fixado em `usuario` | 201, 400, 409 | **Implementada** |
| POST | `/api/auth/login` | Público | 200, 400, 401, 429 | **Implementada** |
| GET | `/api/auth/me` | JWT válido | 200, 401 | **Implementada** |
| GET | `/api/itens` | Público; filtros `busca`, `status` | 200, 400 | **Implementada** |
| GET | `/api/itens/:id` | Público | 200, 400, 404 | **Implementada** |
| POST | `/api/itens` | Autenticado; autor vem do token | 201, 400, 401 | **Implementada** |
| PUT | `/api/itens/:id` | Dono do item disponível | 200, 400, 401, 403, 404, 409 | **Implementada** |
| DELETE | `/api/itens/:id` | Dono; sem solicitações | 204, 400, 401, 403, 404, 409 | **Implementada** |
| PATCH | `/api/itens/:id/devolver` | **Somente o cadastrante** | 200, 400, 401, 403, 404, 409 | **Implementada** |
| POST | `/api/itens/:id/solicitacoes` | Autenticado; item de terceiro disponível | 201, 400, 401, 403, 404, 409 | **Implementada** |
| GET | `/api/solicitacoes/minhas` | Autenticado; apenas pedidos feitos | 200, 401 | **Implementada** |
| GET | `/api/solicitacoes/recebidas` | Autenticado; apenas pedidos de itens próprios | 200, 401 | **Implementada** |
| GET | `/api/solicitacoes/:id` | Apenas solicitante ou proprietário do item | 200, 400, 401, 403, 404 | **Implementada** |
| GET | `/api/admin/relatorio` | Apenas `administrador` | 200, 401, 403 | **Implementada (totais)** |

## Contratos de exemplo

**POST `/api/auth/cadastro`:** `{ "nome": "Ana", "email": "ana@example.com", "senha": "..." }`. O cliente **não escolhe** seu papel.

**POST `/api/auth/login`:** `{ "email": "ana@example.com", "senha": "..." }`. Sucesso: `{ "token": "...", "usuario": { "id": 1, "nome": "Ana", "email": "ana@example.com", "papel": "usuario" } }`. JWT expira após 2 horas; envie `Authorization: Bearer TOKEN` nas rotas protegidas.

**GET `/api/auth/me`:** exige JWT e devolve `{ "usuario": { "id": 1, "nome": "Ana", "email": "ana@example.com", "papel": "usuario" } }`.

**GET `/api/itens?busca=chaveiro&status=disponivel`:** retorna `{ "itens": [...] }`. Cada item inclui `nome_cadastrante` e `total_solicitacoes`, calculados com `JOIN` e `COUNT`. A resposta limita-se aos 100 registros mais recentes por ID.

**GET `/api/itens/:id`:** retorna `{ "item": {...} }` ou 404.

**PUT `/api/itens/:id`:** recebe os mesmos quatro campos do POST; apenas o cadastrante pode atualizar um item ainda disponível. Alterações em `cadastrado_por` e `status` pelo JSON são ignoradas.

**DELETE `/api/itens/:id`:** exige cadastrante e ausência de solicitações; sucesso sem corpo HTTP 204.

**GET `/api/admin/relatorio`:** exige JWT e perfil `administrador`; devolve `{ "resumo": { "usuarios": 2, "itens": 2, "solicitacoes": 1 } }` (contagens variam conforme o banco).

**POST `/api/itens`:** `{ "titulo": "Carteira marrom", "descricao": "Carteira de couro encontrada", "local_encontrado": "Biblioteca", "data_encontro": "2026-11-24" }`. O campo `cadastrado_por` é obtido **do JWT**, nunca confiado ao corpo.

**POST `/api/itens/5/solicitacoes`:** `{ "mensagem": "Acredito que seja meu objeto" }` (5 a 500 caracteres). O `solicitante_id` vem do JWT, nunca do JSON. Retorna `{ "solicitacao": { "id": 1, "status": "pendente", "item_id": 5, ... } }` com HTTP 201. O próprio cadastrante recebe 403; item inexistente, 404; devolvido ou pedido duplicado, 409. A verificação e a inserção ocorrem em uma transação SQLite `IMMEDIATE` e `UNIQUE(item_id, solicitante_id)` bloqueia duplicidades concorrentes.

**GET `/api/solicitacoes/minhas`:** retorna `{ "solicitacoes": [...] }` somente para o solicitante autenticado, com título e status do item. **GET `/api/solicitacoes/recebidas`:** retorna `{ "solicitacoes": [...] }` somente para itens cujo cadastrante seja o usuário autenticado, incluindo nome do solicitante e mensagem. As duas listas mostram até 100 pedidos mais recentes.

**GET `/api/solicitacoes/7`:** retorna `{ "solicitacao": { ... } }`; acesso permitido apenas ao solicitante ou à pessoa que cadastrou o item, inclusive se outro usuário for administrador (403).

**PATCH `/api/itens/5/devolver`:** corpo opcional vazio. O servidor confere o proprietário. Sucesso: 200 e objeto atualizado; outra pessoa: 403; já devolvido: 409.

## Convenção de erro
```json
{ "erro": "Mensagem resumida para o usuario." }
```

**Interpretação dos códigos:** `400` entrada inválida; `401` falta/erro de autenticação; `403` sem permissão; `404` recurso ausente; `409` conflito com regra de negócio; `429` tentativas de login excessivas; `500` falha inesperada.

## Consultas relacionais
- `JOIN` de `solicitacoes`, `itens` e `usuarios` implementado em `dados/solicitacoes.js`; os filtros por identidade do JWT impedem exposição de pedidos alheios.
- `JOIN` com `usuarios` e `LEFT JOIN` com `solicitacoes`, seguidos por `COUNT`/`GROUP BY`, implementados em `dados/itens.js` para a listagem e consulta de detalhes. A consulta complementar consta em `dados/consultas_exemplo.sql`.
