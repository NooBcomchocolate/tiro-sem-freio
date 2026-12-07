# Movimentação do Pátio Solar

A referência de balanceamento é `gameConfig.movement` em `src/config/game.ts`. A sessão trabalha com sua própria cópia tipada. Os timers usam tempo simulado.

| Mecânica    | Parâmetros atuais                                                                   | Regra                                                                                                                                                                                                                            |
| ----------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Momentum    | Base 10 m/s, teto horizontal 35 m/s, aceleração 46 m/s² no chão e 20 m/s² no ar     | No ar, o input gira progressivamente o vetor até 5,2 rad/s com comando pleno e impulso alto. A amplitude do input reduz a intensidade. O atrito aéreo é 0,025 s⁻¹.                                                               |
| Dash        | 2 cargas, mínimo de 25 m/s, duração de 150 ms, recarga de 2 s por slot              | O input escolhe a direção. Em repouso direcional, vale o rumo horizontal da câmera. A direção mistura 28% do vetor anterior e o módulo inicial preserva a maior velocidade entre a atual e a mínima.                             |
| Slide       | Cápsula de 1,03 m, atrito de 0,35 m/s², regime de conservação a partir de 2,1 m/s   | Ctrl inicia o slide no ar ou no solo. No ar, o controle e a gravidade seguem a trajetória normal. Ao pousar, a velocidade de entrada é projetada na superfície. Abaixo do limiar, vale a tração normal de solo em postura baixa. |
| Double jump | 2 saltos totais, impulso vertical de 9 m/s, redirecionamento de 14%                 | O salto aéreo redefine a velocidade vertical e preserva o módulo horizontal. O pouso repõe os saltos aéreos.                                                                                                                     |
| Bunny hop   | Buffer de 120 ms, janela após pouso de 115 ms, ganho de 4 m/s                       | Um novo toque em Espaço próximo do apoio conserva o momentum e aplica o bônus horizontal. O contato inicial de spawn ou um ajuste mínimo de apoio tem impacto insuficiente para premiar um hop.                                  |
| Jump pad    | Impulso e retenção horizontal por pad, bloqueio mínimo de 300 ms                    | O contato com a área ativa durante apoio lança o jogador e restaura o salto aéreo. O pad requer saída e nova entrada para rearmar. As cargas de dash seguem seus próprios timers.                                                |
| Wall jump   | Alcance de 0,68 m a partir do eixo da cápsula, 11 m/s para fora, 10,8 m/s para cima | Sondas horizontais e contatos físicos validam uma face quase vertical. O salto conserva 57% da velocidade tangente e mantém os saltos aéreos disponíveis.                                                                        |

A gravidade padrão é 24 m/s². A queda é limitada a 47 m/s. Altura em pé de 1,84 m, raio de 0,40 m e margem de 0,025 m ficam em `gameConfig.physics`. A configuração também define inclinação máxima de 48° e aproximação ao chão de 0,18 m. O volume da cápsula e a trajetória da esfera superior são verificados antes de levantar. A forma e o centro são sincronizados no Rapier antes da varredura. Um destino com interpenetração acima de 4 mm é descartado no mesmo tick, preservando a posição de origem, a arma e os recursos. As componentes horizontais que pressionam paredes e faces inferiores oblíquas são removidas para permitir recuar de uma cunha. Se o teto estiver baixo, o jogador pode continuar movendo-se agachado. A câmera testa sua folga superior durante a transição para a postura baixa.

## Prioridades e recursos

