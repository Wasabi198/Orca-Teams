import test from 'node:test'
import assert from 'node:assert/strict'
import {makeAgeChannel} from '../src/ages.mjs'

function row(host='local',id='one'){
 return {member:{host,workspace:{id}},node:{textContent:''}}
}
test('independent sidebars and hosts, shared placements update together',()=>{
 const channel=makeAgeChannel(),other=makeAgeChannel()
 const a=row(),b=row(),c=row('remote'),d=row()
 channel.bind([a,b,c]);other.bind([d])
 channel.publish('local','folder:one','15小时')
 assert.deepEqual([a,b,c,d].map(r=>r.node.textContent),['15小时','15小时','',''])
 channel.publish('remote','folder:one','1天')
 assert.equal(c.node.textContent,'1天')
 const off=channel.publish('local','folder:one','2分钟')
 assert.equal(b.node.textContent,'2分钟')
 off()
 assert.equal(a.node.textContent,'')
})
test('repaint, stale cleanup and rows without activity',()=>{
 const channel=makeAgeChannel()
 const old=channel.publish('local','folder:one','1小时')
 const off=channel.publish('local','folder:one','2小时')
 old()
 const a=row(),b=row('local','two')
 channel.bind([a,b])
 assert.equal(a.node.textContent,'2小时')
 assert.equal(b.node.textContent,'')
 channel.bind([])
 const fresh=row()
 channel.bind([fresh]);off()
 assert.equal(fresh.node.textContent,'')
 assert.equal(a.node.textContent,'2小时')
 assert.equal(channel.publish('local','folder:two',null),undefined)
})
