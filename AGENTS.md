# TIRO SEM FREIO

## Estrutura

- Mantenha a simulação em TypeScript strict e use metros, segundos e m/s. Rotacione a câmera em radianos internamente e apresente o FOV em graus.
- O GameEngine compõe os sistemas e controla o ciclo de vida. A Session possui o mundo físico, o controlador de movimento, o combate e os alvos. O React compõe menus, configurações e HUD.
- Separe definições de arena, colliders, detecção de interações e representação visual. Atualize a definição compartilhada quando alterar uma superfície jogável.
- Preserve módulos pequenos com responsabilidades identificáveis. Adicione módulos de gameplay quando a etapa correspondente exigir seu comportamento.

## Alterações na simulação

- Execute lógica física e temporizadores de habilidades apenas no passo fixo. O render pode interpolar e ler a simulação.
- Consuma ações semânticas. Os adaptadores de teclado, mouse e touch alimentam o mesmo InputManager, que entrega intenção de movimento e comandos de combate à sessão.
- Coordene a escrita de velocidade em PlayerMovementController. Resolva prioridades antes da movimentação da cápsula e trate o resultado das colisões depois.
- Centralize parâmetros de movimento em `src/config/game.ts` e de combate em `src/config/combat.ts`. A Session recebe a configuração efetiva. Ajustes temporários de desenvolvimento vivem na instância e são descartados ao recarregar.
- Prefira chamadas de métodos para operações de cada tick. Use GameEvents para acontecimentos discretos com payload tipado. Guarde e execute os cancelamentos das inscrições.
- Preserve as cinco sequências de integração documentadas em MOVEMENT. Inclua uma regressão específica ao corrigir consumo duplicado, perda de momentum ou colisões.

## Continuidade do combate

- Preserve `WeaponController`, `ActiveReload`, `Hitscan`, `DamageResolver` e os eventos de combate. Componha entidades com `DamageReceiver` e regiões e registre suas hitboxes na consulta espacial existente.
- Use a velocidade horizontal do deslocamento resolvido pela cápsula no contexto do disparo. Consuma snapshots e eventos de movimento para novas classificações.
- Use uma `DamageAction` para cada ação raiz. Crie origens secundárias pelo método `secondary`, carregue a mesma ação e use o identificador da vida ao consumir eliminações. Aplique atributos por `WeaponModifier` e dano por `DamageModifier`.
- Apresente áudio, animações, HUD e hitstop a partir dos fatos da simulação. A direção do disparo usa a câmera lógica da sessão, e o FOV é composto em `FirstPerson`.
- Cubra as sequências da fundação e as combinações de combate documentadas em MOVEMENT. COMBAT e GAME_FEEL descrevem a ordem de modificadores e os pontos de extensão.

## Recursos e persistência

- Cada sistema é responsável por encerrar suas assinaturas, listeners e recursos. Um único GameEngine possui o RAF. Reiniciar reposiciona o jogador e recompõe os recursos da sessão sobre a arena existente.
- Reutilize materiais, geometrias e instâncias estáticas. Libere buffers, texturas, materiais, observadores, áudio e mundo Rapier no encerramento.
- Guarde apenas preferências persistentes em localStorage. Valide dados antigos, corrompidos e indisponibilidade de armazenamento.
- Inspecione mudanças existentes com Git antes de editar. Alterações destrutivas exigem justificativa e autorização. Preserve o histórico e os arquivos do usuário.

## Verificação

1. Execute `npm run typecheck`, `npm run lint` e `npm test`.
2. Execute `npm run build`. Para mudanças de UI, inputs ou ciclo de vida, execute também `npm run test:browser` sobre esse build.
3. Valide retorno ao menu, pausa, perda de captura e múltiplos reinícios. Ao modificar a física, compare as cadências de 30, 60 e 144 FPS e exercite as combinações com colliders reais.
4. Atualize os documentos relevantes. Registre o ambiente testado, resultados observados e lacunas de verificação.

## Entrada touch e validação mobile

- Registre ações semânticas em `src/config/game.ts`. O adaptador touch registra controles disponíveis em `src/input/touchControls.ts`. Mantenha o HUD ligado a estados e recursos derivados da sessão.
- Trate captura, cancelamento e liberação por Pointer ID. Preserve bordas até o consumo pela simulação e limpe a entrada em interrupções. Mantenha as mudanças visuais contínuas dos gestos fora do React.
- Persista preferências touch no registro versionado `tsf.mobile`. Guarde coordenadas relativas à área segura e valide tamanho e colisões com o HUD ao carregar ou editar o layout.
- Aplique os perfis mobile no renderizador. Preserve o passo fixo, a quantidade de entidades e sinais visuais relevantes para gameplay.
- Execute a suíte Playwright touch nas cinco dimensões de `docs/MOBILE.md`. Registre separadamente validações emuladas, verificações em hardware físico e lacunas de compatibilidade.
