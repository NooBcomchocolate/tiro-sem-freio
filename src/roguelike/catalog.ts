export type Rarity='Comum'|'Rara'|'Épica'|'Lendária'
export type Category='Mobilidade'|'Combate'|'Sobrevivência'|'Transformação'
function card(name:string, category:Category, rarity:Rarity, max:number, value:number, description:string){
  return {name,category,rarity,max,value,description}
}
export const cards={
  thruster:card('Propulsor','Mobilidade','Rara',2,1,'+1 carga de Dash.'),
  speed:card('Hipervelocidade','Mobilidade','Comum',4,.15,'+15% ao teto de velocidade base.'),
  jump:card('Salto Aéreo','Mobilidade','Épica',2,1,'+1 salto aéreo.'),
  friction:card('Atrito Zero','Mobilidade','Comum',4,.15,'Reduz em 15% o atrito restante no solo, ar e slide.'),
  recharge:card('Recarga Cinética','Mobilidade','Rara',4,.2,'Reduz em 20% o tempo restante por carga de Dash.'),
  caliber:card('Calibre Pesado','Combate','Comum',5,.15,'+15% ao dano base da sniper.'),
  ricochet:card('Ricochete','Combate','Épica',3,1,'+1 alvo próximo. Retenção de 50%, 60% e 70% por nível.'),
  trigger:card('Gatilho Rápido','Combate','Comum',4,.2,'+20% à cadência base.'),
  precision:card('Precisão Letal','Combate','Rara',4,.5,'+0,5 ao multiplicador de headshot.'),
  pierce:card('Perfuração','Combate','Rara',3,1,'Atravessa +1 alvo por disparo.'),
  vitality:card('Vitalidade','Sobrevivência','Comum',4,25,'+25 à vida atual e máxima.'),
  vampire:card('Vampirismo','Sobrevivência','Rara',3,2,'+2 HP por eliminação elegível.'),
  armor:card('Blindagem','Sobrevivência','Comum',4,.1,'Reduz o dano restante em 10%.'),
  shield:card('Escudo Cinético','Sobrevivência','Épica',1,1,'Bloqueia dano de ataques durante o Dash.'),
  revive:card('Segunda Chance','Sobrevivência','Lendária',1,45,'Sobreviva a um golpe fatal com 45 HP uma vez.'),
  shock:card('Shockwave','Transformação','Lendária',3,40,'Headshot fatal causa +40 de dano em área por nível.'),
  overdrive:card('Overdrive','Transformação','Épica',1,1,'Um headshot restaura uma carga de Dash.'),
  impact:card('Impacto Cinético','Transformação','Lendária',3,65,'Slide a 25 m/s causa +65 de dano em área por nível.'),
  ghost:card('Munição Fantasma','Transformação','Épica',1,1,'Headshot fatal devolve uma bala.'),
  perfect:card('Recarga Perfeita','Transformação','Rara',3,.25,'Recarga perfeita concede +25% de cadência por 4 s por nível de bônus.')
}
export type CardId=keyof typeof cards
export const cardIds=Object.keys(cards) as CardId[]
export const draftTuning={weights:{Comum:50,Rara:30,'Épica':15,'Lendária':5}, waveBonus:{Comum:0,Rara:0,'Épica':0,'Lendária':0}, recovery:30, ricochetRadius:9, retention:[.5,.6,.7], shockRadius:5, impactRadius:3, impactSpeed:25, impactCooldown:1.4, perfectDuration:4}
