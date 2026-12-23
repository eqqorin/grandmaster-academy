// Features shared with players bind staff controls once, after authorization.
const callbacks = [];
let current;
export function onDashboard(bind) {
  if(current)bind(current);
  else callbacks.push(bind);
}
export function bindFeatures(panel) {
  current=panel;
  for(const bind of callbacks.splice(0))bind(panel);
}
