# FindIt — Etapa 5: interface web, usabilidade e responsividade

## Objetivo
Melhorar a apresentacao visual e a navegacao do sistema da AP2 sem alterar as regras RN01/RN02, a autenticacao JWT ou a API REST. O front-end continua com HTML, CSS e JavaScript puro, sem bibliotecas extras.

## O que foi alterado
- `publico/index.html`: nova estrutura visual, navegacao por secoes, hierarquia de titulos, formulario de login e cadastro, painel de sessao, filtros, solicitacoes, publicacao e explicacao de funcionamento. Preserva os IDs integrados a `publico/app.js`.
- `publico/estilos.css`: layout de duas colunas quando ha espaco, adaptacao para telas estreitas, controles acessiveis ao teclado, estados visuais e contraste em mensagens, com suporte a movimento reduzido.
- `publico/experiencia.js`: melhoria progressiva da visualizacao (esconde o formulario de login enquanto a sessao existe, atualiza atalhos e um resumo dos resultados da busca). Nao altera permissoes nem envia requisicoes. O resumo mostra SOMENTE os itens carregados pela busca atual — nao representa totais globais.
- `testes/interface.test.js`: testes estaticos de integracao HTML/JS e requisitos basicos de acessibilidade/responsividade.

## Os quatro estados exigidos pelo professor
1. **Carregando:** ao consultar itens, pedidos ou autenticar, texto de progresso e indicador visual; botoes de mutacao sao desabilitados durante o envio pelo `publico/app.js` existente.
2. **Vazio:** um filtro sem resultados mostra `Nenhum item encontrado com esses filtros`. A lista de pedidos sem registros informa que ainda nao ha solicitacoes.
3. **Erro:** a interface exibe mensagens para falhas HTTP ou de conexao, diferenciadas visualmente.
4. **Sucesso:** resultados, cadastro e login mostram feedback positivo. As regras de negocio continuam validadas pelo servidor.

## Como testar no computador
1. Abra um terminal PowerShell no projeto e confirme a branch `feature/interface-final`.
2. Execute `node --test testes/autenticacao.test.js testes/itens.test.js testes/solicitacoes.test.js testes/interface.test.js`.
3. Inicie com `npm.cmd start` e abra `http://localhost:3000`.
4. Confira a pagina em uma janela larga e depois reduza para largura de celular, por exemplo 375 px nas Ferramentas do Desenvolvedor (F12). Os formularios e cartoes devem ficar em uma coluna e a pagina nao deve ter rolagem horizontal.
5. Teste login como `usuario@findit.local` (`Teste@1234`). Depois do login, os formularios de entrada/cadastro ficam ocultos; o painel de sessao e as secoes de itens, pedidos e cadastro continuam disponiveis.
6. Faca uma busca por um nome inexistente e confirme o estado vazio. Volte a busca normal e confirme o estado de sucesso e a contagem dos itens *exibidos*.
7. Para simular falha, com a pagina carregada, use Network > Offline nas ferramentas do navegador e clique em Atualizar lista. Confirme a mensagem de erro. Volte para Online e atualize.
8. Faça um pedido ou cadastre um item de teste e confirme feedback de carregamento/sucesso e botoes indisponiveis durante a operacao.

## Escopo que nao mudou
- RN01: somente cadastrante marca como devolvido.
- RN02: objeto devolvido nao aceita novas solicitacoes.
- Banco SQLite, seguranca das rotas, hashes bcrypt e JWT seguem como nas etapas 1 a 4.
- O token JWT continua apenas em memoria: atualizar a pagina encerra a sessao de demonstracao. Nao ha upload de imagens, pagamentos nem mensagens externas.

## Proxima etapa
Etapa 6: auditoria final de seguranca e testes (incluindo reproducao do ambiente do zero). Etapa 7: finalizar README, integrar na `main`, criar a tag `ap2-entrega` e preencher formulario do AVA com o hash do ultimo commit.
