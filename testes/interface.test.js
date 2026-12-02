/**
 * FindIt - testes estaticos da interface, sem depender de servidor, credenciais ou banco.
 * Os testes de comportamento real da API continuam nas suites auth/itens/solicitacoes.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..', 'publico');
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(raiz, 'estilos.css'), 'utf8');
const js = fs.readFileSync(path.join(raiz, 'experiencia.js'), 'utf8');

/** Extrai os IDs estaticos para detectar duplicatas e quebras com o app.js. */
function idsDaPagina() {
  return [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
}

test('interface preserva IDs de integração com as rotas existentes', () => {
  const ids = idsDaPagina();
  assert.equal(ids.length, new Set(ids).size, 'IDs HTML devem ser unicos');
  for (const id of [
    'form-login', 'login-email', 'login-senha', 'estado-login',
    'form-cadastro', 'cadastro-nome', 'cadastro-email', 'cadastro-senha', 'estado-cadastro',
    'painel-usuario', 'usuario-atual', 'botao-sair', 'botao-admin', 'estado-admin',
    'estado-api', 'painel-itens', 'lista-itens', 'estado-itens', 'form-filtro',
    'filtro-busca', 'filtro-status', 'botao-recarregar',
    'painel-solicitacoes', 'form-solicitacao', 'solicitacao-item-id',
    'solicitacao-mensagem', 'nome-item-solicitacao', 'botao-enviar-solicitacao',
    'botao-cancelar-solicitacao', 'atualizar-solicitacoes',
    'estado-solicitacao', 'estado-minhas', 'estado-recebidas', 'lista-minhas', 'lista-recebidas',
    'painel-formulario-item', 'form-item', 'item-id', 'item-titulo', 'item-descricao',
    'item-local', 'item-data', 'botao-salvar-item', 'botao-cancelar-edicao',
    'titulo-formulario-item', 'estado-form-item'
  ]) assert.ok(ids.includes(id), `ID ausente: ${id}`);
});

test('script visual e carregado depois da integracao API existente', () => {
  const antigo = html.indexOf('src="/app.js"');
  const novo = html.indexOf('src="/experiencia.js"');
  assert.ok(antigo > -1 && novo > antigo);
  assert.match(js, /MutationObserver/);
  assert.doesNotMatch(js, /\.innerHTML\s*=/);
});

test('interface inclui acessibilidade basica e indicador de estados', () => {
  assert.match(html, /lang="pt-BR"/);
  assert.match(html, /class="pular-conteudo"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(js, /'carregando'/);
  assert.match(js, /'vazio'/);
  assert.match(js, /'erro'/);
  assert.match(js, /'sucesso'/);
});

test('CSS e responsivo e respeita movimento reduzido', () => {
  assert.match(css, /@media \(max-width: 690px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /\[hidden\]/);
});
