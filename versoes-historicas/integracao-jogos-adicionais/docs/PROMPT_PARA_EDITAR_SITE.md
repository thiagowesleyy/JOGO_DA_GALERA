# Solicitação direta para aplicar este pacote no projeto existente do Sites

Abra o projeto **Bora de Quiz** (`appgprj_6ae7d81f8ab081918140497103e72b83`) e integre os arquivos deste pacote no checkout existente, sem criar outro site. Preserve Quiz, Stop/Adedonha, jogo de desenho atual, banco de perguntas, histórico, usuários, links antigos, QR Codes, identidade visual roxo/amarelo e APK Android TV.

O pacote traz os motores de **Mímica Digital** (`mimica`), **Descubra o Impostor** (`impostor`) e **Telefone Sem Fio Desenhado** (`telefone`), as telas React, migração D1 aditiva, adaptador D1 e testes. Consulte o arquivo `docs/INTEGRACAO_SITES.md` antes de alterar a fonte.

Exigências: reutilizar a sala, código, QR Code, SSE, identidade e ranqueamento compartilhados; separar projeções de TV/anfitrião/jogador; nunca enviar palavra ou função do impostor a outro usuário antes do resultado; não confiar em papel informado pelo cliente; conciliação por versão no D1; sortear pelo servidor; suportar 3 celulares e TV conectados, reconexão, próximos rounds e atualização da TV Box. Mostrar somente jogos realmente implementados como disponíveis. Não criar backend separado e não substituir o site atual.

Valide todos os fluxos, preserve o Quiz e Stop, ajuste o layout da TV Box e publique a versão atualizada no mesmo domínio. Informe exatamente quais testes passaram, se o APK foi recompilado e se a publicação de produção realmente ocorreu.
