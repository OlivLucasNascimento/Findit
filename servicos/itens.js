/**
 * FindIt - validacao e regras de negocio dos objetos (camada de servicos).
 * RN01: somente quem cadastrou um item pode marca-lo como devolvido.
 */
const { ErroHttp } = require('../middleware/erros');
const { listarItens, buscarItemPorId, inserirItem, modificarItemTransacional } = require('../dados/itens');

/**
 * Transforma parametro de rota em ID seguro, sem aceitar texto adicional.
 * @param {unknown} valor Parametro da rota.
 * @returns {number} ID inteiro e positivo.
 * @throws {ErroHttp} HTTP 400 se o valor nao representar ID valido.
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
 * Valida um corpo JSON de criacao/edicao, aceitando somente campos de item.
 * Proibe que o cliente determine status ou cadastrante: campos sao controlados
 * exclusivamente por operacoes de servico autorizadas e pelo JWT.
 * @param {unknown} corpo Dados recebidos do cliente.
 * @returns {{titulo:string,descricao:string,local_encontrado:string,data_encontro:string}} Campos validados.
 * @throws {ErroHttp} HTTP 400 em caso de dados incorretos.
 */
function validarCamposItem(corpo) {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
    throw new ErroHttp(400, 'Informe os dados do item.');
  }
  const campos = {};
  for (const [nome, minimo, maximo] of [
    ['titulo', 3, 120], ['descricao', 5, 1000], ['local_encontrado', 3, 120]
  ]) {
    if (typeof corpo[nome] !== 'string' ||
        corpo[nome].trim().length < minimo || corpo[nome].trim().length > maximo) {
      throw new ErroHttp(400, `${nome} deve ter entre ${minimo} e ${maximo} caracteres.`);
    }
    campos[nome] = corpo[nome].trim();
  }
  const data = corpo.data_encontro;
  // Valida o calendario de fato: 2026-02-30 tem formato ISO, mas nao e uma data real.
  if (typeof data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    throw new ErroHttp(400, 'Data do encontro deve estar no formato AAAA-MM-DD.');
  }
  const dataReal = new Date(`${data}T00:00:00.000Z`);
  if (!Number.isFinite(dataReal.getTime()) || dataReal.toISOString().slice(0, 10) !== data) {
    throw new ErroHttp(400, 'Data do encontro invalida.');
  }
  campos.data_encontro = data;
  return campos;
}

/**
 * Lista itens publicos por busca e estado sem interpolar valores em SQL.
 * @param {object} consulta Querystring HTTP.
 * @returns {Array<object>} Itens para exibir na interface.
 * @throws {ErroHttp} HTTP 400 para filtro invalido.
 */
function consultarItens(consulta) {
  const busca = consulta?.busca ?? '';
  const status = consulta?.status ?? '';
  if (typeof busca !== 'string' || busca.trim().length > 80) {
    throw new ErroHttp(400, 'Busca deve ter no maximo 80 caracteres.');
  }
  if (typeof status !== 'string' || !['', 'disponivel', 'devolvido'].includes(status)) {
    throw new ErroHttp(400, 'Status de filtro invalido.');
  }
  return listarItens({ busca: busca.trim(), status });
}

/**
 * Exibe um item publico pelo ID.
 * @param {string} idTexto ID extraido da URL.
 * @returns {object} Item com identificador e cadastrante.
 * @throws {ErroHttp} HTTP 400/404 quando o ID e invalido/inexistente.
 */
function consultarItem(idTexto) {
  const item = buscarItemPorId(validarId(idTexto));
  if (!item) throw new ErroHttp(404, 'Item nao encontrado.');
  return item;
}

/**
 * Cadastra item em nome do usuario autenticado, independentemente do JSON.
 * @param {unknown} corpo Campos informados pelo usuario.
 * @param {number} autorId ID que veio do token verificado.
 * @returns {object} Item cadastrado.
 */
