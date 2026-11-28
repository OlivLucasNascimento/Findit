/**
 * FindIt - integracao da interface de autenticacao e itens com a API (camada front-end).
 * Exibe estados de tela e usa textContent para nunca interpretar resposta da API como HTML.
 */
const estadoApi = document.getElementById('estado-api');
const formularioLogin = document.getElementById('form-login');
const formularioCadastro = document.getElementById('form-cadastro');
const estadoLogin = document.getElementById('estado-login');
const estadoCadastro = document.getElementById('estado-cadastro');
const painelUsuario = document.getElementById('painel-usuario');
const usuarioAtual = document.getElementById('usuario-atual');
const botaoAdmin = document.getElementById('botao-admin');
const estadoAdmin = document.getElementById('estado-admin');
let tokenEmMemoria = null;
let usuarioEmMemoria = null;
const listaItens = document.getElementById('lista-itens');
const estadoItens = document.getElementById('estado-itens');
const formularioItem = document.getElementById('form-item');
const painelFormularioItem = document.getElementById('painel-formulario-item');
const estadoFormItem = document.getElementById('estado-form-item');
const botaoCancelarEdicao = document.getElementById('botao-cancelar-edicao');


/** Atualiza mensagem sem inserir HTML externo ou nao confiavel. */
function mostrarEstado(elemento, mensagem, tipo = '') {
  elemento.textContent = mensagem;
  elemento.dataset.tipo = tipo;
}

/**
 * Faz uma chamada JSON e converte respostas HTTP de erro em mensagens de formulario.
 * @param {string} url Endpoint da API.
 * @param {RequestInit} opcoes Configuracao do fetch.
 * @returns {Promise<any>} JSON recebido.
 */
async function chamarApi(url, opcoes = {}) {
  const resposta = await fetch(url, opcoes);
  const json = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(json.erro || `Erro HTTP ${resposta.status}`);
  return json;
}

/**
 * Consulta a saude da API, incluindo carregamento e erro de conexao.
 * @returns {Promise<void>}
 */
async function verificarApi() {
  estadoApi.textContent = 'Carregando...';
  try {
    const dados = await chamarApi('/api/saude');
    estadoApi.textContent = dados.status === 'ok' ? 'Servidor e banco conectados.' : 'Resposta inesperada.';
  } catch (_) {
    estadoApi.textContent = 'Não foi possível conectar à API. Confira o terminal.';
  }
}

/**
 * Evita cliques duplos enquanto o cadastro e enviado.
 * @param {SubmitEvent} evento Envio do formulario.
 * @returns {Promise<void>}
 */
async function enviarCadastro(evento) {
  evento.preventDefault();
  const botao = formularioCadastro.querySelector('button[type="submit"]');
  if (botao.disabled) return;
  botao.disabled = true;
  mostrarEstado(estadoCadastro, 'Cadastrando...');
  try {
    const dados = await chamarApi('/api/auth/cadastro', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nome: document.getElementById('cadastro-nome').value,
        email: document.getElementById('cadastro-email').value,
        senha: document.getElementById('cadastro-senha').value
      })
    });
    mostrarEstado(estadoCadastro, `Conta de ${dados.usuario.nome} criada. Agora faça login.`, 'sucesso');
    formularioCadastro.reset();
  } catch (erro) {
    mostrarEstado(estadoCadastro, erro.message, 'erro');
  } finally {
    botao.disabled = false;
  }
}

/**
 * Envia credenciais, guarda o JWT apenas em memoria durante a sessao da pagina.
 * @param {SubmitEvent} evento Envio do formulario.
 * @returns {Promise<void>}
 */
async function enviarLogin(evento) {
  evento.preventDefault();
  const botao = formularioLogin.querySelector('button[type="submit"]');
  if (botao.disabled) return;
  botao.disabled = true;
  mostrarEstado(estadoLogin, 'Entrando...');
  try {
    const dados = await chamarApi('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('login-email').value,
        senha: document.getElementById('login-senha').value
      })
    });
    tokenEmMemoria = dados.token;
    usuarioEmMemoria = dados.usuario;
    painelFormularioItem.hidden = false;
    cancelarEdicao();
    consultarListaItens();
    painelUsuario.hidden = false;
    usuarioAtual.textContent = `${dados.usuario.nome} — perfil: ${dados.usuario.papel}`;
    botaoAdmin.hidden = dados.usuario.papel !== 'administrador';
    mostrarEstado(estadoAdmin, '');
    mostrarEstado(estadoLogin, 'Login efetuado com sucesso.', 'sucesso');
    // Limpa a senha para que ela nao permaneça na pagina apos autenticar.
    document.getElementById('login-senha').value = '';
  } catch (erro) {
    tokenEmMemoria = null;
    usuarioEmMemoria = null;
    painelFormularioItem.hidden = true;
    painelUsuario.hidden = true;
    mostrarEstado(estadoLogin, erro.message, 'erro');
  } finally {
    botao.disabled = false;
  }
}

