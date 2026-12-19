# Integração das melhorias ao aplicativo original

O código-fonte do ZIP anterior não está presente neste pacote. Sem inspecioná-lo, não é seguro presumir quais são o framework, os endpoints, os modelos de dados ou o armazenamento existentes. O código aqui serve como implementação comprovada das novas regras e referência para fazer a integração após o reenvio do ZIP.

## Requisitos a preservar ao integrar

1. **Identidade única por participante:** todos os minijogos precisam usar a mesma chave estável `playerId`. Não some pontos por nome digitado isoladamente, porque apelidos podem mudar.
2. **Livro-razão único de pontuação:** chamar a operação central `push(room, game, playerId, delta, reason)` para registrar pontuação de cada jogo. O ranking deve ordenar pelo campo `room.points[playerId]` e refletir eventos em tempo real.
3. **Somente o servidor pontua:** os celulares enviam respostas e solicitações de STOP, nunca o valor de pontos a somar ou descontar. O servidor determina validade e bônus.
4. **Identificação do STOP:** persistir `callerId` e `callerName` na primeira ação aceita de STOP; emitir novo estado para TV e celulares; a transição `playing → stopped` deve ocorrer uma única vez.
5. **Desconto idempotente:** ao finalizar STOP, verificar `callerInvalid` (pelo menos uma resposta do autor foi invalidada) e subtrair **−20 uma vez por rodada**. Guardar o status `scored` e rejeitar a segunda chamada de pontuação.
6. **Quiz com erros nominativos:** registrar em cada resposta `{ choice, correct, earned }` por `playerId`. Exibir na TV os nomes das pessoas cujo `correct === false` e, separadamente, de quem acertou.
7. **Ranking persistente:** não zerar pontos ao navegar entre jogos, mudar tema, trocar fase ou abrir nova rodada. Reiniciar pontuação somente com comando explícito e autorização do organizador.
8. **Tela adaptativa:** posicionar ranking lateral na TV e sticky/compacto em celulares. Não esconder o nome de quem pediu STOP durante a avaliação.

## Mapeamento das operações de referência

| Ação | Chamada da API | Efeito |
|---|---|---|
| Entrar na sala | `POST /api/room/:code/join` | Devolve `playerId`, reaproveita jogador existente com mesmo apelido |
| Iniciar Quiz | `quiz:start` | Abre questão |
| Responder Quiz | `quiz:answer` | Guarda acerto/erro nominal e soma os pontos oficiais |
| Iniciar STOP | `stop:start` | Sorteia letra e cria rodada |
| Salvar resposta | `stop:draft` | Atualiza respostas enquanto rodada está aberta |
| Pedir STOP | `stop:call` | Registra primeira pessoa e congela respostas |
| Validar resposta | `stop:validate` | Marca como `valid` ou `invalid` |
| Fechar rodada STOP | `stop:score` | Soma respostas e aplica penalidade única ao autor, se necessário |
| Iniciar Desenho | `drawing:start` | Seleciona tema/palavra/artista |
| Adivinhar | `drawing:guess` | Apura o vencedor e soma ao mesmo ranking |
| Limpar pontuação | `room:reset-scores` | Só organizador, após confirmação |

## Estados de STOP

```
idle → playing → stopped → scored → playing (nova rodada)
```

A passagem de `stopped` para `playing` é proibida sem o fechamento da rodada. Isso impede que um pedido STOP com resposta inválida pule o desconto obrigatório.

## Como incorporar ao projeto original

Fornecer a pasta/ZIP original; identificar o backend e seu armazenamento de jogadores; mapear eventos equivalentes; aplicar a lógica de ranking/STOP/Quiz do `server.mjs` no backend existente; incorporar o painel do `public/app.js` e estilos no frontend; adaptar os testes `tests/games.test.mjs` à infraestrutura anterior e validar em TV + Android.
