import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormularioPoliticaCancelacion } from './formulario-politica-cancelacion';

describe('FormularioPoliticaCancelacion (CR-01)', () => {
  let fixture: ComponentFixture<FormularioPoliticaCancelacion>;
  let el: HTMLElement;
  let emitido: number[];

  beforeEach(() => {
    fixture = TestBed.createComponent(FormularioPoliticaCancelacion);
    fixture.componentRef.setInput('horasActuales', 48);
    emitido = [];
    fixture.componentInstance.guardar.subscribe((h) => emitido.push(h));
    fixture.detectChanges();
    el = fixture.nativeElement;
  });

  const campo = () => el.querySelector('input') as HTMLInputElement;
  const escribir = (valor: string) => {
    campo().value = valor;
    campo().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const botonGuardar = () => el.querySelector('button') as HTMLButtonElement;

  it('muestra el plazo vigente con 48 horas por defecto', () => {
    expect(campo().value).toBe('48');
    expect(el.textContent).toContain('48 horas (2 días)');
    expect(botonGuardar().disabled).toBe(true); // sin cambios
  });

  it('emite el nuevo plazo en horas', () => {
    escribir('24');
    botonGuardar().click();
    expect(emitido).toEqual([24]);
  });

  it('no emite un plazo fuera de rango y explica el límite', () => {
    escribir('0');
    fixture.componentInstance.enviar();
    fixture.detectChanges();

    expect(emitido).toEqual([]);
    expect(el.querySelector('.error-campo')?.textContent).toContain('entre 1 y 720');
    expect(botonGuardar().disabled).toBe(true);
  });

  it('actualiza el campo cuando cambia el plazo guardado', () => {
    fixture.componentRef.setInput('horasActuales', 72);
    fixture.detectChanges();

    expect(campo().value).toBe('72');
    expect(el.textContent).toContain('72 horas (3 días)');
  });
});
