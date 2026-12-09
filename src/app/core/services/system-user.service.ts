import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface SystemUserResponse {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  employeeId: string;
  designation: string;
  roleId: number;
  roleName: string;
  requestedDistrictId: number | null;
  requestedDistrictName: string | null;
  officerType: string | null;
  emailVerified: boolean;
  active: boolean;
  holdsDistrictSlot: boolean | null;
  districtAssignedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SystemUserPageResponse {
  content: SystemUserResponse[];
  totalElements: number;
  totalPages: number;
  size: number;
  number: number;
  first: boolean;
  last: boolean;
  numberOfElements: number;
  empty: boolean;
}

export interface UpdateMyProfileRequest {
  fullName: string;
  phoneNumber: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface RequestEmailChangeRequest {
  newEmail: string;
}

export interface VerifyEmailChangeRequest {
  email: string;
  otp: string;
}

@Injectable({
  providedIn: 'root',
})
export class SystemUserService {
  private http = inject(HttpClient);
  private apiUrl = `${API_BASE_URL}/api/v1/system-users`;

  getOfficers(
    page: number = 0,
    size: number = 10,
    districtId?: number,
    officerType?: string,
    active?: boolean,
  ): Observable<SystemUserPageResponse> {
    let params = new HttpParams().set('page', page).set('size', size);

    if (districtId !== undefined) {
      params = params.set('districtId', districtId);
    }

    if (officerType) {
      params = params.set('officerType', officerType);
    }

    if (active !== undefined) {
      params = params.set('active', active);
    }

    return this.http.get<SystemUserPageResponse>(`${this.apiUrl}/officers`, { params });
  }

  getOfficerById(id: number): Observable<SystemUserResponse> {
    return this.http.get<SystemUserResponse>(`${this.apiUrl}/officers/${id}`);
  }

  updateOfficerStatus(id: number, active: boolean): Observable<SystemUserResponse> {
    const params = new HttpParams().set('active', active);

    return this.http.patch<SystemUserResponse>(`${this.apiUrl}/officers/${id}/status`, null, {
      params,
    });
  }

  getMyProfile(): Observable<SystemUserResponse> {
    return this.http.get<SystemUserResponse>(`${this.apiUrl}/me`);
  }

  updateMyProfile(request: UpdateMyProfileRequest): Observable<SystemUserResponse> {
    return this.http.patch<SystemUserResponse>(`${this.apiUrl}/me/profile`, request);
  }

  changePassword(request: ChangePasswordRequest): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/me/change-password`, request);
  }

  requestEmailChange(request: RequestEmailChangeRequest): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/me/email-change/request`, request);
  }

  verifyEmailChange(request: VerifyEmailChangeRequest): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/me/email-change/verify`, request);
  }
}
