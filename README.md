<!-- FindIt - guia para executar e entender o projeto; atualizar ao longo do desenvolvimento. -->
# FindIt — Sistema Web de Achados e Perdidos

**Disciplina:** Linguagens e Tecnologias para Desenvolvimento WEB — AP2 (projeto individual).  
**Status atual:** **Etapa 7 — preparação da entrega final.** Implementados cadastro/login JWT, controle de papéis, relatório administrativo, gerenciamento de itens (RN01), solicitações de devolução (RN02), interface responsiva e tema claro com detalhes em laranja. Na revisão local: **22 testes aprovados, 0 falhas**; `npm audit` não identificou vulnerabilidades conhecidas. Ainda falta integrar a versão final à `main` e registrar a entrega no AVA.
**Prazo de entrega no AVA:** 07/12/2026, até 23h59.

## 1. O que o sistema faz e regra principal
O FindIt permitirá cadastrar objetos encontrados, consultar itens e solicitar devoluções. O principal controle é que **apenas a pessoa que cadastrou um item poderá marcá-lo como devolvido**. Outra regra impede novas solicitações para itens já devolvidos. RN01 está implementada em `servicos/itens.js`; RN02 está implementada em `servicos/solicitacoes.js` e `dados/solicitacoes.js`, com transação SQLite.

## 2. Atores e casos de uso
- **Visitante:** consultar itens e cadastrar-se.
- **Usuário:** entrar, cadastrar/editar/excluir itens próprios, fazer solicitações e marcar item próprio como devolvido.
- **Administrador:** mesmas ações de usuário, além de consultar relatórios globais; **não** pode marcar itens de terceiros como devolvidos.

## 3. Requisitos de ambiente
- Node.js 20 ou superior e npm.
- Git para versionamento (na etapa 1, comandos abaixo).
- SQLite embutido pela biblioteca `better-sqlite3`: não é necessário instalar um servidor de banco de dados separado.

## 4. Como instalar e executar do zero
No terminal, dentro da pasta do projeto:

```bash
npm install
```

Crie o arquivo `.env` copiando `.env.example` (no Windows PowerShell: `Copy-Item .env.example .env`; no macOS/Linux: `cp .env.example .env`). Gere um segredo JWT local com:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Cole o valor na linha `JWT_SECRET=` do `.env` (**não** versione `.env`). O valor deve ter pelo menos 32 caracteres. Mantenha `PORT=` e `DB_PATH=` vazios para usar as opções padrão.

```bash
npm run seed
npm start
```

Abra **http://localhost:3000**. A tela deve informar `Servidor e banco conectados.` Acesse **http://localhost:3000/api/saude** e confira os campos `status` e `projeto` da resposta. Use os formulários de cadastro e login na própria página.

O banco local `findit.db` é criado automaticamente pelo seed e fica fora do Git. `npm run seed` pode ser executado novamente sem duplicar os dados de demonstração.

## 5. Variáveis de ambiente
| Variável | Uso | Padrão |
|---|---|---|
| `PORT` | Porta HTTP | 3000 |
| `DB_PATH` | Caminho do arquivo SQLite | `./findit.db` |
| `JWT_SECRET` | Segredo de assinatura JWT, preenchido localmente | **sem padrão** |

## 6. Usuários de teste (apenas demonstração local)
| Papel | Email | Senha |
|---|---|---|
| Administrador | `admin@findit.local` | `Teste@1234` |
| Usuário | `usuario@findit.local` | `Teste@1234` |

**Importante:** o seed armazena apenas hashes bcrypt, não senhas em texto puro. Essas contas são fictícias. As contas podem ser usadas no formulário de login. **Não use essas senhas em produção.**

## 7. Contrato da API
- **Implementado:** `GET /api/saude`, `POST /api/auth/cadastro`, `POST /api/auth/login`, `GET /api/auth/me`, `GET /api/admin/relatorio`, `GET /api/itens`, `GET /api/itens/:id`, `POST /api/itens`, `PUT /api/itens/:id`, `DELETE /api/itens/:id`, `PATCH /api/itens/:id/devolver`, `POST /api/itens/:id/solicitacoes`, `GET /api/solicitacoes/minhas`, `GET /api/solicitacoes/recebidas`, `GET /api/solicitacoes/:id`.
- **Tabela completa** (métodos, status e permissões): [`docs/CONTRATO_API.md`](docs/CONTRATO_API.md).

## 8. Modelo de dados
- Tabelas `usuarios`, `itens`, `solicitacoes`, com PK/FK/NOT NULL/UNIQUE/CHECK.
- Esquema executável: [`dados/schema.sql`](dados/schema.sql).
- Relações e escolhas: [`docs/MODELO_DADOS.md`](docs/MODELO_DADOS.md).
- JOIN com usuarios, LEFT JOIN com solicitacoes e agregacao COUNT/GROUP BY ja implementados em `dados/itens.js`; exemplos adicionais: [`dados/consultas_exemplo.sql`](dados/consultas_exemplo.sql).

