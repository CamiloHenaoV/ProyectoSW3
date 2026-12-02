import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

const frontendRoot = process.cwd();
const repositoryRoot = resolve(frontendRoot, '..');
const apiProject = resolve(repositoryRoot, 'backend', 'CitasMedicas.Api', 'CitasMedicas.Api.csproj');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  outputDir: 'test-results',
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    ...devices['Desktop Chrome']
  },
  webServer: [
    {
      command: `dotnet run --project "${apiProject}" --no-launch-profile --urls http://localhost:5039`,
      cwd: repositoryRoot,
      url: 'http://localhost:5039/health',
      timeout: 180_000,
      reuseExistingServer: false,
      env: {
        ASPNETCORE_ENVIRONMENT: 'Development',
        MongoDbSettings__ConnectionString: 'mongodb://localhost:27017',
        MongoDbSettings__DatabaseName: 'piedrazul_e2e',
        Keycloak__Authority: 'http://localhost:8080/realms/piedrazul',
        Keycloak__Audience: 'piedrazul-api'
      }
    },
    {
      command: 'npm start -- --host 0.0.0.0 --port 4200',
      cwd: frontendRoot,
      url: 'http://localhost:4200',
      timeout: 180_000,
      reuseExistingServer: false
    }
  ]
});
