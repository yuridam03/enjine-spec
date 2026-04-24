module.exports = {
  apps: [
    {
      name: 'enjine-test',
      script: 'node_modules/.bin/next',
      // Legacy rollback only. The official test-env runtime is systemd + User=enjine_deployer.
      args: 'start -p 3037',
      cwd: '/var/www/enjine-test',
      env_file: '.env.production',
      instances: 1,
      autorestart: true,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3037,
      },
    },
  ],
}
