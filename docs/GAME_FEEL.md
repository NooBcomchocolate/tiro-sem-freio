# Game feel do TIRO SEM FREIO

## Câmera e arma

O modelo da sniper usa geometria low-poly original criada por código. O passe da arma usa câmera própria, com recuo de tiro, movimento de ferrolho e carregador, muzzle flash, bob ligado à velocidade resolvida, sway ligado à rotação da câmera e alinhamento com ADS. Os modelos dos alvos e sua fragmentação também são procedurais.

O FOV combina a preferência base com o deslocamento ligado à velocidade e ao dash. O zoom ADS é aplicado à tangente de metade desse FOV após a composição. A sensibilidade durante ADS tem controle próprio. O kick e o tremor de combate giram a câmera sobre o eixo óptico e dissipam com o tempo. A posição do olho é resolvida na simulação e interpolada para o render.

## Impacto e interface

A trilha começa no raio da câmera, ao lado do feedback do muzzle flash, e acompanha a penetração. Superfícies emitem faíscas. Impactos em alvos criam partículas e um flash na armadura. Eliminações emitem fragmentos geométricos que dissipam rapidamente, com diferenciação visual de acertos críticos.

Eliminações críticas ativam um pulso e suspendem por 40 ms a animação da arma, as trilhas e o movimento dos fragmentos. A física, recargas, cooldowns, input e o restante da renderização seguem seus relógios normais. Recarga perfeita usa pulso e som próprios. Os resultados da recarga são escritos na interface e as faixas da barra se distinguem pela altura, pelo padrão listrado e pela cor. Os indicadores de dano, hitmarker e Trickshots somem automaticamente.

Em Configurações, **Combate e acessibilidade** permite reduzir ou zerar recuo, tremor e pulso de combate individualmente. Também permite desligar hitstop, magnetismo e números de dano. Volume e intensidade dos efeitos de movimento continuam disponíveis. A qualidade gráfica altera DPR, sombras, partículas e flash, mantendo o mesmo estado de jogo. Em touch, o perfil efetivo do governador mobile também define a densidade de partículas e o flash.

## Áudio e recursos

`AudioManager` sintetiza disparo, acionamento vazio, recarga, resultado perfeito ou falho, acerto corporal, crítico, eliminação e impacto de superfície. O mesmo contexto sonoro atende os sinais de movimento. O clique ou toque em Jogar ou Continuar retoma o contexto de áudio. A pausa interrompe as vozes e suspende o contexto compartilhado. Osciladores, filtros e ruído são gerados localmente.

O pool mantém até seis trilhas e 144 partículas, mais cinco números de dano no HUD. A contagem de vozes é limitada a 12. Os alvos compartilham materiais e geometria. Os fragmentos usam uma malha instanciada e integração visual simples. Reinícios limpam o estado dos efeitos sem registrar novas inscrições. A desmontagem encerra áudio, listeners, geometrias, materiais, renderizador e mundo físico.

Novos efeitos podem assinar os fatos em `CombatEffects`, `CombatFeedback` ou `combatAudio`. Guarde e encerre cada inscrição. Em efeitos com instâncias, centralize o limite e o tempo de vida em `src/config/combat.ts` e restaure o pool no reinício. Os eventos devem carregar os dados usados pelo novo efeito desde o instante da simulação.

## Diagnóstico

Ative **Depuração** para inspecionar munição, cadência, progresso, dano cinético, último disparo, fatores, quantidade de impactos e efeitos ativos. Os ajustes temporários permitem variar os números principais da sniper e a duração da recarga. Há chaves independentes para desenhar o raio, as regiões, os pontos vulneráveis e a sequência de impactos. Os ajustes sobrevivem a um reinício dentro do mesmo jogo e são descartados ao recarregar a página.

## Medições no Chromium

No Chromium 156 headless com SwiftShader, viewport de 960 × 640, qualidade Baixa e DPR limitado a 0,8, foram registradas duas amostras de aproximadamente cinco segundos com a arena já carregada.

| Cenário                           | FPS médio | Mediana do frame | P95 do frame |
| --------------------------------- | --------: | ---------------: | -----------: |
| Parado, sem depuração             |       9,1 |         100,0 ms |     200,0 ms |
| Disparos e recarga, sem depuração |       9,2 |         100,0 ms |     183,3 ms |
| Disparos e recarga, com depuração |       8,7 |         116,6 ms |     166,6 ms |

A telemetria da terceira amostra apresentou mediana de 0,60 ms para o total de passos de simulação por frame observado. A amostra foi curta e mede esta máquina com renderização por software. Com esse custo de renderização, o limite de subpassos pode desacelerar o relógio simulado em relação ao relógio de parede. A experiência em GPU dedicada e a avaliação auditiva em equipamento real permanecem pendentes.

O build inclui cerca de 100,5 kB gzip de JavaScript de aplicação, 132,5 kB de Three.js e 1.644,5 kB de Rapier. O Vite mantém o aviso de chunks grandes. A verificação determinística compara a mesma sequência de inputs a 30, 60 e 144 FPS, com igualdade de disparos, ADS, munição e recarga para cada passo.
