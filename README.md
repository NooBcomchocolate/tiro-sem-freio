# TIRO SEM FREIO

Sandbox FPS de navegador, single-player. Treine movimento e combate de sniper no **Pátio Solar**, uma arena industrial com pista de aceleração, rampas, passagem baixa, paredes alternadas e três jump pads. A etapa 02/04 acrescenta alvos de treino, dano cinético, penetração e recarga ativa ao conjunto de movimentação da arena. O patch 2.1 refina slide, bunny hop e colisões.

## Executar

Use Node.js 22.12 ou superior e npm. No diretório do repositório, execute

```bash
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite, normalmente `http://localhost:5173`. No desktop, clique em **Jogar** para capturar o mouse. No celular, coloque a tela na horizontal e toque em **Jogar**. O jogo utiliza WebGL 2 e WebAssembly. A opção **Tela cheia** é independente da captura. Se o navegador recusar o Pointer Lock, segure um dos botões de mira ou disparo e arraste para olhar. Nesse modo, o clique esquerdo curto dispara ao soltar.

## Controles

| Controle       | Ação                                                  |
| -------------- | ----------------------------------------------------- |
| W, A, S, D     | Acelerar na direção escolhida                         |
| Mouse          | Olhar                                                 |
| Espaço         | Saltar. No ar, saltar da parede ou usar o salto aéreo |
| Shift esquerdo | Dash na direção do movimento ou da câmera             |
| Ctrl esquerdo  | Ativar slide no chão ou no ar                         |
| Botão esquerdo | Disparar uma vez por acionamento                      |
| Botão direito  | Segurar para usar a mira telescópica                  |
| R              | Iniciar recarga ou fazer uma tentativa ativa          |
| Esc            | Pausar                                                |

No touch, use o joystick para mover, arraste a área livre do outro lado para olhar e combine **Pulo**, **Dash** e **Slide**. Abra **Configurações → Mobile** para ajustar o toque, editar o layout e escolher o perfil gráfico. Toque em **Tiro** para disparar, segure **Mira** para usar a luneta e toque em **Recarga** para recarregar. Consulte [MOBILE](docs/MOBILE.md) para detalhes e compatibilidade.

Comece pela pista central. Entre no pad com setas próximo às paredes laranja, aproxime-se de uma parede no ar e aperte Espaço para se afastar. Encadeie um dash para sair do corredor. O pad de alvo circular lança para cima. Para acumular velocidade, encadeie dash, slide e bunny hops e ajuste as curvas com os comandos direcionais no ar.

Da posição inicial, mire em frente para testar penetração na fila central. O alvo à esquerda serve para praticar tiros isolados. O alvo laranja à direita tem 600 pontos de vida e um núcleo dourado vulnerável. Há também um alvo móvel no fundo e alvos nos patamares. Os alvos retornam após três segundos.

A sniper usa cinco tiros por carregador e reserva infinita. Pressione **R** ou toque em **Recarga** e repita a ação quando o marcador cruzar a faixa alta dourada para obter +30% no próximo disparo. A faixa listrada concede recarga boa. Disparar ao tentar usar o carregador vazio também inicia uma recarga.

**Configurações** guarda sensibilidade, FOV, intensidade dos efeitos, volume, qualidade e depuração neste navegador. Em **Combate e acessibilidade**, ajuste a assistência de mira, recuo, tremor, pulso, hitstop e números de dano. O HUD combina recursos de movimento, munição e feedback de combate. Perder foco ou captura pausa a sessão.

## Verificação e produção

| Comando                | Resultado                                              |
| ---------------------- | ------------------------------------------------------ |
| `npm run typecheck`    | Valida o TypeScript em modo strict                     |
| `npm run lint`         | Executa ESLint                                         |
| `npm test`             | Executa testes de lógica, integração Rapier e timestep |
| `npm run build`        | Gera a aplicação estática em `dist/`                   |
| `npm run preview`      | Serve o build localmente                               |
| `npm run test:browser` | Testa desktop e touch no build com Playwright          |
| `npm run format`       | Formata fontes, testes e documentação com Prettier     |

Para a suíte de navegador, gere o build e instale o Chromium com `npx playwright install chromium`. Quem já tiver o navegador instalado pode indicar seu executável em `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. A suíte inicia seu próprio servidor na porta 4173. Os testes touch emulados cobrem cinco dimensões de landscape. O diretório `dist/` pode ser servido em um host de arquivos estáticos, inclusive em um subdiretório.

## Base técnica

TypeScript, Three.js, Rapier 3D, React, Vite, Vitest e Playwright. A física roda a 60 Hz. A câmera interpola a posição entre passos, e o React recebe snapshots do HUD a até 12 Hz e a até 30 Hz durante ADS e recarga. Fontes, áudio sintetizado, materiais e geometria utilizam recursos locais.

A movimentação inclui momentum, dash, slide, double jump, bunny hop, jump pads e wall jump. O roteiro das etapas seguintes e os contratos disponíveis estão em [ROADMAP](docs/ROADMAP.md). A organização do código está em [ARCHITECTURE](docs/ARCHITECTURE.md). As regras e os parâmetros de movimento estão em [MOVEMENT](docs/MOVEMENT.md).

As regras, eventos e extensões da sniper estão em [COMBAT](docs/COMBAT.md). Os efeitos, o áudio e os controles de acessibilidade estão em [GAME_FEEL](docs/GAME_FEEL.md).

Os contratos para cadastrar, substituir e remover inimigos, cartas, raridades e arenas estão no [guia de conteúdo da Etapa 3](docs/CONTENT.md).
