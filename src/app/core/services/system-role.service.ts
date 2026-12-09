import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface SystemRoleResponse {
  id: number;
  roleName: string;
  description: string | null;
  active: boolean;
  createdAt: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class SystemRoleService {
  private http = inject(HttpClient);

  getRoles(): Observable<SystemRoleResponse[]> {
    return this.http.get<SystemRoleResponse[]>(`${API_BASE_URL}/api/v1/system-roles`);
  }
}