## 9. Regras de negócio implementadas
1. **RN01 — só o cadastrante marca o item como devolvido:** **implementada** em `servicos/itens.js`, usando ID obtido do JWT; violação retorna 403. A mudança de status e o encerramento de pedidos pendentes ocorrem em transação.
2. **RN02 — item devolvido não recebe novas solicitações:** **implementada** em `servicos/solicitacoes.js` e `dados/solicitacoes.js`, com transação `IMMEDIATE`; violação retorna HTTP 409. Pedidos duplicados também recebem HTTP 409 (UNIQUE).

Requisitos completos e critérios de teste: [`docs/REQUISITOS.md`](docs/REQUISITOS.md).

## 10. Medidas de segurança
- **Já implementado:** `helmet()`, JSON limitado a 20 KB, mensagens genéricas nos erros HTTP, `textContent`, `.env` excluído do Git, hash bcrypt 12 rounds, JWT HS256 com validade de 2 horas, validação no servidor, SQL parametrizado, rate limit no login, middleware por papel e respostas 400/401/403/404/409/413/429.
- **Agora implementado:** autorização por proprietário (IDOR) em cadastro/edicao/exclusao/devolucao de itens, com verificacao no servidor e transacoes SQLite.
- **Etapa 4:** listas de pedidos sempre filtradas pelo JWT, detalhe protegido contra IDOR e RN02 verificada antes da gravação na mesma transação.

## 11. Organização das pastas
```text
findit/
├── app.js
├── package.json
├── .gitignore
├── .env.example
├── README.md
├── dados/          # SQLite, esquema, seed e consultas
├── docs/           # requisitos, modelo e contrato da API
├── middleware/     # erros, autenticacao e verificacao de papel
├── publico/        # HTML/CSS/JS de autenticacao e CRUD de itens
├── rotas/          # Router Express: auth, admin, itens e solicitacoes
├── servicos/       # autenticacao, relatorio, itens e solicitacoes
└── testes/         # testes automatizados de autenticacao, itens e solicitacoes
```

## 12. Processo Git para projeto individual
Mesmo em trabalho individual, usar `main` (versão estável), `develop` (integração) e `feature/...` (tarefa), com PRs de `feature/...` para `develop`. Documentar as decisões nos PRs, usar mensagens como `docs: define requisitos` e evitar um único upload na véspera. O professor pode verificar o histórico.

Ao terminar **todas** as etapas, colocar a versão final em `main`, criar a tag `ap2-entrega`, enviar a tag para o remoto e preencher o **formulário da AP2 no AVA** com repositório, hash do último commit e tema/regra principal.

## 13. Limitações atuais e previstas
- **Atual:** autenticação, relatório, CRUD de itens, solicitações, interface responsiva e testes automatizados concluídos. Falta finalizar o processo de entrega na `main` e no AVA.
- **MVP acadêmico:** não inclui upload de fotos, chat, e-mail, verificação de identidade física ou rastreamento de localização.
- Em uma implantação real, as credenciais demonstrativas devem ser removidas e o projeto deve usar HTTPS e segredo JWT forte.

## 14. Etapa 2 — cadastro, login e testes

As rotas de autenticação usam validação no servidor; novos cadastros têm perfil `usuario`, mesmo se o cliente enviar `papel=administrador`. Senhas são armazenadas exclusivamente como hash bcrypt. O token JWT tem validade de 2 horas e é assinado com `JWT_SECRET`. A tela mantém o token **somente na memória**, então atualizar a página encerra a sessão de demonstração.

**Teste pelo navegador:** execute `npm.cmd run seed`, `npm.cmd start` no PowerShell e abra `http://localhost:3000`. Entre com `usuario@findit.local` / `Teste@1234`; a sessão deve mostrar `usuario`. Saia e entre com `admin@findit.local` / `Teste@1234`; o botão de relatório aparecerá.

**Testes automatizados:** no terminal, com o servidor parado ou em outra janela, execute:

```powershell
node --test testes/autenticacao.test.js
```

Os testes usam banco temporário separado e verificam: cadastro, papel fixo, senha em hash, email duplicado, credenciais inválidas, JWT e proteção do relatório.

**Próximos passos:** revisar a documentação, repetir os testes após alterações e preparar o merge final para `main`.

## 15. Etapa 3 — gerenciamento de itens encontrados