/**
 * Consulta um recurso acessivel apenas ao administrador autenticado.
 * @returns {Promise<void>}
 */
async function consultarAdmin() {
  if (!tokenEmMemoria || botaoAdmin.disabled) return;
  botaoAdmin.disabled = true;
  mostrarEstado(estadoAdmin, 'Carregando relatório...');
  try {
    const { resumo } = await chamarApi('/api/admin/relatorio', {
      headers: { Authorization: `Bearer ${tokenEmMemoria}` }
    });
    mostrarEstado(estadoAdmin,
      `Usuários: ${resumo.usuarios} · Itens: ${resumo.itens} · Solicitações: ${resumo.solicitacoes}`, 'sucesso');
  } catch (erro) {
    mostrarEstado(estadoAdmin, erro.message, 'erro');
  } finally {
    botaoAdmin.disabled = false;
  }
}

formularioCadastro.addEventListener('submit', enviarCadastro);
formularioLogin.addEventListener('submit', enviarLogin);
botaoAdmin.addEventListener('click', consultarAdmin);
document.getElementById('botao-sair').addEventListener('click', () => {
  tokenEmMemoria = null;
  usuarioEmMemoria = null;
  painelFormularioItem.hidden = true;
  cancelarEdicao();
  consultarListaItens();
  painelUsuario.hidden = true;
  mostrarEstado(estadoLogin, 'Sessão encerrada.');
});
/** Monta requisicao autenticada para itens sem guardar token em armazenamento persistente. */
function opcoesAutenticadas(metodo, corpo) {
  return {
    method: metodo,
    headers: {
      Authorization: `Bearer ${tokenEmMemoria}`,
      ...(corpo ? { 'Content-Type': 'application/json' } : {})
    },
    ...(corpo ? { body: JSON.stringify(corpo) } : {})
  };
}

/** Cria um elemento com texto seguro sem injetar HTML obtido da API. */
function criarElemento(tag, classe, conteudo) {
  const elemento = document.createElement(tag);
  if (classe) elemento.className = classe;
  if (conteudo !== undefined) elemento.textContent = String(conteudo);
  return elemento;
}

/** Limpa o formulario e retorna ao modo de cadastro. */
function cancelarEdicao() {
  formularioItem.reset();
  document.getElementById('item-id').value = '';
  document.getElementById('titulo-formulario-item').textContent = 'Cadastrar item encontrado';
  document.getElementById('botao-salvar-item').textContent = 'Cadastrar item';
  botaoCancelarEdicao.hidden = true;
  document.getElementById('item-data').value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  mostrarEstado(estadoFormItem, 'Preencha os dados do item.');
}

