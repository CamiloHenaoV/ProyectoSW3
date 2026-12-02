import { randomUUID } from 'node:crypto';

const keycloakUrl = 'http://localhost:8080';
const realm = 'piedrazul';

export interface UsuarioPrueba {
  email: string;
  password: string;
  eliminar: () => Promise<void>;
}

export async function crearUsuarioPrueba(rol: 'Paciente' | 'Administrador'): Promise<UsuarioPrueba> {
  const identificador = randomUUID();
  const username = `e2e-${rol.toLowerCase()}-${identificador}`;
  const email = `${username}@example.test`;
  const password = `E2e-${identificador}-Aa1!`;
  const tokenResponse = await fetch(`${keycloakUrl}/realms/master/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'password',
      client_id: 'admin-cli',
      username: 'admin',
      password: process.env.E2E_KEYCLOAK_ADMIN_PASSWORD ?? 'admin'
    })
  });

  if (!tokenResponse.ok) {
    throw new Error(`No fue posible autenticar el administrador local de Keycloak (HTTP ${tokenResponse.status}).`);
  }

  const { access_token: accessToken } = await tokenResponse.json();
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json'
  };
  const createResponse = await fetch(`${keycloakUrl}/admin/realms/${realm}/users`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      username,
      email,
      firstName: 'Usuario',
      lastName: 'E2E',
      enabled: true,
      emailVerified: true,
      credentials: [{ type: 'password', value: password, temporary: false }]
    })
  });

  if (createResponse.status !== 201) {
    throw new Error(`Keycloak no pudo crear el usuario E2E (HTTP ${createResponse.status}).`);
  }

  const location = createResponse.headers.get('location');
  if (!location) {
    throw new Error('Keycloak creó el usuario E2E sin devolver su identificador.');
  }
  const userId = location.split('/').pop();
  if (!userId) {
    throw new Error('La ubicación del usuario E2E no contiene un identificador.');
  }

  const roleResponse = await fetch(`${keycloakUrl}/admin/realms/${realm}/roles/${rol}`, { headers });
  if (!roleResponse.ok) {
    throw new Error(`Keycloak no encontró el rol E2E '${rol}' (HTTP ${roleResponse.status}).`);
  }
  const role = await roleResponse.json();
  const mappingResponse = await fetch(
    `${keycloakUrl}/admin/realms/${realm}/users/${userId}/role-mappings/realm`,
    { method: 'POST', headers, body: JSON.stringify([role]) }
  );
  if (!mappingResponse.ok) {
    throw new Error(`Keycloak no pudo asignar el rol E2E '${rol}' (HTTP ${mappingResponse.status}).`);
  }

  return {
    email,
    password,
    eliminar: async () => {
      const response = await fetch(`${keycloakUrl}/admin/realms/${realm}/users/${userId}`, {
        method: 'DELETE',
        headers
      });
      if (!response.ok && response.status !== 404) {
        throw new Error(`Keycloak no pudo eliminar el usuario E2E (HTTP ${response.status}).`);
      }
    }
  };
}