1. A interação automática com um pad consome o salto daquele tick e produz um único impulso de lançamento.
2. A borda de Ctrl ou Slide touch ativa a postura baixa no chão ou no ar. Soltar encerra o slide. Saltos terrestres e aéreos também encerram o estado de slide. Se a expansão estiver bloqueada, a cápsula continua baixa até haver folga.
3. Espaço no chão seleciona **bunny hop** dentro da janela após o pouso ou **salto normal**. No ar, uma parede válida tem precedência, seguida da reserva para pouso iminente e do salto aéreo.
4. O wall jump registra face e normal. Outra face só rearma a habilidade se sua normal divergir suficientemente da anterior. Emendas coplanares ficam bloqueadas. O pouso limpa a restrição. Um toque junto à parede bloqueada ainda pode consumir um salto aéreo disponível.
5. Shift consome um slot pronto. Um dash ativo bloqueia um novo dash. Um direcionamento simultâneo ao salto pode ser aplicado porque Shift e Espaço são ações distintas. Durante a janela do dash, a cápsula continua sujeita à varredura de colisão.
6. O controlador recebe o impacto depois do deslocamento. Uma pressão de salto armazenada pode iniciar o hop nesse mesmo passo. O evento de pouso precede o de salto. A repetição de tecla do sistema operacional é ignorada.
7. Reiniciar ou cair abaixo de −13 m restaura postura, posição, câmera, slots, saltos, buffers, travas de parede e ativação dos pads. Preferências e ajustes temporários de desenvolvimento sobrevivem ao reinício da sessão.

## Sequências verificadas

| Sequência                           | Execução                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Dash → Slide → Bunny Hop            | Use Shift e baixe a postura a alta velocidade. Salte do slide e toque novamente em Espaço antes do pouso para receber o bônus. |
| Jump Pad → Wall Jump → Dash         | No P-01, direcione-se à parede oeste. Salte da parede e faça dash para sair lateralmente.                                      |
| Slide aéreo → Double Jump           | Pressione Slide após decolar e use o salto aéreo quando quiser mudar a trajetória vertical.                                    |
| Slide → Jump → Air Dash             | Salte diretamente do slide e use Shift com uma direção no ar.                                                                  |
| Bunny Hop → Wall Jump → Double Jump | Após o hop, aproxime-se de uma parede, salte para fora e use o salto aéreo preservado.                                         |

Os testes integram o controlador a colliders reais de piso, teto, rampa, parede e corredor. O Pátio Solar tem testes de chegada aos 35 m/s com três hops após dash e slide, curvas aéreas de 45°, 90° e 180° e saída da cunha sob a rampa leste. A comparação de cadências injeta a mesma sequência de inputs por tick durante 180 passos e compara posição, velocidade e número de passos.

## Limites de validação

Desktop e mobile compartilham a simulação fixa, com teclado e joystick convertidos em direções relativas à câmera horizontal. O limite de subpassos protege o navegador em travamentos longos e pode reduzir o avanço do tempo simulado durante a sobrecarga. A equivalência de 30/60/144 FPS se refere à física no cenário controlado de teste. A taxa de renderização em hardware de usuário e o conforto da câmera ainda requerem playtest.

A paisagem exterior é cenográfica. O percurso jogável utiliza os sólidos em Arena, incluindo o coletor e as passarelas. Pequenos acabamentos de superfície são visuais. A cápsula foi validada nas geometrias desta etapa. Novas arenas com superfícies móveis ou malhas côncavas exigirão casos próprios.

## Combate em movimento

A sessão resolve a cápsula primeiro. A sniper lê a velocidade horizontal do deslocamento desse passo e usa o estado de apoio, dash e slide, além dos eventos de wall jump. O cálculo conserva a mesma velocidade para todos os impactos. Disparar, mirar e recarregar continuam disponíveis no ar, no chão e durante as habilidades. Se um pouso ocorrer no passo do disparo, vale o estado de apoio já resolvido.

| Sequência verificada                | Resultado verificado                                                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------- |
| Dash → No-Scope                     | Dash Shot e High-Speed Shot podem coexistir com No-Scope.                                         |
| Slide → Quick-Scope                 | O ADS entra e o disparo acontece durante o slide.                                                 |
| Bunny Hop → disparo                 | Dano cinético acompanha a velocidade horizontal resolvida.                                        |
| Jump Pad → Wall Jump → disparo      | Airborne Shot e Wall Jump Shot coexistem.                                                         |
| Slide aéreo → Double Jump → disparo | Airborne Shot permanece disponível. A componente vertical do salto fica fora do cálculo cinético. |

Os testes integrados também cobrem ADS no dash, recarga durante inversões de direção, disparo no mesmo passo da aterrissagem e equivalência da simulação combinada em 30, 60 e 144 FPS. A composição do FOV aplica os efeitos de movimento antes do zoom. Para os parâmetros da mira e da recarga, veja [COMBAT](COMBAT.md).
