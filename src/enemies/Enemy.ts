import R from '@dimforge/rapier3d-compat'
import type {DamageModifier,DamageReceiver,HitRegion} from '../combat/damage/contracts'
import type {TargetHitbox} from '../combat/hitDetection/contracts'
import { vec,type Vec3 } from '../shared/math'
import {archetypes,hostileTuning as t,type Spawn} from './catalog'
import {above} from './Navigation'

export type Intent='chase'|'retreat'|'hold'
export type Attack='melee'|'leap'|'bolt'|'aura'|'fan'
export class Enemy implements DamageReceiver {
  readonly definition
  readonly max:number
  health:number
  readonly power:number
  readonly speed:number
  readonly radius:number
  readonly height:number
  readonly body:R.Collider
  private head:R.Collider
  private weak?:R.Collider
  readonly previous:Vec3
  facing=vec(0,0,-1)
  velocity=vec()
  steering=vec()
  intent:Intent='chase'
  attack:Attack='melee'
  phase:'spawn'|'move'|'windup'|'attack'|'recover'='spawn'
  timer=t.spawnWarning
  think=0
  stuck=0
  detour=0
  buffUntil=0
  flashUntil=0
  attacks=0
  readonly defense:DamageModifier[]=[]
  constructor(readonly id:string,readonly life:number,readonly spec:Spawn,readonly position:Vec3,wave:number,private world:R.World,private boxes:Map<number,TargetHitbox>){
    const d=this.definition=archetypes[spec.kind],elite=spec.rank==='elite',boss=spec.rank==='boss'
    const scale=boss?1.4:elite?1.13:1
    const tier=Math.log2(1+Math.max(0,wave-1)/5)
    this.max=this.health=Math.round(d.hp*(1+t.healthGrowth*tier)*(boss?t.bossHealth:elite?t.eliteHealth:1))
    this.power=d.damage*(1+t.powerGrowth*tier)*(boss?t.bossPower:elite?t.elitePower:1)
    this.speed=d.speed*(1+t.speedGrowth*tier)
    this.height=d.height*scale;this.radius=d.radius*scale;this.previous={...position}
    const register=(desc:R.ColliderDesc,region:HitRegion)=>{
      const collider=world.createCollider(desc.setSensor(true))
      boxes.set(collider.handle,{target:this,region});return collider
    }
    this.body=register(R.ColliderDesc.cylinder(this.height*.36,this.radius),{kind:'body'})
    this.head=register(R.ColliderDesc.ball(this.height*.15),{kind:'head'})
    if(spec.kind==='tank'){
      this.weak=register(R.ColliderDesc.ball(this.radius*.46),{kind:'weak',id:'reator',multiplier:t.weakFactor})
      this.defense.push({id:'placa-frontal',priority:10,apply:(n,c)=>{
        const d=c.impact.direction
        const armored=this.facing.x*d.x+this.facing.z*d.z<-.45 && c.impact.position.y<position.y+this.height*.74
        return armored?n*t.armorFactor:n
      }})
    }
    this.think=(life%9)/60
    this.sync()
  }
  get center(){return above(this.position,this.height*.5)}
  sync(){
    this.body.setTranslation(above(this.position,this.height*.36))
    this.head.setTranslation(above(this.position,this.height*.86))
    this.weak?.setTranslation(vec(this.position.x-this.facing.x*this.radius,this.position.y+this.height*.53,this.position.z-this.facing.z*this.radius))
  }
  dispose(){
    for(const c of [this.body,this.head,this.weak])if(c){this.boxes.delete(c.handle);this.world.removeCollider(c,false)}
  }
}
