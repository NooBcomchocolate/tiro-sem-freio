# Conteúdo da Etapa 3

A composição da sobrevivência está em `src/run/content.ts`. `runContent` reúne os registros de inimigos, cartas, raridades e as regras opcionais das ondas. O registro de arenas fica em `src/world/arenas/catalog.ts`. Componha os módulos de conteúdo antes de montar a aplicação. Use IDs estáveis. Substitua a definição inteira ao reutilizar um ID. Cada run copia as entradas dos registros ao iniciar. Os objetos de definição são compartilhados e devem ser tratados como imutáveis.

## Inimigos

1. Exporte um objeto `EnemyDefinition`. Declare HP, custo inteiro positivo, onda de estreia, raio, altura, velocidade, alcance, dano e tempos de preparação e recuperação. A altura da cápsula deve ser pelo menos o dobro do raio.
2. Em `decide`, retorne a intenção e, opcionalmente, a chave de um ataque da própria definição. Os handlers de `attacks` operam no passo fixo. Podem consultar navegação e vizinhos, lançar projéteis e aplicar dano. Para ataques contínuos, inicie a fase de ataque, defina sua duração e retorne a função que executa por tick. Ela pode sinalizar conclusão antes do prazo. Estado individual pertence à vida do inimigo. `extraRegions` e `defense` permitem regiões de impacto e modificadores defensivos.
3. Use `model(pose)` para peças instanciadas e animação procedural. Para um modelo Three.js próprio, use `createVisual(enemy)` e retorne `root`, `animate` e `dispose`. A horda visual interpola posição e orientação. O criador libera recursos exclusivos, mixers e referências a assets compartilhados. `visualRadiusScale` habilita culling de peças procedurais quando o autor conhece um limite conservador de tamanho.
4. Cadastre com `runContent.enemies[id] = definition`. Atribuir outra definição substitui a anterior. `delete runContent.enemies[id]` remove o arquétipo das próximas runs. `event`, `boss` e `bossName` configuram evento e chefe. Havendo vários chefes elegíveis, o diretor usa o primeiro na ordem de cadastro.

O diretor deixa de gastar o saldo quando nenhum custo cabe nele. Uma tentativa bloqueada por inimigos vivos aguarda espaço. Em arenas compactas, a horda pode usar o ponto livre mais distante respeitando a separação física. Uma onda que termina sem conseguir materializar nenhum inimigo encerra a run com diagnóstico e sem recompensa.

## Cartas, raridades e sinergias

1. Exporte uma `CardDefinition` com nome, descrição, categoria, raridade, máximo de níveis, valor por nível e `effect`. Os IDs `heal`, `refill` e `dash` pertencem aos suprimentos.
2. Para atributos, reutilize `add` e `reduce` em `src/roguelike/effects.ts`, ou implemente `bonuses(stats, value, level)`. A build recalcula os bônus a partir da base após cada aquisição.
3. Para comportamento, use os callbacks de `CardEffect`. `acquired` executa a cada nível. `equip` executa uma vez e pode devolver o cancelamento de listeners. Uma fábrica `() => CardEffect` isola cooldowns e contadores por carta e por run. `ctx.run.build.level(id)` permite consultar sinergias e retorna zero para cartas ausentes.
4. `beginShot` prepara estado por disparo e devolve o callback por impacto. `impactOrder` ordena esses callbacks. `afterShot` recebe a ação e seus impactos. Crie dano secundário com a mesma `DamageAction`, `secondary` e o resolver do disparo. Há exemplos de ricochete, shockwave e impacto de slide em `src/roguelike/specialEffects.ts`.
5. Registre uma raridade com `runContent.rarities[id] = { weight, waveBonus, boss }`. Registre a carta com `runContent.cards[id] = definition`. Substitua pela mesma chave ou remova com `delete`. Para remover uma raridade, remova ou reclassifique também suas cartas. Oferta, HUD e lista da build usam os metadados da run.

## Arenas

1. Exporte uma `Arena` com nome, spawn do jogador, blocos e pads. Cada bloco produz geometria visual e collider. Use `colliders` para formas Rapier independentes e `targets` para treino.
2. Configure `navigation.spacing` se necessário. Para um grafo próprio, forneça `navigation.create(physics, arena)` retornando o contrato `NavigationField`, com descarte opcional. Para uma arena baseada em colliders externos, defina `navigation.bounds` em metros cobrindo toda a área jogável. A construção testa pisos em cada coluna e conecta superfícies vizinhas com desnível e volume livres. Para transitar entre andares, forneça um acesso contínuo compatível com a cápsula, como uma rampa.
3. `enemySpawns` restringe os pontos candidatos à região navegável. Omita o campo para usar os nós alcançáveis. `spawnDistance`, `killY` e `menuCamera` pertencem à arena.
4. Em `environment(drawing)`, componha iluminação, névoa e ambientação na cena da arena. O retorno pode fornecer uma luz direcional, malhas por nível de detalhe e uma função de encerramento. A cena local descarta geometrias, materiais e texturas de mapa que possui. Mantenha recursos de propriedade externa fora dessa árvore. Use o callback de encerramento para recursos adicionais.
5. Use `interactions(session)` para criar estado por sessão com `step(dt)` e `dispose()`. O reset encerra e recria a interação. O fluxo de simulação controla pausas e seleção de cartas.
6. Use `arenas.set(id, definition)` para adicionar ou substituir e `arenas.delete(id)` para remover. A primeira entrada é a arena inicial. Com mais de uma entrada, o menu exibe o seletor. Treinamento, sobrevivência, reinício e retorno ao menu usam a arena selecionada.

## Verificação

Execute `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` e `npm run test:browser`. Com Chromium do sistema, defina `PLAYWRIGHT_CHROMIUM_EXECUTABLE` para o executável. Os casos em `tests/content.test.ts` cobrem as APIs de produção no passo fixo. `tests/browser/content.spec.ts` monta a aplicação real com um catálogo de teste em um build temporário, seleciona a arena pelo menu e adquire a melhoria pelo touch. O build de distribuição usa apenas a entrada normal em `index.html`.
