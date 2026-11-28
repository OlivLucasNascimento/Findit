/**
 * FindIt - testes de integracao da RN02, privacidade e concorrencia de pedidos.
 * Usa SQLite temporario separado do banco real e servidor HTTP em porta efemera.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcrypt');
const Database = require('better-sqlite3');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'findit-solicitacoes-'));
process.env.DB_PATH = path.join(pasta, 'solicitacoes.db');
process.env.JWT_SECRET = 'segredo-local-de-teste-para-solicitacoes-123456789';
const app = require('../app');
let servidor;
let base;
let tokenA;
let tokenB;
let tokenC;
let tokenAdmin;
let idA;
let idB;
let idC;

/** Faz requisicao HTTP com token opcional e interpreta o corpo JSON. */
async function chamar(rota, metodo = 'GET', corpo, token) {
  const resposta = await fetch(`${base}${rota}`, {
    method: metodo,
    headers: {
      ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {})
  });
  return { status: resposta.status, json: resposta.status === 204 ? null : await resposta.json() };
}

/** Registra um objeto por A usando a API protegida. */
async function cadastrarItem(titulo) {
  const resposta = await chamar('/api/itens', 'POST', {
    titulo, descricao: 'Objeto encontrado no campus para teste de solicitacoes.',
    local_encontrado: 'Biblioteca', data_encontro: '2026-11-28'
  }, tokenA);
  assert.equal(resposta.status, 201);
  return resposta.json.item;
}

before(async () => {
  const banco = new Database(process.env.DB_PATH);
  banco.exec(fs.readFileSync(path.join(__dirname, '../dados/schema.sql'), 'utf8'));
  const inserir = banco.prepare('INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, ?)');
  const hash = bcrypt.hashSync('Teste@1234', 4);
  idA = Number(inserir.run('Ana', 'ana@sol.local', hash, 'usuario').lastInsertRowid);
  idB = Number(inserir.run('Bruno', 'bruno@sol.local', hash, 'usuario').lastInsertRowid);
  idC = Number(inserir.run('Clara', 'clara@sol.local', hash, 'usuario').lastInsertRowid);
  inserir.run('Admin', 'admin@sol.local', hash, 'administrador');
  banco.close();
  servidor = app.listen(0);
  await new Promise(resolve => servidor.once('listening', resolve));
  base = `http://127.0.0.1:${servidor.address().port}`;
  for (const [email, definir] of [
    ['ana@sol.local', v => tokenA = v],
    ['bruno@sol.local', v => tokenB = v],
    ['clara@sol.local', v => tokenC = v],
    ['admin@sol.local', v => tokenAdmin = v]
  ]) {
    const r = await chamar('/api/auth/login', 'POST', { email, senha: 'Teste@1234' });
    assert.equal(r.status, 200);
    definir(r.json.token);
  }
});

after(async () => {
  if (servidor) await new Promise(resolve => servidor.close(resolve));
  fs.rmSync(pasta, { recursive: true, force: true });
});

test('criar solicitacao exige JWT e valida mensagem e ID', async () => {
  const item = await cadastrarItem('Carteira de teste de pedidos');
  const rota = `/api/itens/${item.id}/solicitacoes`;
  assert.equal((await chamar(rota, 'POST', { mensagem: 'Parece minha.' })).status, 401);
  assert.equal((await chamar(rota, 'POST', { mensagem: 'Oi' }, tokenB)).status, 400);
  assert.equal((await chamar('/api/itens/abc/solicitacoes', 'POST', { mensagem: 'Mensagem valida' }, tokenB)).status, 400);
  assert.equal((await chamar('/api/itens/999999/solicitacoes', 'POST', { mensagem: 'Mensagem valida' }, tokenB)).status, 404);
});

test('pedido de item proprio e proibido inclusive para administrador dono', async () => {
  const item = await cadastrarItem('Mochila de teste de pedidos');
  const res = await chamar(`/api/itens/${item.id}/solicitacoes`, 'POST', { mensagem: 'Quero pedir meu proprio item.' }, tokenA);
  assert.equal(res.status, 403);
});

test('pedidos sao criados com solicitante do JWT, nunca do corpo', async () => {
  const item = await cadastrarItem('Garrafa amarela de teste');
  const res = await chamar(`/api/itens/${item.id}/solicitacoes`, 'POST', {
    mensagem: 'Esse objeto pertence a mim e reconheco a descricao.',
    solicitante_id: idA, status: 'encerrada'
  }, tokenB);
  assert.equal(res.status, 201);
  assert.equal(res.json.solicitacao.solicitante_id, idB);
  assert.equal(res.json.solicitacao.status, 'pendente');
  assert.equal(res.json.solicitacao.titulo_item, 'Garrafa amarela de teste');
  const banco = new Database(process.env.DB_PATH);
  const registro = banco.prepare('SELECT solicitante_id, status FROM solicitacoes WHERE id = ?').get(res.json.solicitacao.id);
  banco.close();
  assert.equal(registro.solicitante_id, idB);
  assert.equal(registro.status, 'pendente');
});

