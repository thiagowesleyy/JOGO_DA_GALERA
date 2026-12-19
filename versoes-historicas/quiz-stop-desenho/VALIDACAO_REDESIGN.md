# Validação do redesign

## Evidências observadas

- `npm test`: quatro testes passaram após as alterações; sem falhas. Execução Node.js 24.22.1.
- `node --check public/app.js`: passou.
- Navegador Chromium de teste; dados sintéticos `Teste Celular` e `Jogador QA`. Nenhuma partida de teste foi incluída no ZIP.
- Telão e controlador em páginas distintas, com estados atualizados por SSE.

| Cenário | Resultado observado |
|---|---|
| Criar sala, entrar com apelido e adicionar segundo participante | Sala criada e dois nomes no placar |
| Quiz Geografia/Fácil | Pergunta “Qual é a capital do Japão?”; escolha Tóquio pelo controlador; +137 pontos neste teste; atualização no telão |
| STOP com cinco categorias | Campos enviados pelo controlador; letra I; nome de quem pediu STOP exibido no telão |
| Invalidar a resposta Nome e finalizar STOP | +40 por quatro respostas e −20 uma única vez; total 157 após o Quiz |
| Foco após validar resposta | Controle invalidar permaneceu focalizado após nova renderização |
| Desenho | Palavra “borboleta” visível ao desenhista e ausente no telão antes do acerto |
| Traço compartilhado | Arrasto feito na área do telefone apareceu na área branca da TV |
| Acerto do Desenho | Jogador QA +100; artista +30; total do artista 187, preservando os pontos anteriores |
| Abrir/fechar placar no celular | Lista expandiu/recolheu, mantendo nome e pontuação do líder |
| Navegação por setas | ArrowRight levou o foco da aba STOP à aba Desenho no modo TV |
| Recarregar telão | Placar e rodada recuperados; palavra privada não exposta mesmo com jogador salvo no mesmo navegador de teste |

## Viewports

Frames com dimensões reais de layout dentro do navegador. A barra de rolagem clássica do ambiente consome 15 CSS pixels de largura, portanto a área útil é menor que a largura externa do frame.

| Frame | Área útil | Verificação |
|---|---|---|
| 320 × 568 | 305 px | Captura inspecionada e largura do documento igual à área útil |
| 375 × 812 | 360 px | Entrada, Quiz, STOP e Desenho exercitados; capturas inspecionadas |
| 430 × 932 | 415 px | Geometria: sem excesso de largura no documento |
| 768 × 1024 | 753 px | Geometria: sem excesso de largura no documento |
| 1280 × 720, modo TV | 1265 px | Captura inspecionada; pergunta/desenho e placar lateral; próximo desenho acessível |
| 1920 × 1080, modo TV automático | 1905 px | Captura inspecionada; área do desenho reajustada para preservar controles; botão próximo desenho terminou em y=1014, dentro do frame |

Em 320 px, controles visíveis amostrados: seletor de modo 44 px de altura, abas 54 px, alternativas cerca de 70 px, resumo expansível do ranking 44 px. A rolagem vertical permanece disponível para conteúdo longo, revisão de várias categorias e listas de participantes.

Contraste calculado entre pares de cores opacas: texto/superfície 14,61:1; secundário/superfície 8,32:1; texto escuro/botão verde 15,09:1. Bordas dos campos e alternativas reforçadas. Essa amostra não constitui certificação de acessibilidade.

Não foram observados erros de aplicação nos registros filtrados pela origem da prévia. Mensagens da extensão do navegador foram excluídas dessa observação.

## Limites

Não testados: televisão física e distância de leitura real; controle remoto real e botão voltar específico do fabricante; gestos de toque e teclado virtual Android/iOS; tela cheia em hardware; leitores de tela; auditoria automática completa WCAG/axe; desempenho de campo; carga com 50 jogadores; persistência dos campos de STOP após recarregar o controlador. Os quatro testes originais verificam a persistência de pontuação no servidor.

Os ajustes finais de tratamento de falha ao responder e de confirmação de envio antes do STOP receberam checagem de sintaxe e repetição da suíte do servidor; falha de rede real durante esses cliques não foi simulada no navegador.

Não se atribuiu nota agregada ou aprovação WCAG completa. Testes em frames e entrada com mouse/setas não equivalem a validação em aparelhos físicos.
