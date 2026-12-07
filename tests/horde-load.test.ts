import {beforeAll,expect,it} from 'vitest'
import {initPhysics,CapsuleWorld} from '../src/physics/CapsuleWorld'
import {solarYard} from '../src/world/arenas/solarYard'
import {Horde} from '../src/enemies/Horde'
import {Random} from '../src/run/Random'
import {kinds} from '../src/enemies/catalog'
beforeAll(initPhysics)
it('mantém e libera 96 hostis no mesmo mundo sem teto de entidades',()=>{
 const physics=new CapsuleWorld(solarYard),boxes=new Map()
 const horde=new Horde(physics,solarYard,boxes,new Random('pressão','spawn'))
 try{
   const samples:number[]=[]
   for(let i=0;i<96;i++){
     const p=horde.nav.reachable[(i*71)%horde.nav.reachable.length].at
     horde.create({kind:kinds[i%5],rank:'normal'},16,p)
   }
   for(let i=0;i<360;i++){
     const start=performance.now()
     physics.world.step();horde.step(1/60,i/60,()=>{})
     if(i>=60)samples.push(performance.now()-start)
   }
   expect(horde.entities.size).toBe(96)
   for(const e of horde.entities.values())expect(e.position.y).toBeGreaterThan(-1)
   samples.sort((a,b)=>a-b)
   console.info('96 hostis · mundo + IA · mediana/P95 (ms)',samples[150].toFixed(2),samples[285].toFixed(2))
 }finally{horde.dispose();expect(boxes.size).toBe(0);physics.dispose()}
})
