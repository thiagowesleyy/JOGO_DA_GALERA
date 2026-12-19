# Jogos Família — redesign para celular e televisão

Versão 1.2.0. Quiz, STOP e Desenho com placar acumulado e sincronização em tempo real. Esta atualização modifica a versão `jogos-familia-ranking-geral-stop-quiz.zip`; mantém o servidor Node.js, as APIs e as regras de pontuação.

## Iniciar

1. Extraia o ZIP e abra a pasta `jogos-familia-atualizado`.
2. Com Node.js instalado (requisito do projeto: versão 20 ou superior), execute `INICIAR_WINDOWS.bat`. Em outros sistemas, execute `npm start` na pasta do projeto.
3. No computador que executa o servidor, abra `http://localhost:3000` e escolha **Criar uma sala**.
4. Na TV e nos celulares, abra `http://IP-DO-COMPUTADOR:3000`. Exemplo: se o IPv4 do computador for `192.168.1.20`, abra `http://192.168.1.20:3000` nos outros aparelhos. Eles precisam conseguir acessar o computador pela rede. `localhost` nos outros aparelhos aponta para o próprio aparelho.
5. Na TV, escolha **Tela → Televisão**. No celular, deixe **Automático**, informe o código da sala e seu apelido. O botão **Convidar** também oferece o endereço para copiar.

O servidor escuta a porta 3000 por padrão. Restrições de rede/firewall do computador podem exigir configuração para que os outros aparelhos o alcancem. A TV precisa de um navegador ou de uma tela espelhada a partir do computador.

## O que mudou

- Identidade visual com fundo escuro, Quiz em verde, STOP em coral e Desenho em azul.
- Celular com uma coluna, alternativas maiores, campos com rótulos e líder compacto. **Ver placar completo** expande os demais participantes.
- TV com código da sala ampliado, placar lateral e texto maior. O seletor de modo funciona independentemente da resolução física do painel.
- Modo Automático usa o layout TV a partir de 1500 CSS pixels; tamanhos menores usam o layout responsivo. A escolha manual fica salva neste navegador.
- Setas navegam entre controles no modo TV. Enter/OK aciona botões; inputs e selects mantêm as teclas nativas. Esc fecha o convite, volta de uma configuração à rodada ou sai da tela cheia pelo comportamento do navegador.
- Botão de tela cheia quando disponível; alguns navegadores de televisão podem não oferecer essa função.
- Estado de conexão visível; SSE tenta reconectar automaticamente. O apelido não é apagado quando outro jogador entra durante seu preenchimento.
- Configurações abertas não são fechadas por atualizações da rodada; foco de controles é preservado quando possível.
- Telão aberto com `host=1` usa a função de organizador, sem assumir a identidade de um jogador salva no mesmo navegador. Isso evita mostrar a palavra do desenhista no telão após recarregar.
- Nova rodada do STOP só fica disponível após pontuar. O botão de STOP aguarda o envio dos campos antes de encerrar a rodada.

## Regras mantidas

Quiz: 100 pontos por acerto e até 50 de bônus por velocidade; erros identificados por nome. STOP: 10 pontos por resposta válida exclusiva, 5 por repetida, zero por inválida/vazia e penalidade única de −20 para quem pediu STOP e teve uma resposta invalidada. Desenho: 100 pontos para quem adivinha e 30 para quem desenhou. O ranking soma os três jogos.

Os pontos da sala ficam em `data/rooms.json`. Para atualizar uma instalação em uso, pare o servidor e mantenha sua pasta `data`; não a substitua por dados de outra instalação. O pacote distribuído contém apenas `data/.gitkeep`, sem as partidas de teste. As credenciais de organizador/jogador ficam neste navegador; use o link original com `host=1` para retomar o telão no navegador que criou a sala.

## Escopo da base

Esta versão contém os **três jogos acima e 26 perguntas demonstrativas**. O redesign não acrescenta milhares de perguntas nem os jogos Mímica/Cinco Imagens de outras versões. A nota `INTEGRACAO-PROJETO-ANTERIOR.md` registra o contexto da implementação anterior; este pacote atualiza diretamente a base de ranking/STOP/Quiz disponível.

## Verificação

`npm test` executa os quatro testes do projeto, que cobrem pontuação, penalidade do STOP, duplicação de ações, palavra privada e persistência. JavaScript validado com `node --check`. Fluxos também exercitados em navegador com dois participantes sintéticos, TV e celular em páginas distintas.

Consulte `VALIDACAO_REDESIGN.md` para cenários e limites da conferência, e `DESIGN.md` para decisões de layout e tokens. O teste em televisão física, controle remoto real, teclado virtual Android/iOS, leitores de tela e tela cheia ainda deve ser feito no aparelho de destino.

Não houve publicação de uma versão hospedada nem geração de APK nesta atualização.
