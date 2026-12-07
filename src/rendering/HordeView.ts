import * as T from 'three'
import type {Enemy} from '../enemies/Enemy'
import type {Horde} from '../enemies/Horde'

const shapes=()=>({
  plate:new T.BoxGeometry(1,1,1),
  core:new T.OctahedronGeometry(.5),
  drum:new T.CylinderGeometry(.5,.43,1,6),
  ring:new T.TorusGeometry(.47,.035,4,20).rotateX(Math.PI/2)
})
type Shape=keyof ReturnType<typeof shapes>
/** One draw per primitive, independent of population. Buffers grow with demand. */
export class HordeView {
  private geometry=shapes()
  private material=new T.MeshStandardMaterial({roughness:.58,metalness:.32,flatShading:true})
  private batches=new Map<Shape,T.InstancedMesh>()
  private pose=new T.Object3D()
  private color=new T.Color()
  private origin=new T.Vector3()
  private yaw=0
  constructor(private scene:T.Scene){}
  private part(shape:Shape,color:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0){
    let mesh=this.batches.get(shape)
    if(!mesh || mesh.count>=mesh.instanceMatrix.count){
      const capacity=mesh?mesh.instanceMatrix.count*2:32
      const next=new T.InstancedMesh(this.geometry[shape],this.material,capacity)
      next.count=mesh?.count??0;next.frustumCulled=false
      next.instanceMatrix.setUsage(T.DynamicDrawUsage)
      if(mesh){
        next.instanceMatrix.array.set(mesh.instanceMatrix.array)
        if(mesh.instanceColor){next.setColorAt(0,this.color);next.instanceColor!.array.set(mesh.instanceColor.array)}
        this.scene.remove(mesh);mesh.dispose()
      }
      this.scene.add(next);this.batches.set(shape,next);mesh=next
    }
    const p=this.pose,cos=Math.cos(this.yaw),sin=Math.sin(this.yaw)
    p.position.set(this.origin.x+x*cos+z*sin,this.origin.y+y,this.origin.z+z*cos-x*sin)
    p.rotation.set(0,this.yaw,tilt,'YXZ');p.scale.set(w,h,d);p.updateMatrix()
    mesh.setMatrixAt(mesh.count,p.matrix);mesh.setColorAt(mesh.count++,this.color.setHex(color))
  }
  private enemy(e:Enemy,now:number,alpha:number){
    const p=e.position,old=e.previous,h=e.height,w=e.radius*2
    this.origin.set(old.x+(p.x-old.x)*alpha,old.y+(p.y-old.y)*alpha,old.z+(p.z-old.z)*alpha)
    this.yaw=Math.atan2(e.facing.x,e.facing.z)
    const warning=e.phase==='windup', flash=e.flashUntil>now
    const c=flash?0xfff1bc:e.definition.color,dark=0x253335,glow=warning?0xffffff:0xffe4a1
    const gait=e.phase==='move'?Math.sin(now*e.speed*2+e.life)*.09:0
    if(e.phase==='spawn'||warning){
      const pulse=1+.16*Math.sin(now*18)
      this.part('ring',warning?0xff6837:c,0,.06,0,w*1.9*pulse,.8,w*1.9*pulse)
    }
    this.part('core',glow,0,h*.86,0,h*.3,h*.3,h*.3)
    this.part('plate',dark,0,h*.85,w*.1,w*.48,h*.07,w*.16)
    switch(e.spec.kind){
      case 'rusher':
        this.part('core',c,0,h*.46,0,w*1.1,h*.67,w*1.05)
        for(const side of [-1,1])this.part('plate',c,side*w*.42,h*.4,w*.26,w*.2,h*.5,w*.24,-side*.42)
        break
      case 'leaper':
        this.part('drum',c,0,h*.51,0,w*.68,h*.52,w*.7)
        for(const side of [-1,1])this.part('plate',c,side*w*.31,h*.23,w*.02,w*.23,h*.52,w*.33,side*(warning?.68:.24)+gait)
        break
      case 'shooter':
        this.part('plate',c,0,h*.46,0,w,h*.48,w*.73)
        this.part('plate',dark,w*.4,h*.56,w*.46,w*.38,h*.17,w*1.4)
        this.part('plate',glow,w*.4,h*.56,w*1.14,w*.27,h*.11,w*.07)
        break
      case 'tank':
        this.part('drum',dark,0,h*.3,0,w,h*.52,w)
        this.part('plate',c,0,h*.47,w*.29,w*1.05,h*.51,w*.43)
        this.part('core',0xffc647,0,h*.53,-w*.51,w*.48,w*.48,w*.48)
        break
      case 'support':
        this.part('core',c,0,h*.45,0,w,h*.69,w)
        this.part('ring',c,0,h*.65,0,w*1.55,1,w*1.55)
        break
    }
    if(e.spec.kind!=='leaper')for(const side of [-1,1])
      this.part('plate',dark,side*w*.26,h*.13,side*gait,w*.31,h*.26,w*.45)
    if(e.spec.rank!=='normal')this.part('ring',0xffba49,0,h*1.07,0,w,1,w)
    if(e.buffUntil>now)this.part('ring',0x95ef91,0,h*(.3+.2*Math.sin(now*4)),0,w*1.6,1,w*1.6)
    if(warning)this.part('core',0xffe674,0,h*1.15,0,.19,.42,.19)
  }
  draw(horde:Horde|undefined,now:number,alpha:number){
    for(const mesh of this.batches.values())mesh.count=0
    if(horde){
      for(const e of horde.entities.values())this.enemy(e,now,alpha)
      for(const b of horde.bolts.active){
        this.origin.copy(b.position);this.yaw=0
        this.part('core',0x82eaff,0,0,0,.42,.42,.42)
      }
    }
    for(const mesh of this.batches.values()){
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    }
  }
  dispose(){
    for(const mesh of this.batches.values()){this.scene.remove(mesh);mesh.dispose()}
    this.batches.clear();Object.values(this.geometry).forEach(g=>g.dispose());this.material.dispose()
  }
}
