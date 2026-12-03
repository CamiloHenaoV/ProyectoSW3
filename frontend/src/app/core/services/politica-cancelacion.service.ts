import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PoliticaCancelacion } from '../models/politica-cancelacion.model';

/** CR-01: consulta y cambio del plazo de cancelación (el backend lo lee en cada cancelación). */
@Injectable({ providedIn: 'root' })
export class PoliticaCancelacionService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/politica-cancelacion`;

  obtener(): Observable<PoliticaCancelacion> {
    return this.http.get<PoliticaCancelacion>(this.url);
  }

  actualizar(horasAnticipacion: number): Observable<PoliticaCancelacion> {
    return this.http.put<PoliticaCancelacion>(this.url, { horasAnticipacion });
  }
}
