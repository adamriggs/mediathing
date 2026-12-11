import { appLinks, resolveAppLink } from '../../../packages/device-google-tv/src/appLinks.js';
import { GoogleTvSession, listSavedTargets } from '../../../packages/device-google-tv/src/session.js';
import { setTimeout as wait } from 'node:timers/promises';

const [host, id] = process.argv.slice(2);
if (!host || !id) {
  console.log('Usage: tsx apps/gateway/src/probeGoogleTvApp.ts <paired-TV-IP> <app-id>');
  console.log('Candidate apps:', Object.keys(appLinks).join(', '));
  process.exit(2);
}
const session = new GoogleTvSession(host);
try {
  const link = resolveAppLink(id);
  const target = (await listSavedTargets()).find(target => target.host === host);
  if (!target) throw new Error('Select a previously paired television');
  await session.connect();
  console.log('Target:', target.name, target.host);
  console.log('Before:', session.status().currentApp ?? '(not reported)');
  console.log('Sending:', id, link);
  await session.launchApp(id);
  console.log('Dispatched; waiting briefly for foreground-app report...');
  for (let i = 0; i < 3; i++) {
    await wait(1000);
    console.log(`After ${i + 1}s:`, session.status().currentApp ?? '(not reported)', session.status().state);
  }
  console.log('Verify visually on the television; dispatch alone is not proof of launch.');
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  session.close();
}
