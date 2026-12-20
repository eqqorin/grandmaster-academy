"""Local Playwright Auth fixture. Only the test runner imports this file."""
def install(tab):
    if getattr(tab,'_member_fixture',False):return
    tab._member_fixture=True
    tab.add_init_script("""(()=>{
      if(!['localhost','127.0.0.1'].includes(location.hostname))return;
      const key='gm-auth-tab-v1';
      if(!sessionStorage.getItem(key))sessionStorage.setItem(key,JSON.stringify({
        access_token:'test',refresh_token:'test',user:{id:'00000000-0000-0000-0000-000000000001'}
      }));
      const before=window.fetch;
      window.fetch=async(url,opts)=>{
        const target=new URL(url,location.href);
        if(target.hostname.endsWith('.supabase.co')){
          const session=JSON.parse(sessionStorage.getItem(key));
          const path=target.pathname;
          if(path==='/rest/v1/rpc/academy_challenge'&&!window.useChallengeDB)return Response.json({id:'0000H',fen:'r4rk1/pp3ppp/8/2bqp2Q/3N4/P2Bn2P/1PPN1P2/R1B2RK1 b - - 0 15',rating:800,path:[],ticket:'sample',ordinal:1,difficulty:916,streak:0,solved:0});
          if(path==='/auth/v1/settings')return Response.json({external:{google:true}});
          if(path==='/auth/v1/user')return Response.json({...session.user,email:'fixture@example.invalid',email_confirmed_at:'yes'});
          if(path==='/rest/v1/rpc/academy_membership')return Response.json({verified:true,handle:'Member'});
          if(path==='/rest/v1/academy_progress')return Response.json([]);
          if(path==='/rest/v1/rpc/save_academy_v81')return Response.json(1);
        }
        return before(url,opts);
      };
    })()""")
def wait_member(tab):
    tab.locator('body:not([hidden]):not(.locked81)').wait_for(state='attached',timeout=15000)
def member_open(tab,url,**kw):
    install(tab)
    tab.goto(url,**kw)
    wait_member(tab)
def member_reload(tab):
    tab.reload()
    wait_member(tab)
