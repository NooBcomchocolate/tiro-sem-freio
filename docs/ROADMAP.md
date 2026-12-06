# Roteiro do MVP

| Etapa                              | Estado       | Entrega e contratos de continuidade                                                                                                                                                             |
| ---------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01 · Fundação e movimentação       | Implementada | Pátio Solar jogável, oito mecânicas, pausa e reinício, HUD, preferências e diagnóstico. Session, PlayerInputSource, Contacts, GameEvents, Arena e MovementTuning sustentam as extensões.        |
| 02 · Combate e game feel           | Pendente     | Incorporar a sniper e os sistemas de disparo e impacto. Usar o rumo da câmera, o mundo de consultas Rapier e eventos discretos. Conservar os encadeamentos de movimento ao incluir ações novas. |
| 03 · Hordas e progressão roguelike | Pendente     | Adicionar inimigos, ondas e construção de builds. Integrar novos estados da partida e modificadores de atributos pelos contratos existentes.                                                    |
| 04 · Polimento e publicação        | Pendente     | Balancear com playtest em hardware real, comparar navegadores e perfis gráficos, revisar acessibilidade e preparar a distribuição definitiva.                                                   |

## Infraestrutura mobile

A fundação inclui suporte touch para as oito mecânicas, HUD responsivo, layout persistente e qualidade adaptativa. Na etapa 2, conecte disparo, ADS e recarga ativa ao buffer de ações e aos controles configuráveis. Na etapa 3, use os snapshots e os estados responsáveis por pausa e menus para incorporar HUD de ondas, sobrevivência, cartas e resultados. A etapa 4 inclui validação em Chrome Android e Safari iOS físicos, desempenho em GPUs móveis e ergonomia em sessões prolongadas. Consulte [MOBILE](MOBILE.md) para os contratos e a cobertura atuais.

## Verificação da fundação

A suíte Vitest exercita a física a 30, 60 e 144 FPS, as cinco combinações, colisões em cantos e sob tetos, recarga independente, postura segura, consumo de saltos, estado, eventos e reinício. A suíte Playwright abre o build estático em Chromium e percorre menu, captura, movimento, pausa, preferências, tela cheia, reinícios e retorno ao menu. Também exercita a recusa das APIs do navegador.

O contexto de validação gráfica foi Chromium com renderização por software. A medição de FPS em GPU dedicada e os testes em Firefox e Safari ficam pendentes. O pacote Rapier compat inclui o WebAssembly no JavaScript. Isso aumenta o download inicial e permite carregar o projeto como aplicação estática autocontida.
