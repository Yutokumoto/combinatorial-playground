// Run with npx vitest run scripts/distribution.test.ts on both revisions.
import {it} from 'vitest'
import {Poset} from '../src/core/poset'
import {generate} from '../src/puzzle/generator'
import {defaults,type RequestSpec} from '../src/puzzle/types'
import {keys} from '../src/puzzle/classification'
for(const game of ['general','divisor'] as const)it(game,()=>{
 const history:NonNullable<RequestSpec['history']>=[]
 const counts:Record<string,number>={}
 const seen=new Set<string>()
 const add=(key:string)=>{counts[key]=(counts[key]??0)+1}
 for(let i=0;i<60;i++){
  const {question:q,solution}=generate({mode:'Practice',level:3,game,format:'best',structure:'Rooted',rootPoison:true,seed:(i+1)*17313,history,recent:[],weights:defaults.weights.Mental})
  const b=q.variants[0]!.board
  seen.add(keys(game,q).canonical)
  history.push({question:q,profile:solution.profile!})
  if(game==='general'){
   const p=new Poset(b)
   const left=new Set(b.nodes.filter(x=>x!=='R'))
   let parts=0
   while(left.size){
    const part=new Set([left.values().next().value!])
    for(const x of part){
     left.delete(x)
     for(const y of left)if(p.bit(y)&(p.up(p.bit(x))|p.down(p.bit(x))))part.add(y)
    }
    parts++
   }
   const join=b.nodes.some(x=>p.covers.filter(([,y])=>x===y).length>1)
   add(parts>1?join?'partial':'independent':join?'merge':'single')
   add('components'+parts)
  }else{
   const n=b.dividend!
   const ids=Array.from({length:n},(_,i)=>i+1).filter(x=>n%x===0).map(String)
   add(ids.length===b.nodes.length?'full':ids.slice(0,b.nodes.length).join()===b.nodes.join()?'prefix':'other')
   if(i<3)console.log(n,b.nodes.join(),solution.answers.join())
  }
 }
 console.log(game,counts,'unique',seen.size)
},60000)
