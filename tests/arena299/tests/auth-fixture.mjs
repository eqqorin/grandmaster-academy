// Loopback-only disposable identity provider for the integration job.
import http from 'node:http'
const users=['a','b'].map((s,i)=>({id:'00000000-0000-4000-8000-00000000000'+(i+1),email:s+'@example.test',role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}))
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url')
const tokens=users.map(u=>encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:u.id,exp:Math.floor(Date.now()/1000)+600})+'.YWJj')
http.createServer(async(req,res)=>{
 res.setHeader('content-type','application/json')
 if(req.url.startsWith('/auth/v1/token')){
   let raw='';for await(const b of req)raw+=b
   const i=users.findIndex(u=>u.email===JSON.parse(raw).email)
   if(i>=0)return res.end(JSON.stringify({access_token:tokens[i],refresh_token:'local',expires_in:600,token_type:'bearer',user:users[i]}))
 }
 if(req.url==='/auth/v1/user'){
   const i=tokens.indexOf(req.headers.authorization?.slice(7))
   if(i>=0)return res.end(JSON.stringify(users[i]))
 }
 res.writeHead(403);res.end('{}')
}).listen(9091,'127.0.0.1')
