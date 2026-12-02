/**
 * Apenas suporte visual à logo institucional local, sem dependência da API.
 * Esconde o link se o símbolo PNG ainda não tiver sido instalado.
 */
(() => {
  'use strict';
  const imagem = document.querySelector('.logo-uni-unica .logo-unicatolica');
  if (!imagem) return;
  const ocultarSeAusente = () => { imagem.closest('.logo-uni-unica').hidden = true; };
  imagem.addEventListener('error', ocultarSeAusente, { once: true });
  if (imagem.complete && imagem.naturalWidth === 0) ocultarSeAusente();
})();