**Rotas implementadas:** `GET /api/itens`, `GET /api/itens/:id`, `POST /api/itens`, `PUT /api/itens/:id`, `DELETE /api/itens/:id` e `PATCH /api/itens/:id/devolver`.

- A listagem e publica e permite filtrar por `busca` (ate 80 caracteres) e por `status` (`disponivel`, `devolvido` ou vazio). Mostra ate 100 itens.
- Para cadastrar, editar, excluir ou devolver, a interface exige login; o servidor confere o JWT e a propriedade do objeto independentemente dos botoes mostrados.
- `cadastrado_por` e `status` nao sao controlados pelo cliente: o primeiro vem do token e o segundo so e alterado pela rota de devolucao.
- A devolucao exige ser o proprietario (RN01) e encerra solicitacoes pendentes na mesma transacao. Editar itens ja devolvidos ou excluir itens com solicitacoes retorna 409.
- A listagem usa `JOIN` e `LEFT JOIN` com `COUNT`/`GROUP BY`. O frontend apresenta carregamento, vazio, sucesso e erro; textos da API entram via `textContent` e os botoes evitam clique duplo.

**Testes automatizados isolados:**

```powershell
node --test testes/autenticacao.test.js testes/itens.test.js
```

**Fluxo manual:** entre como usuario, cadastre um item, edite-o e marque-o como devolvido. Saia, entre com a outra conta e confirme que nao ha controles de gerenciamento para esse objeto. A ausencia do botao nao substitui o bloqueio HTTP 403 validado pelos testes.

## 16. Etapa 4 — solicitações de devolução

**Regra RN02:** itens já devolvidos não podem receber novas solicitações. A verificação do estado e o `INSERT` são executados na mesma transação SQLite `IMMEDIATE` para bloquear corridas; `UNIQUE(item_id, solicitante_id)` rejeita pedidos duplicados. O próprio cadastrante não pode solicitar seu item.

**API:** `POST /api/itens/:id/solicitacoes` (JWT, mensagem de 5 a 500 caracteres); `GET /api/solicitacoes/minhas`, `GET /api/solicitacoes/recebidas` e `GET /api/solicitacoes/:id` (JWT). Os registros são filtrados por identidade do token; uma conta administradora não ganha acesso a pedidos de terceiros apenas por seu papel.

**Interface:** entre como `admin@findit.local` e localize a **Garrafa preta** cadastrada por Pessoa Exemplo (ela ainda deve estar disponível). Clique em **Solicitar devolução**, escreva uma mensagem fictícia e envie; confira **Minhas solicitações**. Saia e entre como `usuario@findit.local` para consultar **Solicitações recebidas**. Como cadastrante da Garrafa preta, marque-a como devolvida: o pedido deverá passar de `pendente` para `encerrada`. O servidor rejeita pedidos novos com 409. **Atenção:** o `seed` já cria uma solicitação de Pessoa Exemplo para o `Chaveiro azul`; por isso, não use essa dupla de usuário/item para demonstrar uma primeira solicitação.

**Testes das três etapas:**

```powershell
node --test testes/autenticacao.test.js testes/itens.test.js testes/solicitacoes.test.js
```

Os testes utilizam bancos temporários e não alteram `findit.db`. Confirme localmente o resumo `fail 0` antes do commit. Não execute `npm run seed` para corrigir testes; o seed apenas cria exemplos no banco local.

## 17. Etapas 5 e 6 — interface e revisão de segurança

- **Interface:** página inicial responsiva, busca, itens encontrados, gerenciamento de solicitações e indicadores de estado.
- **Identidade visual:** fundo claro, detalhes em laranja, banner grafite e um único símbolo da UniCatólica no cabeçalho. O FindIt é um projeto acadêmico independente, sem vínculo de serviço oficial. Veja [`docs/IDENTIDADE_VISUAL.md`](docs/IDENTIDADE_VISUAL.md).
- **Segurança:** revisão de permissões, regras RN01/RN02 e proteção dos arquivos locais; 22 testes automatizados aprovados e nenhuma vulnerabilidade conhecida no `npm audit` realizado. Veja [`docs/REVISAO_SEGURANCA.md`](docs/REVISAO_SEGURANCA.md).

Execute os testes com:

```powershell
node --test testes/autenticacao.test.js testes/itens.test.js testes/solicitacoes.test.js testes/interface.test.js
```

As contas demonstrativas são apenas para testes locais. Não publique o banco SQLite, o segredo JWT ou credenciais de demonstração conhecidas.

## 18. Entrega final da AP2

Após revisar o código e os documentos, abra um Pull Request de `develop` para `main`, confira o merge, execute os testes na versão final e crie a tag `ap2-entrega` **somente depois do merge**. Entregue no AVA o link do repositório, o hash do commit final e a descrição da regra RN01, conforme as exigências do professor.
