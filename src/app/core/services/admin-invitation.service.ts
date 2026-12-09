import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface AcceptAdminInvitationRequest {
  token: string;
  fullName: string;
  password: string;
  phoneNumber: string;
}

@Injectable({
  providedIn: 'root',
})
export class AdminInvitationService {
  private http = inject(HttpClient);
  private apiUrl = `${API_BASE_URL}/api/v1/admin-invitations`;

  sendInvitation(email: string): Observable<void> {
    return this.http.post<void>(this.apiUrl, { email });
  }

  acceptInvitation(request: AcceptAdminInvitationRequest): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/accept`, request);
  }
}
