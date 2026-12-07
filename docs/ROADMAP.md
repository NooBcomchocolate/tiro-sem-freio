# Roteiro do MVP

| Etapa                              | Estado       | Entrega e contratos de continuidade                                                                                                                                                                 |
| ---------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 · Fundação e movimentação       | Implementada | Pátio Solar jogável, mecânicas de movimentação, pausa e reinício, HUD, preferências e diagnóstico. Session, PlayerInputSource, Contacts, GameEvents, Arena e MovementTuning sustentam as extensões. |
| 02 · Combate e game feel           | Implementada | Sniper hitscan, recarga ativa, dano cinético, penetração, Trickshots, alvos de treino e efeitos de combate. Consulte [COMBAT](COMBAT.md) e [GAME_FEEL](GAME_FEEL.md).                               |
| 02.1 · Refinamento                 | Implementada | Slide aéreo, direção do bunny hop, estabilidade sob rampas e penalidade proporcional de recarga. Consulte [MOVEMENT](MOVEMENT.md) e [COMBAT](COMBAT.md).                                            |
| 03 · Hordas e progressão roguelike | Pendente     | Adicionar inimigos, ondas e construção de builds. Integrar novos estados da partida e modificadores de atributos pelos contratos existentes.                                                        |
| 04 · Polimento e publicação        | Pendente     | Balancear com playtest em hardware real, comparar navegadores e perfis gráficos, revisar acessibilidade e preparar a distribuição definitiva.                                                       |

## Infraestrutura mobile

A fundação inclui suporte touch para as mecânicas de movimento, HUD responsivo, layout persistente e qualidade adaptativa. A etapa 2 está integrada ao touch. Disparo, ADS e recarga ativa usam o buffer de ações e os controles configuráveis. Na etapa 3, use os snapshots e os estados responsáveis por pausa e menus para incorporar HUD de ondas, sobrevivência, cartas e resultados. A etapa 4 inclui validação em Chrome Android e Safari iOS físicos, desempenho em GPUs móveis e ergonomia em sessões prolongadas. Consulte [MOBILE](MOBILE.md) para os contratos e a cobertura atuais.

## Verificação da fundação

A suíte Vitest exercita a física a 30, 60 e 144 FPS, as cinco combinações, colisões em cantos e sob tetos, recarga independente, postura segura, consumo de saltos, estado, eventos e reinício. A suíte Playwright abre o build estático em Chromium e percorre menu, captura, movimento, pausa, preferências, tela cheia, reinícios e retorno ao menu. Também exercita a recusa das APIs do navegador.

O contexto de validação gráfica foi Chromium com renderização por software. A medição de FPS em GPU dedicada e os testes em Firefox e Safari ficam pendentes. O pacote Rapier compat inclui o WebAssembly no JavaScript. Isso aumenta o download inicial e permite carregar o projeto como aplicação estática autocontida.

## Verificação do combate

A suíte de lógica e integração passou com 73 testes, incluindo os 23 da fundação. Os casos de combate cobrem os quatro resultados de recarga, as cinco sequências de movimento, a equivalência entre cadências, as regiões vulneráveis e a penetração com obstáculos. A suíte Chromium passa pelo disparo, ADS, HUD, recarga, pausa e reinício. TypeScript, ESLint e build de produção também foram verificados.

A inspeção do ADS no Chromium revelou que a lente 3D cobria o alvo. A transição agora abaixa a arma antes de completar o enquadramento da mira. As medições feitas no Chromium com SwiftShader e seus limites estão em [GAME_FEEL](GAME_FEEL.md).

## Verificação da integração

A validação da branch `integration/movement-combat-mobile` passou em TypeScript strict, ESLint, 82 testes Vitest e no build de produção. A simulação com Rapier da integração validou movimento e combinações com combate, incluindo as comparações a 30, 60 e 144 FPS. A suíte Playwright sobre o build passou com 16 testes no Chromium 156 com SwiftShader.

A cobertura touch inclui cinco resoluções landscape, área segura, layout salvo, DPR, rotação, troca de dispositivo híbrido, recuperação WebGL, pausa e reinício. O caso de integração de combate usa quatro dedos para joystick, ADS, dash e disparo, valida cancelamento de tiro pendente e conclui uma recarga perfeita após retomar a sessão.

A validação em Chrome Android e Safari iOS físicos e a medição em GPU móvel ficam pendentes. O download do WebKit do Playwright retornou HTTP 403. O build mantém o aviso de tamanho dos chunks Three.js e Rapier.

### Patch 2.1

A partir da `main` em `5bd4ce7`, os testes reproduziram um centro de colisão 40,5 cm acima da posição esperada após baixar a cápsula e o travamento ao tentar sair por baixo da rampa leste. O patch sincroniza a posição antes da varredura e permite recuar quando há contato com a face inferior.

TypeScript strict, ESLint, build de produção e 91 testes Vitest passaram. O Chromium 156 headless com SwiftShader passou pelos 16 cenários anteriores no build do patch e pelo novo cenário de slide aéreo com joystick e câmera touch. A cobertura de física inclui as curvas de 45°, 90° e 180°, o limite de 35 m/s após dash e slide, a rampa leste e a rejeição de um destino sobreposto. A validação em aparelhos físicos continua pendente.

## Continuidade para a etapa 3

Uma entidade hostil pode passar a receber dano com `DamageReceiver` e registrar suas regiões como os alvos de treino. Pontuação e cura podem consumir `TARGET_ELIMINATED` e identificar a origem e a vida da entidade. Os atributos e os comportamentos da sniper podem ser ajustados por `WeaponModifier`.

Ricochete e Shockwave entram como upgrades na etapa 3. Ambos reutilizam `DamageAction.secondary`, as consultas espaciais do mundo e o pipeline de dano. A ordem de processamento, os contratos de origem e os limites de encadeamento estão em [COMBAT](COMBAT.md).
