import {readFileSync,writeFileSync} from 'node:fs';
const read=file=>readFileSync(file,'utf8');
// Produce a conservative first-paint subset. Full original sheets are still
// activated in the same slots by prepareStyles before account or guest play.
// Keep global rules, alternatives that could match and unknown constructs.
function publicSubset(source, vocabulary) {
  const css=source.replace(/\/\*[\s\S]*?\*\//g,'');
  let offset=0;
  function block(){
    let result='';
    while(offset<css.length){
      const open=css.indexOf('{',offset),close=css.indexOf('}',offset);
      if(close>=0 && (open<0||close<open)){offset=close+1;return result}
      if(open<0)break;
      const selector=css.slice(offset,open).trim();
      offset=open+1;
      if(/^@(media|container|supports)\b/.test(selector)){
        const group=block();
        if(group)result+=selector+'{'+group+'}\n';
        continue;
      }
      let depth=1;
      while(depth && offset<css.length){
        const ch=css[offset++];
        if(ch==='{' )depth++;
        if(ch==='}')depth--;
      }
      if(depth)throw Error('Unclosed CSS block');
      // Only inspect required class/ID tokens before the first pseudo
      // or attribute. Never discard a rule on the basis of a negation.
      if(selector.startsWith('@') || selector.includes('\\') ||
          selector.split(',').some(part=>{
            const required=part.split(/[:\[]/)[0].match(/[.#][a-zA-Z_-][\w-]*/g)||[];
            return required.every(token=>vocabulary.has(token.slice(1)));
          }))result+=selector+css.slice(open,offset)+'\n';
    }
    return result;
  }
  return block();
}
function generate(read){
  const vocabulary=new Set(['academy-shell.html','landing86.js','home268.js','launch230.js','support291.js','growth240.js','public291.css']
    .map(read).join(' ').match(/[a-zA-Z_-][\w-]*/g));
  for(const word of ['dark86','selected','active','legal','promotion','black','white','highlight','solved','light','dark','playing','open','error','hidden','on','off','show','ready','square','last','checked','focus','selected86','move86','target86'])vocabulary.add(word);
  return ['base122','academy122','features123','workspace269'].map(name=>[name+'-public323.css',
    '/* Generated via node tools/public-styles.mjs. Do not edit. */\n'+publicSubset(read(name+'.css'),vocabulary)]);
}
for(const [file,value] of generate(read)){
  if(process.argv.includes('--check')){
    if(read(file)!==value)throw Error('Regenerate '+file+' with node tools/public-styles.mjs');
  }else writeFileSync(file,value);
}
