# Arquitetura

## Propriedade dos sistemas

| Módulo                                 | Responsabilidade e contrato                                                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `core/engine/GameEngine.ts`            | Inicializa Rapier, mundo, renderizador, input e feedback. Possui o RAF, as preferências ativas e o snapshot público.                           |
| `core/state.ts` e `core/fixedClock.ts` | Validam transições e convertem tempo de render em passos de simulação.                                                                         |
| `core/Session.ts`                      | Ordena interações, decisões do jogador, postura da cápsula, deslocamento, impacto e respawn. Mantém a posição anterior para interpolação.      |
| `input/InputManager.ts`                | Compõe adaptadores de teclado/mouse e touch sobre um buffer semântico. Produz intenção direcional e ações do tick.                             |
| `physics/CapsuleWorld.ts`              | Constrói o mundo estático e o corpo cinemático. Resolve o movimento por varredura da cápsula, sondas de apoio, paredes e espaço para levantar. |
| `player/movement/`                     | Aplica intenção, atrito, impulsos e regras de recursos. Recebe consultas físicas pelo contrato Contacts.                                       |
| `world/arenas/` e `world/JumpPads.ts`  | Definem o percurso em dados e detectam a entrada em cada pad.                                                                                  |
| `rendering/` e `player/camera/`        | Constroem a cena, escolhem o enquadramento do menu, interpolam a câmera FPS e desenham as ferramentas físicas.                                 |
| `effects/Feedback.ts`                  | Converte eventos discretos em sinais sonoros e no indicador da última habilidade.                                                              |
| `ui/` e `services/preferences.ts`      | Apresentam menus e HUD e validam as preferências persistidas.                                                                                  |

## Fluxo de um frame

1. O RAF mede o intervalo e consulta a máquina de estados. Em PLAYING, o relógio acumula até 120 ms do intervalo recebido.
2. Para cada passo disponível de 1/60 s, o input fornece as ações pendentes. Uma borda de tecla ou toque só entra no primeiro tick que a consome.
3. A sessão verifica o pad de origem e entrega os contatos do passo anterior ao controlador. O controlador resolve as prioridades, atualiza cargas e calcula a velocidade.
4. O mundo testa a postura pretendida e varre a cápsula contra a geometria. O deslocamento acompanha a tangente da rampa durante o apoio. A sessão recebe contatos, processa impactos e verifica a altura de respawn.
5. Após até seis subpassos, o relógio descarta o atraso inteiro excedente. A fração restante interpola a câmera. Após uma interrupção extensa, o jogo pode avançar menos tempo simulado para evitar uma sequência ilimitada de atualizações.
6. O renderizador desenha a cena. Em PLAYING, o motor publica a velocidade e os recursos do HUD a até 12 Hz por `useSyncExternalStore`. React mantém o menu de configurações e outros estados de interface. Posição e velocidade completas só são copiadas para telemetria com debug ativo.

## Ciclo de vida

`INITIALIZING → MENU → PLAYING ⇄ PAUSED`. PLAYING e PAUSED podem voltar a MENU. Uma falha de inicialização ou renderização leva a ERROR. A tela de erro permite recarregar a aplicação. O tipo GameState e a tabela de transições concentram as futuras extensões.

**Pausa** limpa bordas e teclas mantidas, libera o cursor e congela cooldowns e simulação. A retomada parte de um acumulador zerado. **Reiniciar** recria o controlador e os bloqueios dos pads, restaura a cápsula normal e sincroniza sua posição anterior e atual. O mundo estático, o RAF e os listeners continuam pertencendo à mesma instância. **Encerrar** cancela RAF e observadores, remove listeners e inscrições, encerra o áudio e libera os recursos GPU e WASM.

No desktop, tela cheia e captura partem de cliques. A recusa de captura habilita visão por arraste. No touch, `TouchViewport` tenta tela cheia e landscape, com fallback para a viewport disponível e uma tela de rotação. Saída de captura, saída de tela cheia mobile, perda de foco, troca para retrato em mobile e ocultação da aba pausam a sessão. Uma perda de WebGL pausa a sessão e interrompe o RAF até o contexto ser restaurado.

## Eventos e extensões

O EventBus é síncrono e tipado pelo mapa GameEvents. `on` devolve um cancelamento idempotente. Eventos representam fatos já resolvidos. Contatos, consultas de espaço e a velocidade desejada são passados diretamente no passo de física.

- **Nova arena** — forneça posição de entrada, sólidos e pads por Arena. Marcação de pista, iluminação, paisagem e acabamento podem ser alterados separadamente. Identificadores de superfícies e pads devem ser estáveis.
- **Nova mecânica** — acrescente os dados de balanceamento, coordene sua prioridade no controlador e cubra transições com as habilidades existentes. Um modificador futuro pode fornecer MovementTuning à sessão.
- **Combate** — um sistema pode consultar a câmera e o mundo Rapier de uma sessão e assinar eventos discretos. PLAYER_GROUND_SLAMMED já transporta posição no mundo, normal e velocidade de impacto.
- **Interface** — acrescente ao snapshot um valor derivado que a interface realmente use. Evite inscrições por entidade ou atualizações React por passo físico.

## Renderização e diagnóstico

Paredes e acabamento repetidos são reunidos em InstancedMesh por material. O cenário estático compartilha materiais e textura procedural. A sombra direcional estática só precisa de atualização quando o perfil muda. No menu, a cena é redesenhada ao entrar, redimensionar ou alterar gráficos.

Baixa limita DPR a 0,8 e desliga sombras. Média limita a 1,25 e Alta a 1,8. No mobile, `MobileQuality` ajusta resolução efetiva com medições de frame time e controla a frequência de desenho dos perfis Baixo, Equilibrado e Alto. A física mantém o mesmo timestep. Os detalhes de entrada, renderização e layout estão em [MOBILE](MOBILE.md).

Ative **Depuração** em Configurações para exibir colliders, vetores de apoio/parede, posição, velocidades, estado, cargas, saltos, recargas e contagem de meshes e instâncias enviados ao render no frame. Frame time é uma média móvel e o custo físico é o total dos subpassos do frame. Os atalhos físicos `[` e `]` ajustam a velocidade base, e `-` e `=` ajustam a gravidade durante o jogo. Os mesmos valores podem ser editados no menu. Apenas a preferência de mostrar o painel é persistida.
