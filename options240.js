// Keep the current experiment indices stable. This pair is for a future approved run.
export const headlineDraft = Object.freeze({control:1, challenger:"Learn from a move you missed."});
export const choices={
 headline:["Play chess. Get better.","Stop making the same chess mistakes.","Your personal chess coach. Completely free.","Every game is a chance to improve.","Find out what’s holding your chess back.","Turn your losses into your next breakthrough.","Play. Analyze. Improve.","Chess training built around you."],
 cta:["Try Interactive Demo","Try a free puzzle","Find the winning move","Can you solve this?","Start training free","Get my training plan","Meet my chess coach","Analyze my game free"],
 layout:["Replay first","Puzzle first","Coach first","Analysis first","Skill level first","Full-width challenge"]
};
export function totals(rows){
 const sum=k=>rows.reduce((n,r)=>n+Number(r[k]||0),0);
 const mature=sum("mature"),activated=sum("activated");
 return {sum,rate:mature?(100*activated/mature).toFixed(1)+"%":"—"};
}
