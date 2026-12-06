# Suporte mobile

O Pátio Solar usa a mesma sessão Rapier e os mesmos sistemas de movimento, combate e Game Feel no desktop e no mobile. A entrada touch está disponível em navegadores com Pointer Events, WebGL 2 e WebAssembly. Em dispositivos híbridos, a ativação por toque usa a interface mobile e mantém teclado e arraste com mouse funcionais. Um toque na arena durante uma partida de desktop muda o modo e libera o Pointer Lock.

## Jogar

Toque em **Jogar** com o aparelho na horizontal. O navegador pode autorizar tela cheia e bloqueio em landscape. A arena também funciona na área útil da janela quando alguma dessas APIs está indisponível. Em retrato, o jogo solicita rotação. Se uma partida já estiver em andamento, ela passa para pausa e **Continuar** aparece ao voltar para landscape.

| Controle                      | Ação                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Joystick                      | Ajusta a direção e a amplitude do movimento. Toque no joystick fixo ou na zona de movimento no modo flutuante.                                                 |
| Área livre oposta ao joystick | Arraste para olhar. Solte e reposicione o dedo para continuar.                                                                                                 |
| Pulo                          | Salto terrestre, salto aéreo, bunny hop, wall jump e slam bounce, conforme os contatos e as janelas da sessão.                                                 |
| Dash                          | Usa uma carga na direção da intenção de movimento ou no rumo da câmera quando o joystick está neutro. Cada segmento mostra a recarga de uma carga.             |
| Slide / Ground Slam           | No chão, segure para abaixar e deslizar com velocidade suficiente. No ar, pressione para mergulhar. Mantenha o toque na aterrissagem para a transição a slide. |
| Tiro                          | Dispara uma vez por toque, respeitando cadência e munição. O carregador vazio dispara o feedback de acionamento vazio e inicia a recarga.                      |
| Mira (ADS)                    | Segure para usar a luneta. Arraste no botão para ajustar a câmera com a sensibilidade em ADS enquanto segura a mira.                                           |
| Recarga                       | Toque para iniciar. Toque novamente quando o marcador cruzar a janela listrada ou dourada para obter recarga boa ou perfeita.                                  |
| Pausa                         | Abre o menu para continuar, reiniciar, configurar ou voltar ao menu principal.                                                                                 |

Os jump pads são automáticos. A velocidade fica no topo esquerdo, a pausa e a munição no topo direito. A mira e a barra de recarga ficam na região central. O nome da habilidade aparece por um intervalo curto após a execução. Os controles ficam dentro da área segura calculada pelo navegador.

Abra **Configurações → Mobile** para ajustar sensibilidades por eixo, opacidade, tamanho padrão, joystick, zona morta, mão dominante, vibração disponível no navegador e qualidade gráfica. Em **Editar layout**, arraste cada controle na prévia ou use as setas do teclado quando o controle estiver em foco. O controle selecionado pode ser redimensionado. **Restaurar layout padrão** restaura as posições e as escalas individuais. Combine posições mais altas e baixas para distribuir dedos de apoio. No modo canhoto, a câmera, a zona flutuante e o layout são espelhados.

As preferências touch usam `tsf.mobile`, com envelope de versão 1. Valores inválidos usam o padrão ou são limitados ao intervalo aceito. O jogo recalcula a posição efetiva na área segura quando muda a viewport. Perfis de layout da implementação mobile anterior mantêm as posições e escalas salvas. Tiro, Mira e Recarga recebem suas posições padrão e passam pela mesma resolução de colisões. O editor reserva espaço para o HUD, a mira e os controles vizinhos. Sensibilidade do mouse e perfil gráfico desktop ficam no registro original. Volume, FOV, intensidade geral da câmera, sensibilidade em ADS e opções de combate e acessibilidade são compartilhados.

## Entrada e ciclo de vida

`InputManager` combina `KeyboardMouseInput` e `TouchInput` por ações semânticas. `ActionBuffer` associa cada ação às origens que a mantêm e preserva bordas entre ticks. `InputManager.read` fornece um `InputFrame` com movimento, disparo, ADS e recarga. `Session` consome o mesmo frame em ambos os modos. O teclado direcional tem precedência quando produz uma direção. O joystick usa amplitude radial entre a zona morta e o limite, com diagonal unitária. O controlador comum converte a amplitude em aceleração e velocidade de cruzeiro usando os parâmetros existentes.

Cada gesto touch conserva seu papel do início até a liberação. O primeiro deslocamento de câmera parte da coordenada inicial do dedo. Joystick, câmera, botões de movimento e botões de combate aceitam dedos independentes. A área livre de câmera tem prioridade sobre o arraste do botão Mira. A captura mantém o gesto quando o dedo sai do alvo. `pointercancel` e `lostpointercapture` liberam a origem e descartam a borda ainda não processada. Movimentos do joystick e feedback de pressão atualizam os elementos do HUD diretamente. React recebe os recursos de gameplay no snapshot regular, a até 12 Hz e atualiza o HUD a até 30 Hz durante ADS e recarga.

