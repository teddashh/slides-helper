import { defineConfig } from '@playwright/test';
export default defineConfig({
 testDir:'./e2e',fullyParallel:false,workers:1,timeout:30000,
 use:{baseURL:'http://127.0.0.1:4173',headless:true,screenshot:'only-on-failure'},
 webServer:[
  {command:'node e2e/server.mjs',url:'http://127.0.0.1:4173/api/health',reuseExistingServer:false,env:{SLIDES_DATABASE:':memory:',PORT:'4173'}},
  {command:'python3 -m http.server 4174 --bind 127.0.0.1 --directory .',url:'http://127.0.0.1:4174/dist/',reuseExistingServer:false}
 ]
});
