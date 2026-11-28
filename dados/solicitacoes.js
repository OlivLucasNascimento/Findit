/**
 * FindIt - persistencia SQLite de solicitacoes (camada de dados).
 * Todas as consultas usam parametros, sem concatenacao de entrada externa.
 */
const { abrirBanco } = require('./conexao');

/**
 * Insere uma solicitacao em transacao IMMEDIATE para serializar concorrencia.
 * RN02 exige que verificar o estado e gravar nao sejam operacoes separadas.
 * @param {number} itemId ID do item validado no servico.
 * @param {number} solicitanteId ID obtido do JWT.
 * @param {string} mensagem Texto validado pelo servico.
 * @param {(item:object|undefined)=>void} validarItem Verificacao de regras pelo servico.
 * @returns {number} ID da solicitacao criada.
 * @throws {Error} Falha da regra, UNIQUE ou do SQLite.
 */
function inserirSolicitacaoAtomica(itemId, solicitanteId, mensagem, validarItem) {
  const banco = abrirBanco();
  try {
    banco.pragma('busy_timeout = 5000');
    const transacao = banco.transaction(() => {
      const item = banco.prepare('SELECT id, status, cadastrado_por FROM itens WHERE id = ?').get(itemId);
      validarItem(item);
      const resultado = banco.prepare(`
        INSERT INTO solicitacoes (item_id, solicitante_id, mensagem)
        VALUES (?, ?, ?)
      `).run(itemId, solicitanteId, mensagem);
      return Number(resultado.lastInsertRowid);
    });
    // IMMEDIATE reserva o direito de escrita antes de consultar o item:
    // outra devolucao ou solicitacao nao consegue passar na checagem ao mesmo tempo.
    return transacao.immediate();
  } finally { banco.close(); }
}

/**
 * Recupera uma solicitacao com dados publicos do item e dos participantes.
 * A autorizacao de quem pode receber essa resposta cabe ao servico.
 * @param {number} id Identificador validado.
 * @returns {object|undefined} Solicitacao ou undefined.
 */
function buscarSolicitacaoPorId(id) {
  const banco = abrirBanco();
  try {
    return banco.prepare(`
      SELECT s.id, s.item_id, s.solicitante_id, s.mensagem, s.status, s.criado_em,
             i.titulo AS titulo_item, i.status AS status_item, i.cadastrado_por,
             u.nome AS nome_solicitante
      FROM solicitacoes s
      JOIN itens i ON i.id = s.item_id
      JOIN usuarios u ON u.id = s.solicitante_id
      WHERE s.id = ?
    `).get(id);
  } finally { banco.close(); }
}

/**
 * Lista somente os pedidos feitos pelo usuario autenticado (defesa IDOR).
 * @param {number} usuarioId Identidade extraida do JWT.
 * @returns {Array<object>} Ate cem pedidos proprios.
 */
function listarSolicitacoesFeitas(usuarioId) {
  const banco = abrirBanco();
  try {
    return banco.prepare(`
      SELECT s.id, s.item_id, s.solicitante_id, s.mensagem, s.status, s.criado_em,
             i.titulo AS titulo_item, i.status AS status_item, i.cadastrado_por
      FROM solicitacoes s
      JOIN itens i ON i.id = s.item_id
      WHERE s.solicitante_id = ?
      ORDER BY s.id DESC LIMIT 100
    `).all(usuarioId);
  } finally { banco.close(); }
}

/**
 * Lista pedidos recebidos apenas para itens cadastrados pelo usuario do JWT.
 * @param {number} usuarioId Identidade extraida do JWT.
 * @returns {Array<object>} Ate cem pedidos para itens proprios.
 */
function listarSolicitacoesRecebidas(usuarioId) {
  const banco = abrirBanco();
  try {
    return banco.prepare(`
      SELECT s.id, s.item_id, s.solicitante_id, s.mensagem, s.status, s.criado_em,
             i.titulo AS titulo_item, i.status AS status_item, i.cadastrado_por,
             u.nome AS nome_solicitante
      FROM solicitacoes s
      JOIN itens i ON i.id = s.item_id
      JOIN usuarios u ON u.id = s.solicitante_id
      WHERE i.cadastrado_por = ?
      ORDER BY s.id DESC LIMIT 100
    `).all(usuarioId);
  } finally { banco.close(); }
}

module.exports = {
  inserirSolicitacaoAtomica, buscarSolicitacaoPorId,
  listarSolicitacoesFeitas, listarSolicitacoesRecebidas
};
