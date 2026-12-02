import { expect, test } from '@playwright/test';
import { iniciarSesion } from './helpers/flows';
import { crearUsuarioPrueba } from './helpers/keycloak';

test('el administrador cambia la configuración y la ve persistida al volver a cargar', async ({ page }) => {
  const usuario = await crearUsuarioPrueba('Administrador');
  try {
    await iniciarSesion(page, usuario);
    await page.goto('/admin/configuracion');
    const cargaConfiguracion = page.waitForResponse((response) =>
      response.url().includes('/api/configuracion/650000000000000000000011') &&
      response.request().method() === 'GET' &&
      response.ok()
    );
    await page.getByRole('combobox', { name: 'Selecciona un médico o terapista' })
      .selectOption({ label: 'Dra. E2E Piedrazul · Medicina General' });
    await cargaConfiguracion;

    const intervalo = page.locator('input[type="number"]').first();
    await expect(intervalo).toHaveValue(/^(30|20)$/);
    await intervalo.fill('20');
    const respuestaGuardar = page.waitForResponse((response) =>
      response.url().endsWith('/api/configuracion') && response.request().method() === 'PUT'
    );
    await page.getByRole('button', { name: 'Guardar configuración' }).click();
    const configuracionGuardada = await respuestaGuardar;
    expect(configuracionGuardada.ok()).toBeTruthy();
    expect((await configuracionGuardada.json()).intervaloMinutos).toBe(20);
    await expect(page.getByRole('status')).toContainText('Configuración guardada.');

    await page.reload();
    await expect(page.getByText(/cada 20 min/)).toBeVisible();
  } finally {
    await usuario.eliminar();
  }
});

test('un paciente autenticado no puede entrar a la configuración administrativa', async ({ page }) => {
  const usuario = await crearUsuarioPrueba('Paciente');
  try {
    await iniciarSesion(page, usuario);
    await page.goto('/admin/configuracion');
    await expect(page).toHaveURL(/\/no-autorizado$/);
    await expect(page.getByRole('heading', {
      name: 'Esta sección no está disponible para tu rol'
    })).toBeVisible();
  } finally {
    await usuario.eliminar();
  }
});
