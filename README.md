# Tiro Sem Freio

Sandbox FPS de navegador, single-player. A etapa 1 acontece no **Pátio Solar**, uma arena industrial com pista de aceleração, rampas, passagem baixa, paredes alternadas e três jump pads. O objetivo atual é dominar o percurso e combinar as oito mecânicas de movimentação.

## Executar

Use Node.js 22.12 ou superior e npm. No diretório do repositório, execute

```bash
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite, normalmente `http://localhost:5173`. No desktop, clique em **Jogar** para capturar o mouse. No celular, coloque a tela na horizontal e toque em **Jogar**. O jogo utiliza WebGL 2 e WebAssembly. A opção **Tela cheia** é independente da captura. Se o navegador recusar o Pointer Lock, segure o botão do mouse e arraste para olhar.

## Controles

| Controle       | Ação                                                  |
| -------------- | ----------------------------------------------------- |
| W, A, S, D     | Acelerar na direção escolhida                         |
| Mouse          | Olhar                                                 |
| Espaço         | Saltar. No ar, saltar da parede ou usar o salto aéreo |
| Shift esquerdo | Dash na direção do movimento ou da câmera             |
| Ctrl esquerdo  | Abaixar ou deslizar no chão e mergulhar no ar         |
| Esc            | Pausar                                                |

No touch, use o joystick para mover, arraste a área livre do outro lado para olhar e combine **Pulo**, **Dash** e **Slide / Ground Slam**. Abra **Configurações → Mobile** para ajustar o toque, editar o layout e escolher o perfil gráfico. Os controles de combate chegam com a etapa 2. Consulte [MOBILE](docs/MOBILE.md) para detalhes e compatibilidade.

Comece pela pista central. Entre no pad com setas próximo às paredes laranja, aproxime-se de uma parede no ar e aperte Espaço para se afastar. Encadeie um dash para sair do corredor. O pad de alvo circular lança para cima. Para praticar o slam bounce, salte, aperte Ctrl no ar e toque em Espaço perto do impacto.

**Configurações** guarda sensibilidade, FOV, intensidade dos efeitos, volume, qualidade e depuração neste navegador. O HUD exibe velocidade horizontal, cargas de dash, salto aéreo e a última habilidade. Perder foco ou captura pausa a sessão.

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

TypeScript, Three.js, Rapier 3D, React, Vite, Vitest e Playwright. A física roda a 60 Hz. A câmera interpola a posição entre passos, e o React recebe snapshots do HUD a até 12 Hz. Fontes, áudio sintetizado, materiais e geometria utilizam recursos locais.

A etapa 1 inclui momentum, dash, slide, double jump, bunny hop, jump pads, wall jump e ground slam. O roteiro das etapas seguintes e os contratos disponíveis estão em [ROADMAP](docs/ROADMAP.md). A organização do código está em [ARCHITECTURE](docs/ARCHITECTURE.md). As regras e os parâmetros de movimento estão em [MOVEMENT](docs/MOVEMENT.md).
