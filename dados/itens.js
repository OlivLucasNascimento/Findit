/**
 * FindIt - consultas e escritas SQL de itens encontrados (camada de dados).
 * SQL parametrizado; a identidade de quem cadastra vem do JWT validado no servidor.
 */
const { abrirBanco } = require('./conexao');

/**
 * Recupera ate cem itens, incluindo autor e numero de solicitacoes por agregacao.
 * O JOIN/COUNT permite demonstrar as consultas relacionais exigidas na AP2.
 * @param {{busca:string,status:string}} filtros Filtros normalizados pelo servico.
 * @returns {Array<object>} Itens publicos; nunca inclui e-mail ou hash de senha.
 */
function listarItens({ busca, status }) {
  const banco = abrirBanco();
  try {
    return banco.prepare(`
      SELECT i.id, i.titulo, i.descricao, i.local_encontrado, i.data_encontro,
             i.status, i.cadastrado_por, i.criado_em,
             u.nome AS nome_cadastrante, COUNT(s.id) AS total_solicitacoes
      FROM itens i
      JOIN usuarios u ON u.id = i.cadastrado_por
      LEFT JOIN solicitacoes s ON s.item_id = i.id
      WHERE (? = '' OR i.titulo LIKE ? ESCAPE '\\' OR i.descricao LIKE ? ESCAPE '\\')
        AND (? = '' OR i.status = ?)
      GROUP BY i.id
      ORDER BY i.id DESC
      LIMIT 100
    `).all(busca, `%${escaparLike(busca)}%`, `%${escaparLike(busca)}%`, status, status);
  } finally { banco.close(); }
}

/**
 * Neutraliza % e _ nos filtros LIKE para trata-los como texto pesquisado.
 * @param {string} valor Texto normalizado.
 * @returns {string} Padrao escapado para consulta SQL parametrizada.
 */
function escaparLike(valor) {
  return valor.replace(/[\\%_]/g, '\\$&');
}

/**
 * Consulta um item publico com o nome do cadastrante e total de solicitacoes.
 * @param {number} id Identificador positivo validado.
 * @returns {object|undefined} Item ou undefined.
 */
function buscarItemPorId(id) {
  const banco = abrirBanco();
  try {
    return banco.prepare(`
      SELECT i.id, i.titulo, i.descricao, i.local_encontrado, i.data_encontro,
             i.status, i.cadastrado_por, i.criado_em,
             u.nome AS nome_cadastrante, COUNT(s.id) AS total_solicitacoes
      FROM itens i
      JOIN usuarios u ON u.id = i.cadastrado_por
      LEFT JOIN solicitacoes s ON s.item_id = i.id
      WHERE i.id = ?
      GROUP BY i.id
    `).get(id);
  } finally { banco.close(); }
}

/**
 * Persiste novo item. O dono e sempre o usuario do token, nunca do JSON enviado.
 * @param {{titulo:string,descricao:string,local_encontrado:string,data_encontro:string}} campos Campos validados.
 * @param {number} autorId Identificador proveniente do JWT autenticado.
 * @returns {number} ID do novo registro.
 */
function inserirItem(campos, autorId) {
  const banco = abrirBanco();
  try {
    const resultado = banco.prepare(`
      INSERT INTO itens(titulo, descricao, local_encontrado, data_encontro, cadastrado_por)
      VALUES (?, ?, ?, ?, ?)
    `).run(campos.titulo, campos.descricao, campos.local_encontrado,
      campos.data_encontro, autorId);
    return Number(resultado.lastInsertRowid);
  } finally { banco.close(); }
}

/**
 * Executa modificacoes de um item dentro de transacao SQLite unica.
 * O servico verifica o dono ANTES de alterar; a transacao evita divergencia
 * entre verificacao e gravacao se houver requisicoes concorrentes.
 * @param {number} id ID do item existente.
 * @param {(banco:import('better-sqlite3').Database,item:object)=>void} operacao Regra ja validada pelo servico.
 * @returns {void} Operacao atomica ou erro recebido da camada de servico.
 */
function modificarItemTransacional(id, operacao) {
  const banco = abrirBanco();
  try {
    banco.pragma('busy_timeout = 5000');
    const transacao = banco.transaction(() => {
      const item = banco.prepare('SELECT id, cadastrado_por, status FROM itens WHERE id = ?').get(id);
      operacao(banco, item);
    });
    // IMMEDIATE serializa alteracoes do item com novos pedidos da RN02.
    // Evita uma devolucao concorrer com um INSERT que viu estado antigo.
    transacao.immediate();
  } finally { banco.close(); }
}

module.exports = { listarItens, buscarItemPorId, inserirItem, modificarItemTransacional };
