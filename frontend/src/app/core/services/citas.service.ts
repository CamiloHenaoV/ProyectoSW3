import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import {AgendarCitaRequest,CancelarCitaRequest,CitaListado,FranjaDisponible,ReagendarCitaRequest} from '../models/cita.model';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class CitasService {
  private http = inject(HttpClient);
  private baseUrl = `${environment.apiUrl}/citas`;

  /** RF1 / RF4: citas de un médico o terapista en una fecha. */
  listarPorMedicoYFecha(medicoId: string, fecha: string): Observable<CitaListado[]> {
    const params = new HttpParams().set('medicoId', medicoId).set('fecha', fecha);
    return this.http.get<CitaListado[]>(this.baseUrl, { params });
  }

  /** RF5: historial de citas de un paciente a partir de su cédula. */
  historialPorDocumento(documento: string): Observable<CitaListado[]> {
    const params = new HttpParams().set('documento', documento);
    return this.http.get<CitaListado[]>(`${this.baseUrl}/historial`, { params });
  }

  misCitas(): Observable<CitaListado[]> {
    return this.http.get<CitaListado[]>(`${this.baseUrl}/mis-citas`);
  }

  obtenerFranjasDisponibles(medicoId: string, fecha: string): Observable<FranjaDisponible[]> {
    const params = new HttpParams().set('medicoId', medicoId).set('fecha', fecha);
    return this.http.get<FranjaDisponible[]>(`${this.baseUrl}/franjas-disponibles`, { params });
  }

  agendar(request: AgendarCitaRequest): Observable<CitaListado> {
    return this.http.post<CitaListado>(`${this.baseUrl}/agendar`, request);
  }

  /** CR-01: la justificación es una categoría de la lista y, si es «Otro», el motivo escrito. */
  cancelar(id: string, justificacion: { categoria?: string; motivo?: string } = {}): Observable<void> {
    const cuerpo: CancelarCitaRequest = {};
    if (justificacion.categoria) cuerpo.categoria = justificacion.categoria;
    const limpio = justificacion.motivo?.trim();
    if (limpio && justificacion.categoria === 'Otro') cuerpo.motivo = limpio;
    return this.http.put<void>(`${this.baseUrl}/${id}/cancelar`, cuerpo);
  }

  reagendar(id: string, request: ReagendarCitaRequest): Observable<CitaListado> {
    return this.http.put<CitaListado>(`${this.baseUrl}/${id}/reagendar`, request);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
