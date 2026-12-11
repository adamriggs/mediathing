// Uses the already working official probe scaffold and push tool; does not replace that app.
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, chmodSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { isIP } from 'node:net';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [host, port = '8787'] = process.argv.slice(2);
const [a,b] = (host ?? '').split('.').map(Number);
if (isIP(host ?? '') !== 4 || !(a===10 || a===172 && b>=16 && b<=31 || a===192 && b===168) || !/^\d{1,5}$/.test(port) || +port<1 || +port>65535) throw Error('Usage: node scripts/install-bridgething.mjs <private IPv4> [port]');
const token = readFileSync(resolve(root,'.mediathing/bridge-token'),'utf8').trim();
if (!/^[a-f0-9]{64}$/.test(token)) throw Error('Invalid local gateway token');
// Always build fresh before deploying.
rmSync(resolve(root,'apps/ui/dist'),{recursive:true,force:true});
const build = spawnSync('npm',
  ['run','build','-w','@mediathing/ui','--','--base','./'],
  {cwd:root,stdio:'inherit'});
if (build.status !== 0) {
  throw Error('UI build failed; deployment cancelled');
}

const probe = resolve(process.env.MEDIATHING_BRIDGE_PROBE_ROOT ?? '/tmp/mediathing-probe');
const src = resolve(probe,'apps/mediathing-probe');
const target = resolve(src,'.mediathing-wireless-deploy');
const dist = resolve(target,'dist');
const push = readFileSync(resolve(src,'scripts/push.ts'),'utf8');
const manifest = JSON.parse(readFileSync(resolve(src,'public/manifest.json'),'utf8'));
// A distinct, fixed app ID so the network diagnostic remains available.
Object.assign(manifest, {id:'e3d5415f-ecab-4ed5-a774-f627f32b0507',name:'MediaThing',version:'0.8.0-dev.2',description:'Wireless MediaThing development build',permissions:['net.fetch'],config:[]});
delete manifest.settings;
delete manifest.role;
delete manifest.overlay;
mkdirSync(target,{recursive:true,mode:0o700}); chmodSync(target,0o700);
mkdirSync(resolve(target,'scripts'),{recursive:true});
writeFileSync(resolve(target,'scripts/push.ts'),push);
rmSync(dist,{recursive:true,force:true});
cpSync(resolve(root,'apps/ui/dist'),dist,{recursive:true});
const index = resolve(dist,'index.html');
const html = readFileSync(index,'utf8');
if (!html.includes('<head>')) throw Error('Unexpected built HTML; cannot insert bridge configuration');
// Build only contains public code. Inject local credentials in the private deployment copy.
const config = JSON.stringify({gateway:`http://${host}:${port}`,token});
writeFileSync(resolve(dist,'bridge-config.js'),`window.__MEDIATHING_BRIDGE__=${config};\n`,{mode:0o600});
writeFileSync(index,html.replace('<head>',`<head>\n<script src="./bridge-config.js"></script>`));
writeFileSync(resolve(dist,'manifest.json'),JSON.stringify(manifest,null,2));
try {
  const result=spawnSync('bun',['scripts/push.ts','--skip-build','--no-slot'],{cwd:target,stdio:'inherit'});
  if(result.status!==0) throw Error(`BridgeThing installation failed (${result.status})`);
} finally {
  // Remove credential-bearing staging copy even if the push fails.
  rmSync(dist,{recursive:true,force:true});
}
console.log('Installed MediaThing separately from the network diagnostic.');
