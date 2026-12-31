const fen=new URLSearchParams(location.search).get('fen') || '';
location.replace('/?quick=comeback&fen='+encodeURIComponent(fen.slice(0,160)));