function cadastrarItem(corpo, autorId) {
  const campos = validarCamposItem(corpo);
  const id = inserirItem(campos, autorId);
  return buscarItemPorId(id);
}

/**
 * Confirma a existencia do item e sua propriedade (defesa contra IDOR).
 * Administradores tambem nao podem alterar recursos cadastrados por outros.
 * @param {object|undefined} item Registro minimo carregado do banco.
 * @param {number} usuarioId Identificador obtido no token.
 * @returns {void} Sem retorno se autorizado.
 * @throws {ErroHttp} HTTP 404 ou 403.
 */
function exigirProprietario(item, usuarioId) {
  if (!item) throw new ErroHttp(404, 'Item nao encontrado.');
  if (item.cadastrado_por !== usuarioId) {
    throw new ErroHttp(403, 'Somente quem cadastrou o item pode altera-lo.');
  }
}

/**
 * Atualiza somente os campos editaveis; nao permite alterar dono ou estado.
 * @param {string} idTexto ID da URL.
 * @param {number} usuarioId ID autenticado.
 * @param {unknown} corpo JSON para atualizacao.
 * @returns {object} Item atualizado.
 * @throws {ErroHttp} 400/403/404/409.
 */
function atualizarItem(idTexto, usuarioId, corpo) {
  const id = validarId(idTexto);
  const campos = validarCamposItem(corpo);
  modificarItemTransacional(id, (banco, item) => {
    exigirProprietario(item, usuarioId);
    if (item.status === 'devolvido') throw new ErroHttp(409, 'Item devolvido nao pode ser editado.');
    banco.prepare(`
      UPDATE itens SET titulo = ?, descricao = ?, local_encontrado = ?, data_encontro = ?
      WHERE id = ?
    `).run(campos.titulo, campos.descricao, campos.local_encontrado, campos.data_encontro, id);
  });
  return buscarItemPorId(id);
}

/**
 * Exclui somente item proprio e sem solicitacoes, preservando integridade FK.
 * @param {string} idTexto ID da URL.
 * @param {number} usuarioId ID autenticado.
 * @returns {void} Exclusao bem-sucedida (HTTP 204 na rota).
 * @throws {ErroHttp} 400/403/404/409.
 */
function excluirItem(idTexto, usuarioId) {
  const id = validarId(idTexto);
  modificarItemTransacional(id, (banco, item) => {
    exigirProprietario(item, usuarioId);
    const existe = banco.prepare('SELECT 1 FROM solicitacoes WHERE item_id = ? LIMIT 1').get(id);
    if (existe) throw new ErroHttp(409, 'Item com solicitacoes nao pode ser excluido.');
    banco.prepare('DELETE FROM itens WHERE id = ?').run(id);
  });
}

/**
 * RN01: marca como devolvido apenas se o usuario for o cadastrante.
 * A conferencia de propriedade e a atualizacao ocorrem na mesma transacao;
 * pedidos pendentes sao encerrados atomicamente, sem estado inconsistente.
 * @param {string} idTexto ID da URL.
 * @param {number} usuarioId ID autenticado.
 * @returns {object} Item atualizado, com status devolvido.
 * @throws {ErroHttp} 400/403/404/409.
 */
function devolverItem(idTexto, usuarioId) {
  const id = validarId(idTexto);
  modificarItemTransacional(id, (banco, item) => {
    exigirProprietario(item, usuarioId);
    if (item.status === 'devolvido') throw new ErroHttp(409, 'Item ja foi devolvido.');
    banco.prepare("UPDATE itens SET status = 'devolvido' WHERE id = ?").run(id);
    // Mantem as solicitacoes do item coerentes na mesma transacao.
    banco.prepare("UPDATE solicitacoes SET status = 'encerrada' WHERE item_id = ? AND status = 'pendente'").run(id);
  });
  return buscarItemPorId(id);
}

module.exports = {
  consultarItens, consultarItem, cadastrarItem, atualizarItem, excluirItem, devolverItem
};
