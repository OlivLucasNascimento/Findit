/**
 * FindIt - rotas REST de itens (camada HTTP), sem SQL nas rotas.
 * O middleware injeta a identidade verificada; regras ficam nos servicos.
 */
const express = require('express');
const { exigirAutenticacao } = require('../middleware/autenticacao');
const {
  consultarItens, consultarItem, cadastrarItem, atualizarItem, excluirItem, devolverItem
} = require('../servicos/itens');
const { solicitarDevolucao } = require('../servicos/solicitacoes');

const router = express.Router();

router.get('/', (req, res, next) => {
  try { res.status(200).json({ itens: consultarItens(req.query) }); }
  catch (erro) { next(erro); }
});

router.get('/:id', (req, res, next) => {
  try { res.status(200).json({ item: consultarItem(req.params.id) }); }
  catch (erro) { next(erro); }
});

router.post('/', exigirAutenticacao, (req, res, next) => {
  try { res.status(201).json({ item: cadastrarItem(req.body, req.usuario.id) }); }
  catch (erro) { next(erro); }
});

router.put('/:id', exigirAutenticacao, (req, res, next) => {
  try { res.status(200).json({ item: atualizarItem(req.params.id, req.usuario.id, req.body) }); }
  catch (erro) { next(erro); }
});

router.delete('/:id', exigirAutenticacao, (req, res, next) => {
  try { excluirItem(req.params.id, req.usuario.id); res.status(204).end(); }
  catch (erro) { next(erro); }
});

router.post('/:id/solicitacoes', exigirAutenticacao, (req, res, next) => {
  try { res.status(201).json({ solicitacao: solicitarDevolucao(req.params.id, req.usuario.id, req.body) }); }
  catch (erro) { next(erro); }
});

router.patch('/:id/devolver', exigirAutenticacao, (req, res, next) => {
  try { res.status(200).json({ item: devolverItem(req.params.id, req.usuario.id) }); }
  catch (erro) { next(erro); }
});

module.exports = router;
