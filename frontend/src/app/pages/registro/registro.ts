import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Button } from '../../shared/atoms/button/button';

@Component({
  selector: 'app-registro',
  imports: [Button, RouterLink],
  template: `
    <section class="pagina--registro">
      <header class="page-header">
        <h2>Crea tu cuenta</h2>
        <p class="page-intro">
          La cuenta se crea de forma segura en Cloud-IAM. Después completarás tu perfil de paciente.
        </p>
      </header>

      <div class="registro-panel">
        @if (auth.usaFormularioPropio) {
          <p class="aviso aviso--error" role="alert">
            El registro hospedado requiere iniciar sesión con Keycloak.
          </p>
        } @else {
          <app-button
            [label]="cargando() ? 'Abriendo registro seguro…' : 'Continuar con Keycloak'"
            [disabled]="cargando()"
            (clicked)="registrarConKeycloak()"
          />
        }

        @if (error()) {
          <p class="aviso aviso--error" role="alert">{{ error() }}</p>
        }

        <p class="enlace">¿Ya tienes cuenta? <a routerLink="/login">Inicia sesión</a></p>
      </div>
    </section>
  `,
  styles: `
    .pagina--registro { display: grid; justify-items: center; gap: 2rem; padding-top: 1rem; }
    .page-header { text-align: center; justify-items: center; border-bottom: none; }
    .registro-panel { width: min(100%, 480px); display: grid; gap: 1rem; }
    .enlace { margin: 0; text-align: center; }
    .enlace a { color: var(--ink); font-weight: 700; text-decoration: underline; text-underline-offset: 0.18rem; }
  `
})
export class RegistroPage {
  readonly auth = inject(AuthService);
  cargando = signal(false);
  error = signal('');

  async registrarConKeycloak(): Promise<void> {
    this.error.set('');
    this.cargando.set(true);
    try {
      await this.auth.iniciarRegistro();
    } catch {
      this.cargando.set(false);
      this.error.set('No fue posible abrir el registro seguro de Keycloak. Intenta de nuevo.');
    }
  }
}
