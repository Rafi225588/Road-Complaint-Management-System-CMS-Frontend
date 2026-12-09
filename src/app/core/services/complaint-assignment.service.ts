import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface ComplaintAssignmentResponse {
  assignmentId: number;
  complaintId: number;
  trackingNumber: string;
  assignedToId: number | null;
  assignedToName: string | null;
  assignedById: number | null;
  assignedByName: string | null;
  status: string;
  assignedAt: string;
  updatedAt: string;
}

export interface ComplaintAssignmentHistoryResponse {
  id: number;
  complaintId: number;
  performedById: number | null;
  performedByName: string | null;
  fromOfficerId: number | null;
  fromOfficerName: string | null;
  toOfficerId: number | null;
  toOfficerName: string | null;
  previousStatus: string | null;
  newStatus: string;
  remarks: string | null;
  actionAt: string;
}

@Injectable({
  providedIn: 'root',
})
export class ComplaintAssignmentService {
  private http = inject(HttpClient);

  getCurrentAssignment(complaintId: number): Observable<ComplaintAssignmentResponse> {
    return this.http.get<ComplaintAssignmentResponse>(
      `${API_BASE_URL}/api/complaint-assignments/${complaintId}`,
    );
  }

  getMyAssignedComplaints(): Observable<ComplaintAssignmentResponse[]> {
    return this.http.get<ComplaintAssignmentResponse[]>(
      `${API_BASE_URL}/api/complaint-assignments/my-complaints`,
    );
  }

  getMyReturnedComplaints(): Observable<ComplaintAssignmentResponse[]> {
    return this.http.get<ComplaintAssignmentResponse[]>(
      `${API_BASE_URL}/api/complaint-assignments/my-returned-complaints`,
    );
  }

  getAssignmentHistory(complaintId: number): Observable<ComplaintAssignmentHistoryResponse[]> {
    return this.http.get<ComplaintAssignmentHistoryResponse[]>(
      `${API_BASE_URL}/api/complaint-assignments/${complaintId}/history`,
    );
  }

  forwardToSupportingOfficer(complaintId: number, remarks?: string): Observable<void> {
    return this.http.post<void>(
      `${API_BASE_URL}/api/complaint-assignments/${complaintId}/forward`,
      null,
      { params: remarks ? { remarks } : {} },
    );
  }

  returnToMainOfficer(complaintId: number, remarks?: string): Observable<void> {
    return this.http.post<void>(
      `${API_BASE_URL}/api/complaint-assignments/${complaintId}/return`,
      null,
      { params: remarks ? { remarks } : {} },
    );
  }
}
