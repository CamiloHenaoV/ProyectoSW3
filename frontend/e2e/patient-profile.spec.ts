import { expect, test } from '@playwright/test';
import { completarPerfil, iniciarSesion } from './helpers/flows';
import { crearUsuarioPrueba } from './helpers/keycloak';

test('el paciente crea su perfil y consulta su lista inicial de citas', async ({ page }) => {
  const usuario = await crearUsuarioPrueba('Paciente');
  try {
    await iniciarSesion(page, usuario);
    await completarPerfil(page);
    await page.goto('/mis-citas');

    await expect(page.getByRole('heading', { name: 'Mis citas' })).toBeVisible();
    await expect(page.getByText(/Todavía no tienes citas/)).toBeVisible();
  } finally {
    await usuario.eliminar();
  }
});

test('una sesión anónima no puede abrir Mis citas ni consultar configuración', async ({ page, request }) => {
  const respuestaApi = await request.get('http://localhost:5039/api/configuracion');
  expect(respuestaApi.status()).toBe(401);

  await page.goto('/mis-citas');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
});
