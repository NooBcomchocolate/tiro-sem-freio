# Combate do TIRO SEM FREIO

## Fluxo da sessão

A entrada fornece `Fire` no botão esquerdo, `Aim` no direito e `Reload` em R. Em touch, **Tiro**, **Mira** e **Recarga** alimentam as mesmas ações. Disparo e recarga consomem a borda de acionamento e ADS acompanha o botão mantido. A captura do mouse ou o arraste habilitam o jogo. No arraste, o clique esquerdo curto dispara ao soltar e o direito continua acionando ADS.

`Session` avança a 60 Hz. Após atualizar os alvos, resolver a cápsula e tratar o pouso, entrega o estado à camada de combate. `WeaponController` gerencia munição, cadência, ADS e instâncias de `ActiveReload`. `CombatSystem` monta o contexto do tiro, encadeia `Hitscan` e `DamageResolver` e emite os eventos. Pausar conserva o tempo simulado da recarga e dos cooldowns. Reiniciar limpa a arma, o bônus, os alvos e o contexto. Cair da arena reposiciona o jogador durante a mesma sessão de treino.

## Sniper e parâmetros experimentais

| Parâmetro              | Inicial                                                   |
| ---------------------- | --------------------------------------------------------- |
| Dano base              | 100                                                       |
| Carregador e reserva   | 5 e infinita                                              |
| Intervalo e alcance    | 0,65 s e 150 m                                            |
| Regiões                | Corpo 1×, cabeça 3× e núcleo do alvo resistente 4×        |
| Penetração             | Até 2 entidades, incluindo a primeira                     |
| Retenção de penetração | 70% por entidade anterior                                 |
| ADS                    | Transição de 140 ms e 300 ms para Quick-Scope             |
| Assistência de mira    | Raio de 0,10 m, ângulo máximo de 0,75°, opção de desligar |
| Trickshots recentes    | 450 ms para wall jump, enquanto no ar                     |
| High-Speed Shot        | 20 m/s                                                    |
| Recarga                | 1,8 s                                                     |

Os parâmetros ficam em `src/config/combat.ts`. `WeaponModifier.tune` recebe a definição em ordem crescente de prioridade, com ordem de registro nos empates. Pode ajustar dano, cadência, capacidade, recarga, crítico, alcance e penetração. `afterShot` roda nessa mesma ordem após os impactos primários. A configuração efetiva é calculada antes de usar a arma. Uma recarga em andamento conserva os parâmetros capturados ao iniciar. A duração total de uma falha é calculada desde o início do ciclo. Na configuração padrão, são 1,8 s nominais e 0,72 s de penalidade, totalizando 2,52 s. O HUD expande a linha do tempo para mostrar a faixa extra.

### Raio e regiões

O raio da câmera lógica parte da altura do olho resolvida no passo fixo e usa yaw e pitch. Movimento e ADS conservam a precisão. O FOV, o recuo do modelo, o shake e a trilha visual são tratados na apresentação.

O Rapier busca a primeira superfície sólida ignorando o próprio jogador. Uma segunda consulta percorre os sensores registrados até essa distância. Os impactos são ordenados por distância e deduplicados por entidade. Em empate, vale ponto vulnerável, cabeça, corpo e identificador estável da entidade. A superfície prevalece em empate com um sensor. A trilha termina no último alvo permitido, na superfície ou no alcance.

A assistência só tenta corrigir um disparo direto sem acerto. Uma consulta de forma estreita seleciona um candidato e limita a correção pelo ângulo, pelo raio e pela distância até o obstáculo no rumo original. O raio corrigido precisa atingir o candidato primeiro e passar pela mesma validação de linhas de visão. O ajuste acontece apenas no disparo.

### Recarga e bônus

| Resultado | Segunda pressão de R                         | Efeito                                                       |
| --------- | -------------------------------------------- | ------------------------------------------------------------ |
| Perfeita  | 65% a 80%, inclusive                         | Completa imediatamente. Próximo disparo válido recebe 1,30×. |
| Boa       | 55% a 90%, inclusive, fora da faixa perfeita | Completa imediatamente.                                      |
| Falha     | Fora das janelas                             | Acrescenta 40% da duração nominal efetiva.                   |
| Normal    | Aguarda o fim                                | Repõe o carregador.                                          |

