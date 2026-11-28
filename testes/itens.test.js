/**
 * FindIt - testes de integracao do CRUD de itens e da regra RN01 (camada de testes).
 * Banco temporario: nenhum teste altera o findit.db real do desenvolvedor.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcrypt');
const Database = require('better-sqlite3');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'findit-itens-'));
process.env.DB_PATH = path.join(pasta, 'teste.db');
process.env.JWT_SECRET = 'segredo-interno-so-para-os-testes-de-itens-123456';
const app = require('../app');
let servidor;
let base;
let tokenA;
let tokenB;
let tokenAdmin;
let usuarioA;
let usuarioB;

/** Faz requisicoes ao servidor HTTP real, retornando status e corpo JSON. */
async function chamar(rota, metodo = 'GET', corpo, token) {
  const resposta = await fetch(`${base}${rota}`, {
    method: metodo,
    headers: {
      ...(corpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(corpo ? { body: JSON.stringify(corpo) } : {})
  });
  return {
    status: resposta.status,
    json: resposta.status === 204 ? null : await resposta.json()
  };
}

/** Objeto valido para os testes, com valores deliberadamente ficticios. */
function exemploItem(titulo = 'Carteira de teste') {
  return {
    titulo, descricao: 'Carteira encontrada com documentos de teste.',
    local_encontrado: 'Biblioteca', data_encontro: '2026-11-24'
  };
}

/** Cria item usando o endpoint autenticado, garantindo exercicio ponta a ponta. */
async function criarItem(titulo = 'Carteira de teste') {
  const resposta = await chamar('/api/itens', 'POST', exemploItem(titulo), tokenA);
  assert.equal(resposta.status, 201);
  return resposta.json.item;
}

before(async () => {
  const banco = new Database(process.env.DB_PATH);
  banco.exec(fs.readFileSync(path.join(__dirname, '../dados/schema.sql'), 'utf8'));
  const inserir = banco.prepare('INSERT INTO usuarios(nome,email,senha_hash,papel) VALUES (?,?,?,?)');
  const senha = bcrypt.hashSync('Teste@1234', 4);
  usuarioA = Number(inserir.run('Ana de Teste', 'ana@itens.local', senha, 'usuario').lastInsertRowid);
  usuarioB = Number(inserir.run('Bruno de Teste', 'bruno@itens.local', senha, 'usuario').lastInsertRowid);
  inserir.run('Admin de Teste', 'admin@itens.local', senha, 'administrador');
  banco.close();
  servidor = app.listen(0);
  await new Promise(resolve => servidor.once('listening', resolve));
  base = `http://127.0.0.1:${servidor.address().port}`;
  tokenA = (await chamar('/api/auth/login', 'POST', { email: 'ana@itens.local', senha: 'Teste@1234' })).json.token;
  tokenB = (await chamar('/api/auth/login', 'POST', { email: 'bruno@itens.local', senha: 'Teste@1234' })).json.token;
  tokenAdmin = (await chamar('/api/auth/login', 'POST', { email: 'admin@itens.local', senha: 'Teste@1234' })).json.token;
});

after(async () => {
  if (servidor) await new Promise(resolve => servidor.close(resolve));
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('rotas publicas listam itens, filtram e retornam 404 para item inexistente', async () => {
  const item = await criarItem('Chaveiro vermelho');
  const lista = await chamar('/api/itens?busca=vermelho&status=disponivel');
  assert.equal(lista.status, 200);
  assert.ok(lista.json.itens.some(i => i.id === item.id));
  assert.equal(lista.json.itens.find(i => i.id === item.id).nome_cadastrante, 'Ana de Teste');
  assert.equal(lista.json.itens.find(i => i.id === item.id).total_solicitacoes, 0);
  assert.equal((await chamar(`/api/itens/${item.id}`)).status, 200);
  assert.equal((await chamar('/api/itens/99999999')).status, 404);
  assert.equal((await chamar('/api/itens/id-errado')).status, 400);
  assert.equal((await chamar('/api/itens?status=inexistente')).status, 400);
});

test('cadastro exige JWT, valida campos e ignora tentativa de trocar proprietario/status', async () => {
  assert.equal((await chamar('/api/itens', 'POST', exemploItem())).status, 401);
  assert.equal((await chamar('/api/itens', 'POST', { ...exemploItem(), data_encontro: '2026-02-30' }, tokenA)).status, 400);
  const dados = { ...exemploItem('Caderno amarelo'), cadastrado_por: usuarioB, status: 'devolvido' };
  const r = await chamar('/api/itens', 'POST', dados, tokenA);
  assert.equal(r.status, 201);
  assert.equal(r.json.item.cadastrado_por, usuarioA);
  assert.equal(r.json.item.status, 'disponivel');
});

test('IDOR: usuario B e administrador nao editam item de A', async () => {
  const item = await criarItem('Caneta azul');
  const atualizacao = exemploItem('Caneta azul atualizada');
  assert.equal((await chamar(`/api/itens/${item.id}`, 'PUT', atualizacao, tokenB)).status, 403);
  assert.equal((await chamar(`/api/itens/${item.id}`, 'PUT', atualizacao, tokenAdmin)).status, 403);
  const ok = await chamar(`/api/itens/${item.id}`, 'PUT', { ...atualizacao, cadastrado_por: usuarioB, status: 'devolvido' }, tokenA);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.item.titulo, 'Caneta azul atualizada');
  assert.equal(ok.json.item.cadastrado_por, usuarioA);
  assert.equal(ok.json.item.status, 'disponivel');
});

test('RN01: somente quem cadastrou marca devolvido, e dupla devolucao retorna 409', async () => {
  const item = await criarItem('Relogio de teste');
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH')).status, 401);
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', null, tokenB)).status, 403);
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', null, tokenAdmin)).status, 403);
  const ok = await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', null, tokenA);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.item.status, 'devolvido');
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', null, tokenA)).status, 409);
  assert.equal((await chamar(`/api/itens/${item.id}`, 'PUT', exemploItem(), tokenA)).status, 409);
});

test('exclusao respeita propriedade e recusa itens que ja tenham solicitacoes', async () => {
  const item = await criarItem('Garrafa com pedido');
  const banco = new Database(process.env.DB_PATH);
  banco.prepare('INSERT INTO solicitacoes(item_id, solicitante_id, mensagem) VALUES (?, ?, ?)')
    .run(item.id, usuarioB, 'Acredito que esse objeto pertence a mim.');
  banco.close();
  const lista = await chamar('/api/itens?busca=Garrafa%20com%20pedido');
  assert.equal(lista.status, 200);
  assert.equal(lista.json.itens.find(i => i.id === item.id).total_solicitacoes, 1);
  assert.equal((await chamar(`/api/itens/${item.id}`, 'DELETE', null, tokenB)).status, 403);
  assert.equal((await chamar(`/api/itens/${item.id}`, 'DELETE', null, tokenA)).status, 409);
  const novo = await criarItem('Objeto para excluir');
  assert.equal((await chamar(`/api/itens/${novo.id}`, 'DELETE', null, tokenA)).status, 204);
  assert.equal((await chamar(`/api/itens/${novo.id}`)).status, 404);
});

test('devolucao encerra solicitacoes pendentes de maneira atomica', async () => {
  const item = await criarItem('Guarda chuva cinza');
  const banco = new Database(process.env.DB_PATH);
  banco.prepare('INSERT INTO solicitacoes(item_id, solicitante_id, mensagem) VALUES (?,?,?)')
    .run(item.id, usuarioB, 'Esse guarda chuva parece ser o meu.');
  banco.close();
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', null, tokenA)).status, 200);
  const conferindo = new Database(process.env.DB_PATH);
  const registro = conferindo.prepare('SELECT status FROM solicitacoes WHERE item_id = ?').get(item.id);
  conferindo.close();
  assert.equal(registro.status, 'encerrada');
});
