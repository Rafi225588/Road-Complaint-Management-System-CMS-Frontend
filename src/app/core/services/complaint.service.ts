import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

export interface ComplaintResponse {
  id: number;
  trackingNumber: string;
  userId: number;
  phoneNumber: string;
  divisionId: number;
  divisionName: string | null;
  districtId: number;
  districtName: string | null;
  upazilaId: number;
  upazilaName: string | null;
  roadName: string;
  roadLocation: string;
  title: string;
  description: string;
  problemTypeId: number;
  problemTypeName: string | null;
  statusId: number;
  statusCode: string | null;
  statusName: string | null;
  assignmentStatus: string | null;
  submittedAt: string;
  resolvedAt: string | null;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: number | null;
}

export interface ComplaintStatusResponse {
  id: number;
  code: string;
  name: string;
}

export interface ComplaintStatusHistoryResponse {
  id: number;
  previousStatus: string | null;
  newStatus: string;
  changedBy: string;
  remarks: string | null;
  changedAt: string;
}

export interface ComplaintFilterRequest {
  trackingNumber?: string;
  statusId?: number | null;
  divisionId?: number | null;
  districtId?: number | null;
  upazilaId?: number | null;
  problemTypeId?: number | null;
  assignmentStatus?: string | null;
  from?: string | null;
  to?: string | null;
}

export interface ComplaintPageResponse {
  content: ComplaintResponse[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
}

export interface ComplaintSummaryResponse {
  totalComplaints: number;
  newComplaints: number;
  inProgressComplaints: number;
  resolvedComplaints: number;
  rejectedComplaints: number;
}

export interface RejectComplaintRequest {
  reason: string;
}

export interface ComplaintAttachmentResponse {
  id: number;
  complaintId: number;
  fileName: string;
  fileType: string | null;
  fileSize: number | null;
  uploadedAt: string;
}

export interface ComplaintReopenHistoryResponse {
  id: number;
  complaintId: number;
  reopenNumber: number;
  reason: string;
  reopenedAt: string;
}

@Injectable({
  providedIn: 'root',
})
export class ComplaintService {
  private http = inject(HttpClient);

  getComplaints(page: number = 0, size: number = 10): Observable<ComplaintPageResponse> {
    return this.http.get<ComplaintPageResponse>(`${API_BASE_URL}/api/v1/complaints`, {
      params: {
        page,
        size,
        sort: 'submittedAt,desc',
      },
    });
  }

  searchComplaints(
    filter: ComplaintFilterRequest,
    page: number = 0,
    size: number = 10,
  ): Observable<ComplaintPageResponse> {
    return this.http.post<ComplaintPageResponse>(
      `${API_BASE_URL}/api/v1/complaints/search`,
      filter,
      {
        params: {
          page,
          size,
          sort: 'submittedAt,desc',
        },
      },
    );
  }

  getComplaintById(id: number): Observable<ComplaintResponse> {
    return this.http.get<ComplaintResponse>(`${API_BASE_URL}/api/v1/complaints/${id}`);
  }

  getComplaintByTrackingNumber(trackingNumber: string): Observable<ComplaintResponse> {
    return this.http.get<ComplaintResponse>(
      `${API_BASE_URL}/api/v1/complaints/tracking/${encodeURIComponent(trackingNumber)}`,
    );
  }

  getActiveStatuses(): Observable<ComplaintStatusResponse[]> {
    return this.http.get<ComplaintStatusResponse[]>(`${API_BASE_URL}/api/complaints/statuses`);
  }

  getComplaintStatusHistory(complaintId: number): Observable<ComplaintStatusHistoryResponse[]> {
    return this.http.get<ComplaintStatusHistoryResponse[]>(
      `${API_BASE_URL}/api/complaints/${complaintId}/status-history`,
    );
  }

  getComplaintSummary(): Observable<ComplaintSummaryResponse> {
    return this.http.get<ComplaintSummaryResponse>(`${API_BASE_URL}/api/v1/complaints/summary`);
  }

  inProgressComplaint(complaintId: number): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/api/complaints/${complaintId}/in-progress`, {});
  }

  resolveComplaint(complaintId: number): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/api/complaints/${complaintId}/resolve`, {});
  }

  rejectComplaint(complaintId: number, request: RejectComplaintRequest): Observable<void> {
    return this.http.post<void>(`${API_BASE_URL}/api/complaints/${complaintId}/reject`, request);
  }

  getComplaintAttachments(complaintId: number): Observable<ComplaintAttachmentResponse[]> {
    return this.http.get<ComplaintAttachmentResponse[]>(
      `${API_BASE_URL}/api/v1/complaints/${complaintId}/attachments`,
    );
  }

  getComplaintAttachmentFile(complaintId: number, attachmentId: number): Observable<Blob> {
    return this.http.get(
      `${API_BASE_URL}/api/v1/complaints/${complaintId}/attachments/${attachmentId}/file`,
      { responseType: 'blob' },
    );
  }

  getComplaintReopenHistory(complaintId: number): Observable<ComplaintReopenHistoryResponse[]> {
    return this.http.get<ComplaintReopenHistoryResponse[]>(
      `${API_BASE_URL}/api/v1/complaints/${complaintId}/reopen-history`,
    );
  }
}
