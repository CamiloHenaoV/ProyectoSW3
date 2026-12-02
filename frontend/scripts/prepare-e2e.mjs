import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const frontendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(frontendRoot, '..');
const databaseName = 'piedrazul_e2e';
const mongoContainer = 'piedrazul-mongo';
const realmMetadataUrl = 'http://localhost:8080/realms/piedrazul/.well-known/openid-configuration';

function run(command, args) {
  execFileSync(command, args, { cwd: repositoryRoot, stdio: 'inherit' });
}

async function waitForMongo() {
  const deadline = Date.now() + 60_000;
  let lastError = 'MongoDB no respondió al ping.';

  while (Date.now() < deadline) {
    try {
      execFileSync('docker', [
        'exec', mongoContainer, 'mongosh', '--quiet', '--eval',
        'if (db.adminCommand({ ping: 1 }).ok !== 1) quit(1)'
      ], { cwd: repositoryRoot, stdio: 'ignore' });
      return;
    } catch (error) {
      lastError = error.message;
      await delay(1_000);
    }
  }

  throw new Error(`MongoDB no quedó disponible en 60 segundos: ${lastError}`);
}

async function waitForKeycloak() {
  const deadline = Date.now() + 180_000;
  let lastError = 'El realm todavía no respondió.';

  while (Date.now() < deadline) {
    try {
      const response = await fetch(realmMetadataUrl, { signal: AbortSignal.timeout(3_000) });
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await delay(1_000);
  }

  throw new Error(`Keycloak no importó el realm Piedrazul en 180 segundos: ${lastError}`);
}

function resetE2eDatabase() {
  const seed = `
    const target = '${databaseName}';
    if (db.getName() !== target) throw new Error('Database target mismatch.');
    db.dropDatabase();
    db.medicos.insertMany([
      { _id: ObjectId('650000000000000000000011'), Nombre: 'Dra. E2E Piedrazul', Especialidad: 'Medicina General', Activo: true }
    ]);
    db.configuraciones_medico.insertMany([
      {
        MedicoId: '650000000000000000000011',
        DiasAtencion: [0, 1, 2, 3, 4, 5, 6],
        HoraInicio: '08:00:00',
        HoraFin: '20:00:00',
        IntervaloMinutos: 30,
        SemanasHabilitadas: 8,
        FechaActualizacion: new Date()
      }
    ]);
  `;

  run('docker', [
    'exec', mongoContainer, 'mongosh', '--quiet',
    `mongodb://localhost:27017/${databaseName}`, '--eval', seed
  ]);
}

run('docker', ['compose', 'up', '-d', 'mongo', 'keycloak']);
await Promise.all([waitForMongo(), waitForKeycloak()]);
resetE2eDatabase();
console.log(`E2E listo: MongoDB aislado '${databaseName}' y realm Keycloak local disponible.`);