/** Preenche o formulario com dados publicos de um item que pertence ao usuario. */
function iniciarEdicao(item) {
  document.getElementById('item-id').value = String(item.id);
  document.getElementById('item-titulo').value = item.titulo;
  document.getElementById('item-descricao').value = item.descricao;
  document.getElementById('item-local').value = item.local_encontrado;
  document.getElementById('item-data').value = item.data_encontro;
  document.getElementById('titulo-formulario-item').textContent = 'Editar meu item';
  document.getElementById('botao-salvar-item').textContent = 'Salvar alterações';
  botaoCancelarEdicao.hidden = false;
  mostrarEstado(estadoFormItem, 'Edite os campos e salve.');
  painelFormularioItem.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Executa uma acao protegida de objeto e atualiza a lista depois da resposta. */
async function executarAcaoItem(item, acao, botao) {
  if (!tokenEmMemoria || botao.disabled) return;
  if (acao === 'excluir' && !window.confirm(`Excluir o item "${item.titulo}"?`)) return;
  if (acao === 'devolver' && !window.confirm(`Confirmar devolução de "${item.titulo}"?`)) return;
  botao.disabled = true; // Defesa da interface contra clique duplo.
  mostrarEstado(estadoItens, 'Processando...');
  try {
    if (acao === 'excluir') {
      await fetchExcluirItem(`/api/itens/${item.id}`);
      mostrarEstado(estadoFormItem, 'Item excluído.', 'sucesso');
    } else if (acao === 'devolver') {
      await chamarApi(`/api/itens/${item.id}/devolver`, opcoesAutenticadas('PATCH'));
      mostrarEstado(estadoFormItem, 'Item marcado como devolvido.', 'sucesso');
    }
    await consultarListaItens();
  } catch (erro) {
    mostrarEstado(estadoItens, erro.message, 'erro');
    botao.disabled = false;
  }
}

/** Lida separadamente com HTTP 204 (sem JSON no corpo). */
async function fetchExcluirItem(url) {
  const resposta = await fetch(url, opcoesAutenticadas('DELETE'));
  if (!resposta.ok) {
    const json = await resposta.json().catch(() => ({}));
    throw new Error(json.erro || `Erro HTTP ${resposta.status}`);
  }
}

/** Monta um cartao somente com propriedades conhecidas e texto seguro. */
function renderizarItem(item) {
  const cartao = criarElemento('article', 'cartao-item');
  cartao.append(criarElemento('h3', '', item.titulo));
  cartao.append(criarElemento('p', `etiqueta-item ${item.status}`, item.status === 'devolvido' ? 'Devolvido' : 'Disponível'));
  cartao.append(criarElemento('p', '', item.descricao));
  cartao.append(criarElemento('p', 'meta-item', `Encontrado em: ${item.local_encontrado} · ${item.data_encontro}`));
  cartao.append(criarElemento('p', 'meta-item', `Cadastrado por: ${item.nome_cadastrante} · Solicitações: ${item.total_solicitacoes}`));
  const ehDono = usuarioEmMemoria && usuarioEmMemoria.id === item.cadastrado_por;
  if (ehDono) {
    const acoes = criarElemento('div', 'acoes-item');
    if (item.status === 'disponivel') {
      const editar = criarElemento('button', 'botao-secundario', 'Editar');
      editar.type = 'button';
      editar.addEventListener('click', () => iniciarEdicao(item));
      acoes.append(editar);
      const devolver = criarElemento('button', '', 'Marcar devolvido');
      devolver.type = 'button';
      devolver.addEventListener('click', () => executarAcaoItem(item, 'devolver', devolver));
      acoes.append(devolver);
    }
    const excluir = criarElemento('button', 'botao-secundario', 'Excluir');
    excluir.type = 'button';
    excluir.addEventListener('click', () => executarAcaoItem(item, 'excluir', excluir));
    acoes.append(excluir);
    cartao.append(acoes);
  }
  return cartao;
}

/** Busca a lista publica com estados carregando, vazio, erro e sucesso. */
async function consultarListaItens() {
  mostrarEstado(estadoItens, 'Carregando itens...');
  listaItens.replaceChildren();
  const parametros = new URLSearchParams({
    busca: document.getElementById('filtro-busca').value,
    status: document.getElementById('filtro-status').value
  });
  try {
    const { itens } = await chamarApi(`/api/itens?${parametros}`);
    if (!itens.length) {
      mostrarEstado(estadoItens, 'Nenhum item encontrado com esses filtros.');
      return;
    }
    for (const item of itens) listaItens.append(renderizarItem(item));
    mostrarEstado(estadoItens, `${itens.length} item(ns) encontrado(s).`, 'sucesso');
  } catch (erro) {
    mostrarEstado(estadoItens, `Não foi possível buscar itens: ${erro.message}`, 'erro');
  }
}

/** Cria ou edita item conforme o ID atual, desativando o botao durante o fetch. */
async function enviarItem(evento) {
  evento.preventDefault();
  const botao = document.getElementById('botao-salvar-item');
  if (!tokenEmMemoria || botao.disabled) return;
  const id = document.getElementById('item-id').value;
  const corpo = {
    titulo: document.getElementById('item-titulo').value,
    descricao: document.getElementById('item-descricao').value,
    local_encontrado: document.getElementById('item-local').value,
    data_encontro: document.getElementById('item-data').value
  };
  botao.disabled = true;
  mostrarEstado(estadoFormItem, id ? 'Salvando alterações...' : 'Cadastrando item...');
  try {
    await chamarApi(id ? `/api/itens/${id}` : '/api/itens', opcoesAutenticadas(id ? 'PUT' : 'POST', corpo));
    cancelarEdicao();
    mostrarEstado(estadoFormItem, id ? 'Item atualizado com sucesso.' : 'Item cadastrado com sucesso.', 'sucesso');
    await consultarListaItens();
  } catch (erro) {
    mostrarEstado(estadoFormItem, erro.message, 'erro');
  } finally {
    botao.disabled = false;
  }
}

formularioItem.addEventListener('submit', enviarItem);
botaoCancelarEdicao.addEventListener('click', cancelarEdicao);
document.getElementById('form-filtro').addEventListener('submit', evento => {
  evento.preventDefault();
  consultarListaItens();
});
document.getElementById('botao-recarregar').addEventListener('click', consultarListaItens);
cancelarEdicao();
verificarApi();
consultarListaItens();
