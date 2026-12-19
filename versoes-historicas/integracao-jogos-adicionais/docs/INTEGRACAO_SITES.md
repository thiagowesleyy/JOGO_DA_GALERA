# Integração ao Bora de Quiz EXISTENTE

Projeto: `appgprj_6ae7d81f8ab081918140497103e72b83`
URL: https://bora-de-quiz.thiagowesleyy.chatgpt.site
Checkout histórico: `/workspace/sites/bora-de-quiz` (não disponível no ambiente usado para preparar este pacote)

## Limite de entrega
Este pacote foi criado FORA do checkout do Sites. Ele **não está publicado nem instalado** na URL. O motor e as projeções foram testados localmente; a implementação React passou por validação sintática, mas a integração em produção, D1/SSE e Android TV depende de acessar a fonte real.

## Componentes incluídos
- `src/engine.ts`: máquina de estados de três jogos, regras, validações e projeções seguras.
- `src/d1-bridge.ts`: integração servidor, versão de sala, controle CAS, idempotência, fechamento por tempo e mudança de versão.
- `src/FamilyMiniGames.tsx` + CSS: telas para participantes, apresentador e TV.
- `src/fetch-bridge.ts`: cliente REST opcional com assinatura SSE do mesmo backend.
- `migrations/001_game_extension.sql`: tabela **aditiva**, isolada dos dados já existentes.
- `tests/engine.test.mjs`: testes de lógica, tempo, segredos e pontuação.

## Passos no checkout do Sites
1. Faça backup/snapshot da fonte e das migrações atuais. Inspecione rotas de criação, `/sala/:code`, `/tela/:code`, autenticação, SSE e aplicativo Android em `android-tv/`.
2. Adicione `src`/componentes no layout de diretórios que já existe; corrija imports relativos conforme o checkout. NÃO substitua os arquivos de Quiz/Stop.
3. Rode a migração D1 **na mesma base existente**. Não recrie o banco.
4. Inclua três cartões funcionais no catálogo com IDs imutáveis `mimica`, `impostor`, `telefone`. Cada cartão: descrição, número mínimo de participantes, Criar sala e Como jogar.
5. Criação de sala: reutilize gerador de código GLOBAL, QR Code, sessão autenticada e participantes da sala existente. **Apenas depois** chame `initializeExtension(db, code, game, participants, config, verifiedIdentity)`. A identidade do anfitrião precisa estar na lista de participantes; anfitrião que não joga pode entrar como participante apresentador, mas deve ser excluído da rotação de jogo (adaptação de domínio ainda necessária).
6. API da sala `/api/extra-games/:code` (ou rota equivalente já existente):
   - GET: resolva código, valide o acesso, extraia `VerifiedIdentity` do token/cookie de sessão já existente e chame `readExtension`. Respondas sempre JSON da projeção.
   - POST: valide sessão, tamanho do corpo e origem/CSRF de acordo com os padrões do app; chame `executeExtension` com o comando solicitado. Nunca derive `host`, `id` ou `tv` do corpo JSON do cliente.
   - Rejeite corpo acima de 120 KB; desenho usa vetores, não HTML/SVG nem base64 arbitrário.
7. Chame `onChange(code, version)` após cada transição para notificar via SSE `extra-game-changed` com `{code,version}`. Ao receber, cliente deve executar GET para obter a projeção **própria**. Não publique `state_json` no stream. O cliente inclui polling de recuperação (1,8 s).
8. Na rota de celular, crie `createFetchBridge(code,existingSseUrl)` e renderize `<FamilyMiniGames roomCode={code} bridge={bridge} playerId={authenticatedPlayer.id} isHost={authenticatedPlayer.isHost}/>`.
9. Na rota TV, renderize o mesmo componente com `isTV` e sem `playerId`. O middleware deve emitir identidade `tv:true` e nunca tratar um código público como privilégio do anfitrião.
10. Compatibilidade: os convites de Quiz e Stop, históricos, rankings anteriores e APK devem continuar funcionando. O resolvedor atual de códigos precisa conhecer os três novos IDs; não faça uma segunda geração independente de códigos.
11. Se a TV Box usa WebView da mesma URL de telão, atualizar as rotas web basta. Se a navegação Android usa whitelist de games ou URLs exclusivas, atualize e compile APK usando a assinatura original, se disponível.
12. Teste com ao menos 3 celulares reais + TV, reconexão, fechamento de aba, interrupção da rede, mudança de rodada, segredo não visível em DevTools/SSE, resoluções 960×540 e 360 px e regressão de Quiz/Stop.

## Regras implantadas no motor
### Mímica
- Mínimo 2 pessoas; anfitrião inicia, ator roda por rodada, tema/palavra secreta visível somente ao ator.
- Jogadores dão palpites em seus celulares; primeira resposta exata sem acento/pontuação ganha 10 pontos; ator recebe 5. Não usa reconhecimento semântico/IA.
- Cronômetro configurável (padrão 90 s), pular desafio, ranking e próxima rodada.
### Impostor
- Mínimo 3 pessoas; papel sorteado com aleatoriedade criptográfica; palavra secreta distribuída individualmente.
- Pistas curtas e depois voto único por jogador, sem auto-voto. Empate/erro na acusação favorece impostor.
- Ao acertarem o impostor, ele ganha uma chance final para adivinhar palavra. Se acertar, vence; caso contrário grupo pontua.
### Telefone sem Fio Desenhado
- Mínimo 3 pessoas; cada uma inicia uma frase; em cada etapa passa conteúdo a outro jogador.
- Alterna frase -> desenho -> palpite -> desenho...; cada pessoa só recebe o último item, sem as etapas antigas.
- Desenho é composto por traços com coordenadas normalizadas, sem upload de imagem; fim revela sequências na TV. Não há pontuação automática.

## Pendências para produção
- Confirmar esquema da sessão e banco existentes; conectar `VerifiedIdentity` à autenticação real.
- Sincronizar com o sistema de salas e ranking cumulativo já existente; o motor fornece placar por jogo, mas ainda **não** escreve no ranking geral entre tipos de jogo.
- Aplicar controle de taxa, limite do histórico de partidas e limpeza dos registros antigos conforme o projeto.
- Validar Android TV, áudio compartilhado, tratamento de queda SSE e proteção de origem.
- Aprovar compatibilidade e executar testes E2E antes de publicar.
