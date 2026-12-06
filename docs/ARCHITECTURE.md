# Arquitetura

## Propriedade dos sistemas

| Módulo                                 | Responsabilidade e contrato                                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `core/engine/GameEngine.ts`            | Inicializa Rapier, mundo, renderizador, input e feedback. Possui o RAF, as preferências ativas e o snapshot público.                                                           |
| `core/state.ts` e `core/fixedClock.ts` | Validam transições e convertem tempo de render em passos de simulação.                                                                                                         |
| `core/Session.ts`                      | Ordena interações, decisões do jogador, postura da cápsula, deslocamento, impacto e respawn. Mantém posição e altura do olho para interpolação e compõe os sistemas da sessão. |
| `input/InputManager.ts`                | Converte códigos de dispositivo em ações, normaliza diagonal, conserva bordas entre ticks e trata foco e captura.                                                              |
| `physics/CapsuleWorld.ts`              | Constrói o mundo estático e o corpo cinemático. Resolve o movimento por varredura da cápsula, sondas de apoio, paredes e espaço para levantar.                                 |
| `player/movement/`                     | Aplica intenção, atrito, impulsos e regras de recursos. Recebe consultas físicas pelo contrato Contacts.                                                                       |
| `world/arenas/` e `world/JumpPads.ts`  | Definem o percurso em dados e detectam a entrada em cada pad.                                                                                                                  |
| `rendering/` e `player/camera/`        | Constroem a cena, escolhem o enquadramento do menu, interpolam a câmera FPS e desenham as ferramentas físicas.                                                                 |
| `effects/Feedback.ts`                  | Converte eventos discretos em sinais sonoros e no indicador da última habilidade.                                                                                              |
| `combat/`                              | Coordena arma, ADS, recarga, consultas hitscan, origem de ações, dano e eventos.                                                                                               |
| `world/targets/`                       | Define, registra, move e rearma os alvos de treinamento e mantém sua representação visual.                                                                                     |
| `effects/combat/` e `audio/`           | Reproduzem fatos de combate, compõem a apresentação e administram recursos de áudio e GPU.                                                                                     |
| `ui/` e `services/preferences.ts`      | Apresentam menus e HUD e validam as preferências persistidas.                                                                                                                  |

## Fluxo de um frame

1. O RAF mede o intervalo e consulta a máquina de estados. Em PLAYING, o relógio acumula até 120 ms do intervalo recebido.
2. Para cada passo disponível de 1/60 s, o input fornece as ações pendentes. Uma borda de tecla só entra no primeiro tick que a consome.
3. A sessão avança seu relógio e as trajetórias dos alvos. Verifica o pad de origem e entrega os contatos do passo anterior ao controlador. O controlador resolve as prioridades, atualiza cargas e calcula a velocidade.
4. O mundo testa a postura pretendida e varre a cápsula contra a geometria. O deslocamento acompanha a tangente da rampa durante o apoio. A sessão recebe contatos, processa impactos e verifica a altura de respawn. O combate recebe a altura lógica do olho, a direção yaw/pitch, a velocidade horizontal do deslocamento resolvido e o estado de movimento. Resolve ADS, recarga e disparo nessa ordem.
5. Após até seis subpassos, o relógio descarta o atraso inteiro excedente. A fração restante interpola a câmera. Após uma interrupção extensa, o jogo pode avançar menos tempo simulado para evitar uma sequência ilimitada de atualizações.
6. A câmera combina velocidade, dash e ADS. O renderizador desenha a cena e a arma em passes próprios. Em PLAYING, o motor publica o HUD a até 12 Hz e a até 30 Hz durante ADS e recarga por `useSyncExternalStore`. React mantém o menu de configurações e outros estados de interface. Posição e velocidade completas só são copiadas para telemetria com debug ativo.

## Ciclo de vida

`INITIALIZING → MENU → PLAYING ⇄ PAUSED`. PLAYING e PAUSED podem voltar a MENU. Uma falha de inicialização ou renderização leva a ERROR. A tela de erro permite recarregar a aplicação. O tipo GameState e a tabela de transições concentram as futuras extensões.

**Pausa** limpa bordas e teclas mantidas, libera o cursor e congela cooldowns e simulação. A retomada parte de um acumulador zerado. **Reiniciar** restaura recarga, ADS, munição, alvos e efeitos. Recria o controlador e os bloqueios dos pads, restaura a cápsula normal e sincroniza sua posição anterior e atual. O mundo estático, o RAF e os listeners continuam pertencendo à mesma instância. **Encerrar** cancela RAF e observadores, remove listeners e inscrições, encerra o áudio e libera os recursos GPU e WASM.

A tela cheia e a captura do mouse partem de cliques. A recusa de tela cheia gera um aviso. A recusa de captura habilita visão por arraste. A saída da captura, a perda de foco e a ocultação da aba pausam a simulação.

## Eventos e extensões

O EventBus é síncrono e tipado pelo mapa GameEvents. `on` devolve um cancelamento idempotente. Eventos representam fatos já resolvidos. Contatos, consultas de espaço e a velocidade desejada são passados diretamente no passo de física.

- **Nova arena** — forneça posição de entrada, sólidos e pads por Arena. Marcação de pista, iluminação, paisagem e acabamento podem ser alterados separadamente. Identificadores de superfícies e pads devem ser estáveis.
- **Nova mecânica** — acrescente os dados de balanceamento, coordene sua prioridade no controlador e cubra transições com as habilidades existentes. Um modificador futuro pode fornecer MovementTuning à sessão.
- **Combate** — reutilize WeaponDefinition, WeaponModifier, DamageReceiver, DamageAction e DamageResolver. Eventos do disparo e da eliminação incluem o contexto congelado do tiro. Veja [COMBAT](COMBAT.md).
- **Interface** — acrescente ao snapshot um valor derivado que a interface realmente use. Evite inscrições por entidade ou atualizações React por passo físico.

## Renderização e diagnóstico

Paredes e acabamento repetidos são reunidos em InstancedMesh por material. O cenário estático compartilha materiais e textura procedural. A sombra direcional estática só precisa de atualização quando o perfil muda. No menu, a cena é redesenhada ao entrar, redimensionar ou alterar gráficos.

Baixa limita DPR a 0,8 e desliga sombras. Média limita a 1,25 e Alta a 1,8. Esses perfis só afetam renderização. A física mantém o mesmo timestep.

Ative **Depuração** em Configurações para exibir colliders, vetores de apoio/parede, posição, velocidades, estado, cargas, saltos, recargas e contagem de meshes e instâncias enviados ao render no frame. Frame time é uma média móvel e o custo físico é o total dos subpassos do frame. Os atalhos físicos `[` e `]` ajustam a velocidade base, e `-` e `=` ajustam a gravidade durante o jogo. Os mesmos valores podem ser editados no menu. Apenas a preferência de mostrar o painel é persistida.

Sensores de regiões ficam fora das consultas da cápsula e do wireframe físico geral. A depuração de combate tem controles independentes para raios, hitboxes, pontos vulneráveis e ordem de impacto. A cena de arma em primeira pessoa usa uma câmera própria sobre a cena do mundo. Veja [GAME_FEEL](GAME_FEEL.md).
