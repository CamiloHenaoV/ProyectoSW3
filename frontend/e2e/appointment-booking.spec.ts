import { expect, test } from '@playwright/test';
import { completarPerfil, iniciarSesion } from './helpers/flows';
import { crearUsuarioPrueba } from './helpers/keycloak';

test('el paciente agenda una cita y la consulta desde Mis citas', async ({ page }) => {
  const usuario = await crearUsuarioPrueba('Paciente');
  try {
    await iniciarSesion(page, usuario);
    await completarPerfil(page);
    await page.goto('/agendar');

    await page.getByRole('combobox', { name: 'Médico o terapista' })
      .selectOption({ label: 'Dra. E2E Piedrazul · Medicina General' });

    const primerDiaDisponible = page.locator(
      '[aria-label="Día de la cita"] button[role="radio"]:not(:disabled)'
    ).first();
    await expect(primerDiaDisponible).toBeVisible();
    await primerDiaDisponible.click();

    const horarios = page.getByRole('radiogroup', { name: /Horarios de la/ });
    const primerHorario = horarios.getByRole('radio').first();
    await expect(primerHorario).toBeVisible();
    await primerHorario.click();
    await page.getByRole('button', { name: 'Confirmar cita' }).click();

    await expect(page.getByRole('status')).toContainText('Tu cita quedó agendada');
    await page.getByRole('link', { name: 'Ver mis citas' }).click();
    await expect(page.getByRole('heading', { name: 'Mis citas' })).toBeVisible();
    await expect(page.getByText('Dra. E2E Piedrazul')).toBeVisible();
    await expect(page.getByText('Agendada')).toBeVisible();
  } finally {
    await usuario.eliminar();
  }
});
