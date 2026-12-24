// Only e2e/server.mjs can proxy generation requests to the loopback fake.
// Fail before opening the UI if a custom Playwright config points elsewhere.
export async function requireFixture({request,baseURL}){
 const url=new URL('/__fixture__/provider',baseURL);
 if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw new Error('AI browser tests require a loopback origin');
 const result=await request.get(url.href,{maxRedirects:0,timeout:5000});
 if(result.status()!==200||await result.text()!=='loopback-generation-v1')throw new Error('AI browser tests require e2e/server.mjs with a local provider');
}
