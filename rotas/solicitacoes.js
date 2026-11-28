/**
 * FindIt - rotas HTTP de consultas de solicitacoes (camada de rotas).
 * Todas exigem JWT; nao existe lista publica de mensagens de solicitacao.
 */
const express = require('express');
const { exigirAutenticacao } = require('../middleware/autenticacao');
const {
  consultarMinhasSolicitacoes, consultarSolicitacoesRecebidas, consultarSolicitacao
} = require('../servicos/solicitacoes');
const router = express.Router();

router.use(exigirAutenticacao);
router.get('/minhas', (req, res, next) => {
  try { res.status(200).json({ solicitacoes: consultarMinhasSolicitacoes(req.usuario.id) }); }
  catch (erro) { next(erro); }
});
router.get('/recebidas', (req, res, next) => {
  try { res.status(200).json({ solicitacoes: consultarSolicitacoesRecebidas(req.usuario.id) }); }
  catch (erro) { next(erro); }
});
router.get('/:id', (req, res, next) => {
  try { res.status(200).json({ solicitacao: consultarSolicitacao(req.params.id, req.usuario.id) }); }
  catch (erro) { next(erro); }
});

module.exports = router;
