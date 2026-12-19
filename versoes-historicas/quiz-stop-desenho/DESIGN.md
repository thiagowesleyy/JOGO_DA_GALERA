# Direção de design

Modo: REDESIGN. Orientação aplicada: Master Design Engineering 1.0, fornecida no arquivo `master-design-engineering-v1.0.zip`. Stack preservada: HTML, CSS, JavaScript e Node.js, sem dependências adicionais.

## Decisão

| Direção considerada | Adequação | Decisão |
|---|---|---|
| Arcade roxo da base | Mantém continuidade, mas muitas superfícies e efeitos concorrem com a rodada | Preservar estrutura e comportamentos; simplificar a apresentação |
| Sala de jogos com cores por jogo | Ajuda a identificar o jogo, funciona no ambiente noturno e permite contraste forte | Escolhida: base escura, verde/coral/azul, tipografia de sistema |
| Tabuleiro claro | Familiar e legível, mas o grande fundo branco ficaria muito luminoso no telão à noite | Reservar branco para a área de desenho |

As escolhas são decisões de projeto; não representam pesquisa com usuários nem garantia científica de preferência.

## Jornadas

Tela inicial → criar sala na TV → convidar → jogador informa código/apelido → organizador seleciona jogo → jogadores respondem/desenham → servidor pontua → placar geral é atualizado. Erros de API aparecem como mensagem de estado. O convite pode ser copiado manualmente quando a área de transferência não estiver disponível.

O telão concentra pergunta/desenho, letra do STOP e placar. No telefone, respostas e campos ocupam a largura; a liderança continua visível em um resumo expansível. A escolha manual de modo cobre TVs cujo viewport CSS é menor que a resolução física.

## Tokens

| Papel | Cor |
|---|---|
| Fundo | `#11171B` |
| Superfície | `#1A2328` |
| Texto | `#F6F5EE` |
| Texto secundário | `#B1BDC3` |
| Ação e Quiz | `#D6F874` |
| STOP | `#FF9D85` |
| Desenho | `#96DFF1` |
| Líder | `#F7CD70` |
| Foco | `#FFFFFF` |

Fonte: Trebuchet MS com fallbacks de sistema. Bordas de 10–20 px, espaço em múltiplos de 4/8 quando apropriado. Controles de toque geralmente têm pelo menos 44 CSS pixels de altura; checkboxes têm 24 pixels e toda a linha associada é clicável. Foco por contorno, sem depender de hover. Estados de acerto/erro combinam texto, ícone, borda e cor. Sem fontes, imagens ou scripts de terceiros.

## Implementação

`public/index.html`: estrutura de entrada, seletor de modo e informações da sala. `public/style.css`: tokens, layouts, estados, reflow e variante de TV. `public/app.js`: renderização, papéis de tela, foco direcional, resumo do placar e feedback de conexão. `server.mjs`: apenas suporte aos parâmetros de inicialização `--port` e `--host` para a prévia, sem mudanças nas regras dos jogos.

A matriz de QA usa viewports CSS, sem presumir que um painel 4K apresenta 3840 CSS pixels. Navegação com setas foi simulada; o comportamento do controle remoto e do botão voltar do aparelho depende do navegador e requer teste físico.