O motor pausa por perda de foco, aba oculta, saída da tela cheia mobile, mudança para retrato e perda de contexto WebGL. O redimensionamento da superfície também limpa os gestos ativos. A retomada exige uma ação explícita e parte com entrada e relógio limpos. A recuperação gráfica conserva sessão, câmera, arena e recursos da simulação. O motor limpa ADS e suspende o áudio durante a pausa. A recarga conserva seu progresso. Ao reiniciar, a sessão restaura munição, ADS, bônus e alvos. Um gesto explícito reativa o áudio.

## Renderização mobile

| Perfil      | Alvo de renderização        | DPR interno inicial máximo | Sombras e cenário                                          |
| ----------- | --------------------------- | -------------------------- | ---------------------------------------------------------- |
| Baixo       | 30 FPS                      | 0,80                       | Sem sombra dinâmica. Uma camada decorativa do horizonte.   |
| Equilibrado | 60 FPS                      | 1,25                       | Mapa de sombra simples de 1024². Duas camadas decorativas. |
| Alto        | Até 120 FPS conforme a tela | 1,80                       | Sombra filtrada de 2048². Três camadas decorativas.        |

O DPR efetivo respeita o dispositivo e o limite configurado. **Auto** começa em Equilibrado. O governador mede intervalos reais do RAF e tempo de trabalho dos frames desenhados em janelas de 1,5 s. Reduz o DPR após duas janelas de pressão. Recupera resolução após quatro janelas de folga. No modo Auto, muda para o perfil inferior após pressão sustentada no limite mínimo e para o superior após seis janelas de folga no limite máximo. A seleção manual fixa o perfil e mantém o ajuste de resolução dentro de seus limites. A depuração mostra o perfil efetivo e o DPR. O tempo de trabalho medido é uma estimativa do custo na thread principal.

A simulação segue a 60 Hz em todos os perfis. O RAF continua alimentando o relógio fixo quando um frame visual é omitido. A arena reaproveita materiais, geometria e instâncias estáticas com frustum culling do Three.js. O desenho do menu é acionado por mudanças. Os perfis preservam geometria jogável, marcações, jump pads, alvos e sinais de combate. O perfil também ajusta a densidade das partículas e a apresentação do flash da arma. O áudio sintetizado usa o mesmo gerenciador para movimento e combate. A interface inicial é carregada antes do motor 3D. Three.js e Rapier usam chunks próprios, e Rapier compat embute o WASM em seu bundle.

## Continuidade

A sniper, seus efeitos e seus modificadores usam os contratos compartilhados descritos em [COMBAT](COMBAT.md) e [GAME_FEEL](GAME_FEEL.md). O dano cinético e os Trickshots podem combinar disparos touch com saltos, dash, slide, ground slam e os jump pads da arena.

Hordas, bosses, sobrevivência e combos podem publicar valores derivados no snapshot. Cartas e resultados podem entrar como estados da interface com ações de toque acessíveis. A interface continua vinculada a uma única sessão, e o renderizador consome qualidade gráfica de forma independente das regras da partida.

## Validação e compatibilidade

- **Automatizada** — TypeScript strict, ESLint, Vitest e build de produção. A suíte cobre gesto analógico, câmera, bordas, múltiplos IDs, cancelamento, persistência, limites do layout e relação entre frequência de renderização e passo físico.
- **Emulada** — Playwright em Chromium Linux com SwiftShader e touch, nas dimensões 640 × 360, 740 × 360, 800 × 360, 844 × 390 e 932 × 430. Os testes verificam viewport, toque, controles simultâneos, perda de foco, rotação, layout, fallback das permissões e recuperação WebGL. Exercitam também tiro, ADS, dash simultâneo e recarga ativa durante pausa, retomada e reinício. A mesma suíte mantém os fluxos existentes de desktop.
- **Hardware físico** — Chrome Android, Safari iOS, frame time em GPU móvel, temperatura e bateria aguardam validação em aparelhos reais.
- **WebKit Linux** — A rede do ambiente bloqueou os domínios de download do navegador Playwright com HTTP 403. Para executar a parte portátil da suíte em uma máquina com acesso ao pacote, instale com `npx playwright install webkit` e rode `PLAYWRIGHT_WEBKIT=1 npm run test:browser -- tests/browser/mobile.spec.ts`. Os casos de múltiplos dedos usam CDP no Chromium.

A implementação das permissões de tela cheia, orientação e vibração varia por navegador. A renderização por software em ambiente emulado serve à validação funcional.

### Amostra de desempenho da integração

O Chromium 156 headless com SwiftShader executou o build de produção na viewport de 844 × 390, com DPR de dispositivo emulado de 2 e perfil Baixo. Em duas janelas consecutivas de cinco segundos, os intervalos de `requestAnimationFrame` tiveram os seguintes valores.

| Cenário           | FPS médio | Mediana |     P95 | Buffer ao fim da janela |
| ----------------- | --------: | ------: | ------: | ----------------------: |
| Arena parada      |      26,5 | 33,3 ms | 83,3 ms |               675 × 312 |
| Disparo e recarga |      28,0 | 33,2 ms | 83,2 ms |               548 × 253 |

O buffer passou de aproximadamente 0,80 para 0,65 de DPR. O resultado descreve a cadência do navegador com renderização por software. GPU móvel, consumo de bateria e desempenho térmico aguardam medição em aparelho.