Uma tentativa ativa é consumida por ciclo. Segurar a tecla ou o botão touch conserva apenas o primeiro acionamento. Recarga exige carregador incompleto e bloqueia disparos enquanto durar. Pressionar disparo com o carregador vazio inicia uma recarga e emite o evento de acionamento vazio. O bônus pendente é consumido por um disparo válido mesmo que ele erre. Uma recarga perfeita substitui o valor do bônus pendente, sem acúmulo.

As janelas são avaliadas pelo progresso nominal de `ActiveReload.progress`. O snapshot da arma oferece `reload.timeline` para acompanhar o ciclo inteiro e `reload.nominalShare` para posicionar as janelas e o início da penalidade na barra.

## Dano e origem

`DamageRequest` reúne receptor, região, dano base, fatores e `DamageContext`. A resolução aplica estes fatores na ordem

1. Dano base da arma e modificadores ofensivos.
2. Fator cinético `1 + clamp((velocidadeHorizontal − 10) / 25, 0, 1)`. O máximo inicial é 2×. A componente vertical fica fora do cálculo.
3. Bônus de recarga perfeita.
4. Multiplicador da região.
5. Retenção elevada ao índice de penetração, começando em zero, seguida de modificadores defensivos.

O valor mantém precisão de ponto flutuante. `DamageResult.finalDamage` é o dano calculado e `applied` é a vida removida. Os números do HUD arredondam o dano calculado, o que permite treinar multiplicadores em alvos com vida menor que o impacto. O fator cinético acompanha a velocidade derivada do deslocamento da cápsula após colisões.

`DamageAction` identifica a ação raiz e limita a mesma origem a uma aplicação por entidade. Uma origem secundária tem identificador próprio, pai e profundidade. A saúde chega a zero antes da emissão do evento de eliminação. Combine o identificador da entidade com sua vida (`life`) para reconhecer recompensas por eliminação mesmo após respawns.

## Eventos e Trickshots

| Evento                                                                                 | Dados                                                                                                                           |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `WEAPON_FIRED`                                                                         | ID, instante, origem e direção, arma e munição, dados de movimento, ADS, Trickshots, regiões ordenadas e fim da trilha.         |
| `WEAPON_DRY_FIRE`                                                                      | Arma, instante e carregador vazio.                                                                                              |
| `ADS_STARTED`, `ADS_ENDED`                                                             | Arma e instante da mudança.                                                                                                     |
| `RELOAD_STARTED`, `RELOAD_PERFECT`, `RELOAD_GOOD`, `RELOAD_FAILED`, `RELOAD_COMPLETED` | Progresso, tempo restante, arma, munição, resultado e instante.                                                                 |
| `HIT_CONFIRMED`, `CRITICAL_HIT`, `DAMAGE_APPLIED`, `TARGET_ELIMINATED`                 | Origem e profundidade, entidade e vida, região, ponto, direção e normal, dano, fatores, saúde e contexto de tiro quando houver. |

No-Scope corresponde a ADS solto. Quick-Scope corresponde ao começo do ADS dentro da janela. Airborne Shot, Dash Shot, Slide Shot, Wall Jump Shot e High-Speed Shot podem coexistir se seus estados forem verdadeiros. As classes servem como metadados.

## Alvos e próximos sistemas

O Pátio Solar inclui um alvo padrão a oeste do spawn, um resistente com núcleo vulnerável a leste, um móvel no fundo, três alinhados na pista central e dois nos patamares. Regiões são sensores. Cada alvo declara vida, posição, regiões e atraso de respawn. O móvel usa posição senoidal em tempo simulado. Um atraso nulo desativa respawn.

Futuros inimigos podem fornecer `DamageReceiver`, registrar suas hitboxes em `Session.hitboxes`, manter seu estado de vida e assinar a eliminação. Para Ricochete, um modificador pode ler o primeiro impacto do disparo em `afterShot`, consultar alvos no mundo Rapier, validar visibilidade e aplicar dano com uma origem de `action.secondary`. Para Shockwave, o mesmo gancho pode selecionar eliminações críticas e pesquisar uma região em torno do impacto. Ambos passam a ação original ao resolvedor, usam os eventos resultantes para efeitos e respeitam o limite atual de profundidade dois. Pontuações, curas, cartas e modificadores futuros podem usar esses contratos.
