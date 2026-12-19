# Bora de Quiz — 3 novos jogos familiares

Pacote de integração com **Mímica Digital, Descubra o Impostor e Telefone Sem Fio Desenhado** para a plataforma existente Bora de Quiz.

**Status:** código de integração preparado e motor testado; NÃO publicado no site original. Os arquivos devem ser aplicados no checkout real do projeto, com o adaptador de autenticação e o canal SSE existentes.

## O que funciona no motor
- Máquina de estados para os 3 jogos, pistas, palpites, votos, desenhos por traços vetoriais, cronômetro e resultados.
- Sorteio seguro no servidor com `crypto.getRandomValues`.
- Controle de jogadores/anfitrião, pontuação e eventos idempotentes.
- Projeções seguras para TV/jogador: palavras e papéis secretos não são publicados antes da revelação.
- Persistência D1 por versão (compare-and-swap) e migração aditiva.
- Interface React responsiva com painel para celular e telão, seguindo visual roxo/amarelo.
- API bridge para usar endpoints e SSE já existentes, com polling de recuperação.

## Arquivos
```
README.md
src/engine.ts                  Lógica pura dos jogos
src/d1-bridge.ts               Persistência D1 e ações
src/FamilyMiniGames.tsx        Interface celular / TV / anfitrião
src/family-mini-games.css      Estilo responsivo
src/fetch-bridge.ts            Cliente REST + SSE
migrations/001_game_extension.sql
tests/engine.test.mjs
 docs/INTEGRACAO_SITES.md
 docs/PROMPT_PARA_EDITAR_SITE.md
```

## Verificação local
`npm run test` — compila o motor TypeScript e executa testes Node.

A interface React requer o React já instalado no Bora de Quiz. Foi validada sintaticamente por TypeScript, mas não renderizada no navegador neste ambiente.

## Limitações / tarefas de integração
1. Localizar autenticação de salas, participantes e endpoints no checkout real (`/workspace/sites/bora-de-quiz` quando disponível).
2. Conectar o adaptador D1 à base **atual** e ao stream SSE existente; nunca confiar em `host` enviado pelo cliente.
3. Adicionar os cartões ao catálogo, rotas de entrada e telão e resolvê-los no Android TV.
4. Conectar classificação geral entre tipos de jogo, se desejado. A pontuação por jogo já funciona; o Telefone sem Fio não tem pontuação automática.
5. Testar no navegador, na TV Box e em celulares físicos; preparar publicação no mesmo site.
6. Implementar retenção/limpeza de partidas e configurar controle de taxa antes de abrir ao público.

Veja a integração passo a passo em `docs/INTEGRACAO_SITES.md`.
