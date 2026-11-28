/**
 * FindIt — melhorias progressivas de experiência (Etapa 5).
 * Não executa operações protegidas: todas as permissões permanecem no servidor.
 * Não altera dados da API e nunca injeta HTML de usuários.
 */
(() => {
  'use strict';

  const painelUsuario = document.getElementById('painel-usuario');
  const listaItens = document.getElementById('lista-itens');
  const estadoItens = document.getElementById('estado-itens');
  const indicadorApi = document.querySelector('.indicador-conexao');
  const estadoApi = document.getElementById('estado-api');
  const atalhoConta = document.getElementById('atalho-conta');
  const atalhoPublicar = document.getElementById('atalho-publicar');

  /** Evita mostrar o login novamente quando já existe uma sessão nesta página. */
  function atualizarSessaoVisual() {
    const autenticado = !painelUsuario.hidden;
    document.body.classList.toggle('autenticado', autenticado);
    atalhoConta.hidden = autenticado;
    atalhoPublicar.hidden = !autenticado;
  }

  /** Resumo refere-se APENAS aos cartões da busca atual, não a totais globais. */
  function atualizarResumoVisual() {
    const mensagem = estadoItens.textContent || '';
    const carregando = /Carregando|Processando/i.test(mensagem);
    const erro = estadoItens.dataset.tipo === 'erro';
    const cartoes = listaItens.querySelectorAll('.cartao-item');
    const devolvidos = listaItens.querySelectorAll('.cartao-item .etiqueta-item.devolvido').length;
    const itensVisiveis = cartoes.length;
    const valores = carregando || erro ? ['—', '—', '—'] : [itensVisiveis, itensVisiveis - devolvidos, devolvidos];
    ['resumo-exibidos', 'resumo-disponiveis', 'resumo-devolvidos'].forEach((id, indice) => {
      document.getElementById(id).textContent = String(valores[indice]);
    });
  }

  /** Realca visualmente os quatro estados sem alterar as mensagens da API. */
  function atualizarEstadoVisual(elemento) {
    const texto = elemento.textContent || '';
    let estado = 'neutro';
    if (elemento.dataset.tipo === 'erro' || /Erro ao|Não foi possível/i.test(texto)) estado = 'erro';
    else if (elemento.dataset.tipo === 'sucesso') estado = 'sucesso';
    else if (/Carregando|Processando|Entrando|Enviando|Cadastrando|Salvando/i.test(texto)) estado = 'carregando';
    else if (/Nenhum|Você ainda não|não receberam|Selecione|Preencha/i.test(texto)) estado = 'vazio';
    elemento.dataset.ux = estado;
  }

  /** Representa carregamento, sucesso e erro da API também visualmente. */
  function atualizarConexaoVisual() {
    const mensagem = estadoApi.textContent || '';
    indicadorApi.classList.toggle('conexao-erro', /não foi possível|inesperada/i.test(mensagem));
  }

  // MutationObserver lê somente estados públicos do DOM, sem reimplementar a lógica da API.
  new MutationObserver(atualizarSessaoVisual).observe(painelUsuario, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(atualizarResumoVisual).observe(listaItens, { childList: true });
  new MutationObserver(atualizarResumoVisual).observe(estadoItens, { childList: true, attributes: true, attributeFilter: ['data-tipo'] });
  new MutationObserver(atualizarConexaoVisual).observe(estadoApi, { childList: true });
  document.querySelectorAll('.estado').forEach(elemento => {
    new MutationObserver(() => atualizarEstadoVisual(elemento))
      .observe(elemento, { childList: true, attributes: true, attributeFilter: ['data-tipo'] });
    atualizarEstadoVisual(elemento);
  });

  atualizarSessaoVisual();
  atualizarResumoVisual();
  atualizarConexaoVisual();
})();
