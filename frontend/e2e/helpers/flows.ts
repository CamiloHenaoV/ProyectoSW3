import { randomInt } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { UsuarioPrueba } from './keycloak';

export async function iniciarSesion(page: Page, usuario: UsuarioPrueba): Promise<void> {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.locator('#username').fill(usuario.email);
  await page.locator('#password').fill(usuario.password);
  await page.locator('#kc-login').click();
  await expect(page).toHaveURL(/\/(agendar|admin\/configuracion)$/);
}

export async function completarPerfil(page: Page): Promise<void> {
  await page.goto('/registro/perfil');
  await page.getByLabel('Cédula').fill(String(randomInt(1_000_000_000, 9_999_999_999)));
  await page.getByLabel('Teléfono celular').fill('3001234567');
  await page.getByRole('button', { name: 'Guardar perfil' }).click();
  await expect(page).toHaveURL(/\/agendar$/);
}
