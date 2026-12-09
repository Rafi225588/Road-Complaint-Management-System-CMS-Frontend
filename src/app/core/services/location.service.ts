import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface Division {
  id: number;
  divisionName: string;
  divisionBanglaName: string;
}

export interface District {
  id: number;
  districtName: string;
  districtBanglaName: string;
}

@Injectable({
  providedIn: 'root',
})
export class LocationService {
  constructor(private http: HttpClient) {}

  getDivisions(): Observable<Division[]> {
    return this.http.get<Division[]>(`${API_BASE_URL}/api/v1/divisions`);
  }

  getDistricts(divisionId: number): Observable<District[]> {
    return this.http.get<District[]>(`${API_BASE_URL}/api/v1/districts`, {
      params: {
        divisionId: divisionId.toString(),
      },
    });
  }
}
