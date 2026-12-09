import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface OfficerRegistrationRequest {
  fullName: string;
  email: string;
  password: string;
  phoneNumber: string;
  employeeId: string;
  designation: string;
  districtId: number;
  officerType: 'MAIN_OFFICER' | 'SUPPORTING_OFFICER';
}

export interface VerifyEmailRequest {
  email: string;
  otp: string;
}

export interface ResendOtpRequest {
  email: string;
}

@Injectable({
  providedIn: 'root',
})
export class OfficerRegistrationService {
  constructor(private http: HttpClient) {}

  registerOfficer(data: OfficerRegistrationRequest): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/api/officers/register`, data);
  }

  verifyEmail(data: VerifyEmailRequest): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/api/officers/verify-email`, data);
  }

  resendOtp(data: ResendOtpRequest): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/api/officers/resend-otp`, data);
  }
}
