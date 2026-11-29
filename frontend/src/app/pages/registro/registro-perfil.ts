import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CompletarPerfilPacienteRequest } from '../../core/models/paciente.model';
import { PacientesService } from '../../core/services/pacientes.service';
import { mensajeDeError } from '../../core/utils/http-errores';
import { FormularioRegistroPaciente } from '../../shared/organisms/formulario-registro-paciente/formulario-registro-paciente';

@Component({
  selector: 'app-registro-perfil',
  imports: [FormularioRegistroPaciente],
  template: `
    <section class="pagina--registro">
      <header class="page-header">
        <h2>Completa tu perfil</h2>
        <p class="page-intro">
          Tu cuenta ya está protegida por Keycloak. Estos datos se guardarán en el perfil de paciente.
        </p>
      </header>

      <div class="registro-panel">
        <app-formulario-registro-paciente
          [enviando]="cargando()"
          (registrar)="completarPerfil($event)"
        />
        @if (mensaje()) {
          <p class="aviso" [class.aviso--error]="esError()" [class.aviso--exito]="!esError()" role="status">
            {{ mensaje() }}
          </p>
        }
      </div>
    </section>
  `,
  styles: `
    .pagina--registro { display: grid; justify-items: center; gap: 2rem; padding-top: 1rem; }
    .page-header { text-align: center; justify-items: center; border-bottom: none; }
    .registro-panel { width: min(100%, 480px); display: grid; gap: 1rem; }
  `
})
export class RegistroPerfilPage {
  private readonly auth = inject(AuthService);
  private readonly pacientesService = inject(PacientesService);
  private readonly router = inject(Router);

  cargando = signal(false);
  mensaje = signal('');
  esError = signal(false);

  completarPerfil(request: CompletarPerfilPacienteRequest): void {
    this.cargando.set(true);
    this.mensaje.set('');

    this.pacientesService.completarPerfil(request).subscribe({
      next: () => {
        this.cargando.set(false);
        this.esError.set(false);
        this.mensaje.set('Perfil creado. Ya puedes agendar tu cita.');
        setTimeout(() => this.router.navigateByUrl(this.auth.rutaInicio()), 1000);
      },
      error: (error) => {
        this.cargando.set(false);
        this.esError.set(true);
        this.mensaje.set(mensajeDeError(
          error,
          'No fue posible guardar el perfil. Verifica tu correo en Keycloak e intenta de nuevo.'
        ));
      }
    });
  }
}
