import test from "node:test";
import assert from "node:assert/strict";
import {meshStats,predict,displayNotice} from "./vrchat.mjs";

const base = {triangles:1,slots:1,skinned:1,basic:0,bones:1};
test("Default mobile visibility and triangle warning are distinct",()=>{
  const notice = values=>displayNotice(predict({...base,...values},true));
  assert.equal(notice({triangles:15000}),"");
  assert.match(notice({triangles:15001}),/非表示/);
  assert.doesNotMatch(notice({triangles:20000}),/20,000/);
  assert.match(notice({triangles:20001}),/20,000/);
  assert.doesNotMatch(notice({slots:5}),/20,000/);
});
for (const [platform,limits] of Object.entries({
  PC: [[32000,4,1,4,75],[70000,8,2,8,150],[70000,16,8,16,256],[70000,32,16,24,400]],
  mobile: [[7500,1,1,1,75],[10000,1,1,1,90],[15000,2,2,2,150],[20000,4,2,2,150]],
})) {
  test(platform+" limits and ties",()=>{
    const rank = s=>predict(s,platform==="mobile");
    for (const [i,key] of Object.keys(base).entries()) {
      for (const row of limits) {
        for (const value of [row[i],row[i]+1]) {
          const expected=limits.findIndex(r=>value<=r[i]);
          assert.equal(rank({...base,[key]:value}).rank,expected===-1?4:expected);
        }
      }
    }
    assert.equal(rank({triangles:90000,slots:40,skinned:20,basic:25,bones:500}).limiting.length,5);
  });
}
test("Slots include repeated materials and mesh instances, excluding inactive scenes",()=>{
  const json={scenes:[{nodes:[0]}],nodes:[{children:[1,2,3]},{mesh:0,skin:0},{mesh:0},{mesh:1},{mesh:0}],
    meshes:[{primitives:[{material:0},{material:0}]},{primitives:[{targets:[{}]}]}]};
  assert.deepEqual(meshStats(json,42,3),{triangles:42,bones:3,slots:5,skinned:2,basic:1});
});
