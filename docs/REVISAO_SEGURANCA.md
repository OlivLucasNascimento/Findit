# Etapa 6 — Revisão de segurança do FindIt

## Objetivo
Verificar a segurança das dependências, a proteção dos arquivos confidenciais e o funcionamento das principais regras de negócio do sistema.

## Verificações realizadas
- `npm audit`: nenhuma vulnerabilidade conhecida identificada.
- Testes automatizados: 22 aprovados, nenhuma falha.
- Autenticação JWT e controle de permissões validados.
- Proteção contra acesso indevido (IDOR) validada.
- RN01: somente o cadastrante pode marcar um objeto como devolvido.
- RN02: objetos devolvidos não recebem novas solicitações.
- Solicitações duplicadas são bloqueadas.
- Arquivos `.env`, banco SQLite e dependências excluídos do versionamento.

## Resultado
As verificações automatizadas e de configuração realizadas nesta etapa foram aprovadas.

## Limitações
A aprovação dos testes e a ausência de alertas no npm audit não garantem segurança absoluta. A exposição pública exige cuidados adicionais, especialmente com credenciais de demonstração, segredos JWT e dados armazenados.