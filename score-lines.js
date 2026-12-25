import { Chess } from "./assets/chess.mjs";

// One local tree per finished game. The played line is always the first child.
export function analysisTree(record) {
  const root={children:[],move:null,parent:null,ply:0};
  let end=root;
  const main=[root];
  function add(parent,move){
    const node={parent,move,ply:parent.ply+1,children:[],preferred:0};
    parent.children.push(node);
    return node;
  }
  for(const move of record){
    end=add(end,move);
    main.push(end);
  }
  let current=end;
  function select(node){
    current=node;
    for(let n=node;n.parent;n=n.parent){
      n.parent.preferred=n.parent.children.indexOf(n);
    }
  }
  function line(){
    const path=[root];
    for(let n=root;n.children.length;){
      n=n.children[n.preferred||0];
      path.push(n);
    }
    return path;
  }
  function position(){
    return current.move ? new Chess(current.move.after) : new Chess();
  }
  function play(san){
    const existing=current.children.find(child=>child.move.san===san);
    if(existing){select(existing);return}
    const move=position().move(san,{strict:true});
    if(!move)throw new Error("Illegal variation");
    select(add(current,move));
  }
  function reset(){
    for(const node of main)node.preferred=0;
    current=end;
  }
  return {root,main,line,select,play,reset,position,get current(){return current}};
}
