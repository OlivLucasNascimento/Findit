/**
 * FindIt - validacao, RN02 e autorizacao de solicitacoes (camada de servicos).
 * Identidades sao obtidas exclusivamente do token JWT verificado no middleware.
 */
const { ErroHttp } = require('../middleware/erros');
const {
  inserirSolicitacaoAtomica, buscarSolicitacaoPorId,
  listarSolicitacoesFeitas, listarSolicitacoesRecebidas
} = require('../dados/solicitacoes');

/**
 * Valida identificador de rota como inteiro seguro positivo.
 * @param {unknown} valor Parametro da URL.
 * @returns {number} ID validado.
 * @throws {ErroHttp} HTTP 400 para ID invalido.
 */
function validarId(valor) {
  if (typeof valor !== 'string' || !/^[1-9]\d*$/.test(valor)) {
    throw new ErroHttp(400, 'Identificador invalido.');
  }
  const id = Number(valor);
  if (!Number.isSafeInteger(id)) throw new ErroHttp(400, 'Identificador invalido.');
  return id;
}

/**
 * RN02: solicita item apenas se existir, estiver disponivel e nao for proprio.
 * Usa transacao IMMEDIATE e UNIQUE(item_id, solicitante_id) para bloquear corridas
 * tanto com outra solicitacao quanto com o processo de devolucao do item.
 * @param {string} itemIdTexto ID do item na URL.
 * @param {number} usuarioId ID extraido do JWT.
 * @param {unknown} corpo Dados enviados pelo cliente; solicitante_id e ignorado.
 * @returns {object} Solicitacao persistida com dados publicos do objeto.
 * @throws {ErroHttp} 400/403/404/409 conforme a regra violada.
 */
function solicitarDevolucao(itemIdTexto, usuarioId, corpo) {
  const itemId = validarId(itemIdTexto);
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo) ||
      typeof corpo.mensagem !== 'string' ||
      corpo.mensagem.trim().length < 5 || corpo.mensagem.trim().length > 500) {
    throw new ErroHttp(400, 'Mensagem deve ter entre 5 e 500 caracteres.');
  }
  const mensagem = corpo.mensagem.trim();
  let id;
  try {
    id = inserirSolicitacaoAtomica(itemId, usuarioId, mensagem, item => {
      if (!item) throw new ErroHttp(404, 'Item nao encontrado.');
      // RN02 e verificada no servidor dentro da mesma transacao que grava.
      if (item.status !== 'disponivel') {
        throw new ErroHttp(409, 'Item devolvido nao recebe novas solicitacoes.');
      }
      if (item.cadastrado_por === usuarioId) {
        throw new ErroHttp(403, 'Nao e permitido solicitar o proprio item.');
      }
    });
  } catch (erro) {
    // Restricao UNIQUE reforca a regra contra pedidos duplicados, inclusive
    // quando duas requisicoes chegam simultaneamente.
    if (erro.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ErroHttp(409, 'Voce ja solicitou a devolucao desse item.');
    }
    throw erro;
  }
  return buscarSolicitacaoPorId(id);
}

/**
 * Lista apenas as solicitacoes da propria conta autenticada.
 * @param {number} usuarioId ID do JWT.
 * @returns {Array<object>} Pedidos feitos.
 */
function consultarMinhasSolicitacoes(usuarioId) {
  return listarSolicitacoesFeitas(usuarioId);
}

/**
 * Lista apenas solicitacoes referentes a itens cadastrados pela propria conta.
 * @param {number} usuarioId ID do JWT.
 * @returns {Array<object>} Pedidos recebidos.
 */
function consultarSolicitacoesRecebidas(usuarioId) {
  return listarSolicitacoesRecebidas(usuarioId);
}

/**
 * Permite ver detalhes de um pedido somente ao solicitante ou cadastrante.
 * Nem o papel administrador substitui a checagem de propriedade (IDOR).
 * @param {string} idTexto ID da solicitacao na URL.
 * @param {number} usuarioId ID do JWT.
 * @returns {object} Pedido autorizado.
 * @throws {ErroHttp} 400/403/404.
 */
function consultarSolicitacao(idTexto, usuarioId) {
  const pedido = buscarSolicitacaoPorId(validarId(idTexto));
  if (!pedido) throw new ErroHttp(404, 'Solicitacao nao encontrada.');
  if (pedido.solicitante_id !== usuarioId && pedido.cadastrado_por !== usuarioId) {
    throw new ErroHttp(403, 'Voce nao tem acesso a essa solicitacao.');
  }
  return pedido;
}

module.exports = {
  solicitarDevolucao, consultarMinhasSolicitacoes,
  consultarSolicitacoesRecebidas, consultarSolicitacao
};