test('pedido repetido retorna 409, inclusive duas requisicoes concorrentes', async () => {
  const item = await cadastrarItem('Estojo em duplicidade');
  const rota = `/api/itens/${item.id}/solicitacoes`;
  const dois = await Promise.all([
    chamar(rota, 'POST', { mensagem: 'Acredito que esse estojo e meu.' }, tokenB),
    chamar(rota, 'POST', { mensagem: 'Acredito que esse estojo e meu.' }, tokenB)
  ]);
  assert.deepEqual(dois.map(r => r.status).sort(), [201, 409]);
  assert.equal((await chamar(rota, 'POST', { mensagem: 'Novo pedido duplicado.' }, tokenB)).status, 409);
  const banco = new Database(process.env.DB_PATH);
  const { total } = banco.prepare('SELECT COUNT(*) AS total FROM solicitacoes WHERE item_id = ? AND solicitante_id = ?').get(item.id, idB);
  banco.close();
  assert.equal(total, 1);
});

test('RN02: item devolvido recusa novo pedido com HTTP 409', async () => {
  const item = await cadastrarItem('Chaveiro ja devolvido');
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', undefined, tokenA)).status, 200);
  assert.equal((await chamar(`/api/itens/${item.id}/solicitacoes`, 'POST', { mensagem: 'Pensei que fosse meu.' }, tokenB)).status, 409);
});

test('IDOR: listas e detalhe so podem ser consultados por envolvidos', async () => {
  const item = await cadastrarItem('Pendrive da Ana');
  const criado = await chamar(`/api/itens/${item.id}/solicitacoes`, 'POST', { mensagem: 'Tenho um pendrive com estas caracteristicas.' }, tokenB);
  assert.equal(criado.status, 201);
  const pedidoId = criado.json.solicitacao.id;
  const minhasA = await chamar('/api/solicitacoes/minhas', 'GET', undefined, tokenA);
  const minhasB = await chamar('/api/solicitacoes/minhas', 'GET', undefined, tokenB);
  const minhasC = await chamar('/api/solicitacoes/minhas', 'GET', undefined, tokenC);
  assert.equal(minhasA.status, 200);
  assert.equal(minhasB.status, 200);
  assert.ok(minhasB.json.solicitacoes.some(p => p.id === pedidoId));
  assert.ok(!minhasA.json.solicitacoes.some(p => p.id === pedidoId));
  assert.ok(!minhasC.json.solicitacoes.some(p => p.id === pedidoId));
  const recebidasA = await chamar('/api/solicitacoes/recebidas', 'GET', undefined, tokenA);
  const recebidasB = await chamar('/api/solicitacoes/recebidas', 'GET', undefined, tokenB);
  assert.ok(recebidasA.json.solicitacoes.some(p => p.id === pedidoId));
  assert.ok(!recebidasB.json.solicitacoes.some(p => p.id === pedidoId));
  assert.equal((await chamar(`/api/solicitacoes/${pedidoId}`, 'GET', undefined, tokenA)).status, 200);
  assert.equal((await chamar(`/api/solicitacoes/${pedidoId}`, 'GET', undefined, tokenB)).status, 200);
  assert.equal((await chamar(`/api/solicitacoes/${pedidoId}`, 'GET', undefined, tokenC)).status, 403);
  assert.equal((await chamar(`/api/solicitacoes/${pedidoId}`, 'GET', undefined, tokenAdmin)).status, 403);
  assert.equal((await chamar('/api/solicitacoes/9999999', 'GET', undefined, tokenC)).status, 404);
  assert.equal((await chamar('/api/solicitacoes/abc', 'GET', undefined, tokenC)).status, 400);
  assert.equal((await chamar('/api/solicitacoes/minhas')).status, 401);
  assert.equal((await chamar('/api/solicitacoes/recebidas')).status, 401);
});

test('devolucao encerra pedidos anteriores e as listas refletem o estado', async () => {
  const item = await cadastrarItem('Relogio para encerrar pedido');
  const r = await chamar(`/api/itens/${item.id}/solicitacoes`, 'POST', { mensagem: 'Relogio prata com pulseira escura.' }, tokenC);
  assert.equal(r.status, 201);
  assert.equal((await chamar(`/api/itens/${item.id}/devolver`, 'PATCH', undefined, tokenA)).status, 200);
  const pedido = await chamar(`/api/solicitacoes/${r.json.solicitacao.id}`, 'GET', undefined, tokenC);
  assert.equal(pedido.json.solicitacao.status, 'encerrada');
  assert.equal(pedido.json.solicitacao.status_item, 'devolvido');
  assert.equal((await chamar(`/api/itens/${item.id}/solicitacoes`, 'POST', { mensagem: 'Tentativa depois da devolucao.' }, tokenB)).status, 409);
});
