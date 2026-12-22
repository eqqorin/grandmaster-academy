const assert=require("node:assert/strict");

// Check the rendered edge labels even when the corner squares are empty.
module.exports=async function coordinates(board,expectedTopLeft){
  const result=await board.evaluate(root=>{
    const cells=[...root.children];
    function label(cell,rank){
      const direct=cell.querySelector(rank?".rank":".file");
      const coord=cell.querySelector(".coord");
      const el=direct||coord||cell;
      const style=getComputedStyle(el,direct?null:rank?"::before":"::after");
      if(!el.getClientRects().length || style.display==="none" || style.visibility==="hidden" ||
         style.pointerEvents!=="none" || (!direct && ["normal","none"].includes(style.content)))return "?";
      if(direct)return direct.textContent;
      if(coord)return rank?coord.dataset.number:coord.dataset.letter;
      return rank?cell.dataset.rank:cell.dataset.file;
    }
    return {
      first:cells[0].dataset.square,
      ranks:cells.filter((_,i)=>i%8===0).map(c=>label(c,true)).join(""),
      files:cells.slice(56).map(c=>label(c,false)).join("")
    };
  });
  const first=expectedTopLeft||result.first;
  assert.ok(first==="a8"||first==="h1");
  assert.deepEqual(result,first==="a8"
    ? {first,ranks:"87654321",files:"abcdefgh"}
    : {first,ranks:"12345678",files:"hgfedcba"});
  return first;
};
