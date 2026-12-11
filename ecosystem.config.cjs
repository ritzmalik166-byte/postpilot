// PM2 process list for the server: API, background worker (scheduler/publisher) and the Next.js site.
// Start or reload all three with:  pm2 startOrReload ecosystem.config.cjs --update-env
module.exports = {
  apps: [
    { name: 'postpilot-api', cwd: './backend', script: 'src/server.js', env: { NODE_ENV: 'production' } },
    { name: 'postpilot-worker', cwd: './backend', script: 'src/workers/index.js', env: { NODE_ENV: 'production' } },
    { name: 'postpilot-web', cwd: './frontend', script: 'node_modules/next/dist/bin/next', args: 'start -p 3100', env: { NODE_ENV: 'production' } },
  ],
};
