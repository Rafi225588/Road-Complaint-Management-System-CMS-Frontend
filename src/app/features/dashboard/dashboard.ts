import { ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, forkJoin, Observable } from 'rxjs';
import { AuthService, LoginResponse } from '../../core/services/auth.service';
import { LocationService, Division, District } from '../../core/services/location.service';
import { SystemRoleService, SystemRoleResponse } from '../../core/services/system-role.service';
import { AdminInvitationService } from '../../core/services/admin-invitation.service';
import {
  ComplaintService,
  ComplaintResponse,
  ComplaintPageResponse,
  ComplaintStatusResponse,
  ComplaintSummaryResponse,
  ComplaintStatusHistoryResponse,
  ComplaintAttachmentResponse,
  ComplaintReopenHistoryResponse,
} from '../../core/services/complaint.service';

interface LoadedAttachment extends ComplaintAttachmentResponse {
  isImage: boolean;
  objectUrl: string | null;
  loadingFile: boolean;
  fileError: boolean;
}
import {
  ComplaintAssignmentService,
  ComplaintAssignmentResponse,
  ComplaintAssignmentHistoryResponse,
} from '../../core/services/complaint-assignment.service';
import {
  SystemUserService,
  SystemUserResponse,
  SystemUserPageResponse,
} from '../../core/services/system-user.service';

type ComplaintAction = 'START_PROGRESS' | 'RESOLVE' | 'REJECT' | 'FORWARD' | 'RETURN';

const BANGLADESH_PHONE_PATTERN = /^(?:\+8801[3-9]\d{8}|8801[3-9]\d{8}|01[3-9]\d{8})$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTP_PATTERN = /^\d{6}$/;
const EMAIL_CHANGE_LOGIN_MESSAGE = 'Email changed successfully. Please log in with your new email.';

interface ComplaintKanbanColumn {
  statusId: number;
  statusCode: string;
  title: string;
  complaints: ComplaintResponse[];
  currentPage: number;
  totalElements: number;
  totalPages: number;
  loading: boolean;
  error: string;
  requestId: number;
}

type OfficerType = 'MAIN_OFFICER' | 'SUPPORTING_OFFICER';

type SummaryComplaintPage = 'all' | 'new' | 'in-progress' | 'resolved' | 'rejected';

type AdminComplaintPage = SummaryComplaintPage | 'forwarded' | 'returned';

type OfficerSummaryFilter = { type: OfficerType | null; active: boolean | null };

const SUMMARY_PAGE_STATUS_CODES: Record<SummaryComplaintPage, string | null> = {
  all: null,
  new: 'NEW',
  'in-progress': 'IN_PROGRESS',
  resolved: 'RESOLVED',
  rejected: 'REJECTED',
};

type OfficerStatusAction = 'DEACTIVATE' | 'REACTIVATE';

interface DistrictSlot {
  officerType: OfficerType;
  label: string;
  holder: SystemUserResponse | null;
  awaitingVerification: number;
  registrationUrl: string;
}

const OFFICER_TYPE_LABELS: Record<OfficerType, string> = {
  MAIN_OFFICER: 'Main Officer',
  SUPPORTING_OFFICER: 'Supporting Officer',
};

const DISTRICT_OFFICERS_PAGE_SIZE = 100;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);
  private complaintService = inject(ComplaintService);
  private assignmentService = inject(ComplaintAssignmentService);
  private systemUserService = inject(SystemUserService);
  private locationService = inject(LocationService);
  private systemRoleService = inject(SystemRoleService);
  private adminInvitationService = inject(AdminInvitationService);
  private cdr = inject(ChangeDetectorRef);

  readonly officerTypeLabels = OFFICER_TYPE_LABELS;
  readonly assignmentStatuses = ['PENDING_ASSIGNMENT', 'ASSIGNED', 'FORWARDED', 'RETURNED', 'COMPLETED'];

  divisions: Division[] = [];

  officerStats: { label: string; value: number; cardClass: string; filter: OfficerSummaryFilter }[] = [];
  loadingOfficerStats = signal(false);
  officerStatsError = '';

  officerFilterDivisionId: number | null = null;
  officerFilterDistrictId: number | null = null;
  officerFilterType: OfficerType | null = null;
  officerFilterActive: boolean | null = null;
  officerFilterDistricts: District[] = [];
  managedOfficers: SystemUserResponse[] = [];
  loadingManagedOfficers = signal(false);
  managedOfficersError = '';
  managedOfficerPage = 0;
  managedOfficerPageSize = 10;
  managedOfficerTotalElements = 0;
  managedOfficerTotalPages = 0;

  districtSlots: DistrictSlot[] = [];
  loadingDistrictSlots = signal(false);
  districtSlotsError = '';
  districtSlotsIncomplete = false;
  copiedRegistrationLink = '';

  officerStatusTarget: SystemUserResponse | null = null;
  officerStatusAction: OfficerStatusAction | null = null;
  submittingOfficerStatus = false;
  officerStatusError = '';
  officerStatusMessage = '';

  adminComplaintFilter = {
    trackingNumber: '',
    statusId: null as number | null,
    assignmentStatus: null as string | null,
    divisionId: null as number | null,
    districtId: null as number | null,
    from: '',
    to: '',
  };
  adminComplaintDistricts: District[] = [];
  adminComplaints: ComplaintResponse[] = [];
  loadingAdminComplaints = signal(false);
  adminComplaintsError = '';
  adminComplaintPage = 0;
  adminComplaintPageSize = 10;
  adminComplaintTotalElements = 0;
  adminComplaintTotalPages = 0;

  invitationEmail = '';
  sendingInvitation = false;
  invitationError = '';
  invitationSuccess = '';

  systemRoles: SystemRoleResponse[] = [];
  loadingSystemRoles = signal(false);
  systemRolesError = '';

  user: LoginResponse | null = null;
  activeModule = 'dashboard';

  complaintSummary: ComplaintSummaryResponse | null = null;
  loadingSummary = signal(false);
  summaryError = '';

  recentComplaints: ComplaintResponse[] = [];
  loadingRecentComplaints = signal(false);
  recentComplaintsError = '';
  recentCurrentPage = 0;
  recentPageSize = 5;
  recentTotalElements = 0;
  recentTotalPages = 0;

  myAssignments: ComplaintAssignmentResponse[] = [];
  loadingAssignments = signal(false);
  assignmentsError = '';

  returnedAssignments: ComplaintAssignmentResponse[] = [];
  loadingReturnedAssignments = signal(false);
  returnedAssignmentsError = '';

  complaints: ComplaintResponse[] = [];
  currentPage = 0;
  pageSize = 7;
  totalElements = 0;
  totalPages = 0;
  loadingComplaints = signal(false);
  complaintError = '';

  activeComplaintPage = 'all';
  activeAdminComplaintPage: AdminComplaintPage | null = 'all';
  selectedAssignmentStatus: string | null = null;

  fromDate = '';
  toDate = '';
  dateFilterError = '';

  supportingPageSize = 7;
  forwardedCurrentPage = 0;
  returnedCurrentPage = 0;

  supportingOfficers: SystemUserResponse[] = [];
  filteredSupportingOfficers: SystemUserResponse[] = [];
  loadingSupportingOfficers = signal(false);
  supportingOfficersError = '';
  supportingOfficerSearch = '';
  supportingOfficerCurrentPage = 0;
  supportingOfficerPageSize = 7;
  supportingOfficerTotalElements = 0;
  supportingOfficerTotalPages = 0;

  selectedSupportingOfficer: SystemUserResponse | null = null;
  loadingSupportingOfficerDetails = false;
  supportingOfficerDetailsError = '';
  isSupportingOfficerDetailsOpen = false;

  kanbanPageSize = 4;

  kanbanColumns: ComplaintKanbanColumn[] = [
    {
      statusId: 1,
      statusCode: 'NEW',
      title: 'New',
      complaints: [],
      currentPage: 0,
      totalElements: 0,
      totalPages: 0,
      loading: false,
      error: '',
      requestId: 0,
    },
    {
      statusId: 2,
      statusCode: 'IN_PROGRESS',
      title: 'In Progress',
      complaints: [],
      currentPage: 0,
      totalElements: 0,
      totalPages: 0,
      loading: false,
      error: '',
      requestId: 0,
    },
    {
      statusId: 3,
      statusCode: 'RESOLVED',
      title: 'Resolved',
      complaints: [],
      currentPage: 0,
      totalElements: 0,
      totalPages: 0,
      loading: false,
      error: '',
      requestId: 0,
    },
    {
      statusId: 4,
      statusCode: 'REJECTED',
      title: 'Rejected',
      complaints: [],
      currentPage: 0,
      totalElements: 0,
      totalPages: 0,
      loading: false,
      error: '',
      requestId: 0,
    },
  ];

  complaintStatuses: ComplaintStatusResponse[] = [];
  loadingStatuses = false;
  statusError = '';
  selectedStatusId: number | null = null;

  selectedComplaint: ComplaintResponse | null = null;

  complaintAttachments: LoadedAttachment[] = [];
  loadingAttachments = false;
  attachmentsError = '';
  reopenHistory: ComplaintReopenHistoryResponse[] = [];
  loadingReopenHistory = false;
  reopenHistoryError = '';
  loadingComplaintDetails = false;
  complaintDetailsError = '';

  isComplaintDetailsOpen = false;

  currentAssignment: ComplaintAssignmentResponse | null = null;
  loadingCurrentAssignment = false;
  currentAssignmentError = '';

  assignmentHistory: ComplaintAssignmentHistoryResponse[] = [];
  loadingAssignmentHistory = false;
  assignmentHistoryError = '';
  showAllAssignmentHistory = false;

  statusHistory: ComplaintStatusHistoryResponse[] = [];
  loadingStatusHistory = false;
  statusHistoryError = '';
  showAllStatusHistory = false;

  trackingNumber = '';
  searchResult: ComplaintResponse | null = null;
  searchingComplaint = false;
  searchError = '';

  isActionModalOpen = false;
  pendingAction: ComplaintAction | null = null;
  pendingActionComplaint: ComplaintResponse | null = null;
  actionRemarks = '';
  actionModalError = '';
  submittingAction = false;

  loadingActionComplaint = false;
  actionComplaintError = '';

  profile: SystemUserResponse | null = null;
  loadingProfile = false;
  profileError = '';

  profileFullName = '';
  profilePhoneNumber = '';
  savingProfile = false;
  profileFormError = '';
  profileSuccess = '';

  currentPassword = '';
  newPassword = '';
  confirmNewPassword = '';
  changingPassword = false;
  passwordError = '';
  passwordSuccess = '';

  newEmail = '';
  pendingNewEmail = '';
  emailChangeOtp = '';
  requestingEmailChange = false;
  verifyingEmailChange = false;
  emailChangeCompleted = false;
  emailChangeError = '';
  emailChangeSuccess = '';

  get recentStartIndex(): number {
    return this.recentTotalElements === 0 ? 0 : this.recentCurrentPage * this.recentPageSize + 1;
  }

  get recentEndIndex(): number {
    return Math.min((this.recentCurrentPage + 1) * this.recentPageSize, this.recentTotalElements);
  }

  get displayedKanbanColumns(): ComplaintKanbanColumn[] {
    if (!this.searchResult) {
      return this.kanbanColumns;
    }

    const matchingColumn = this.kanbanColumns.find(
      (column) => column.statusCode === this.searchResult?.statusCode,
    );

    if (!matchingColumn) {
      return [];
    }

    return [
      {
        ...matchingColumn,
        complaints: [this.searchResult],
        currentPage: 0,
        totalElements: 1,
        totalPages: 1,
        loading: false,
        error: '',
      },
    ];
  }

  get filteredForwardedAssignments(): ComplaintAssignmentResponse[] {
    return this.filterSupportingAssignments(this.myAssignments, 'FORWARDED');
  }

  get filteredReturnedAssignments(): ComplaintAssignmentResponse[] {
    return this.filterSupportingAssignments(this.returnedAssignments, 'RETURNED');
  }

  get paginatedForwardedAssignments(): ComplaintAssignmentResponse[] {
    const start = this.forwardedCurrentPage * this.supportingPageSize;

    return this.filteredForwardedAssignments.slice(start, start + this.supportingPageSize);
  }

  get paginatedReturnedAssignments(): ComplaintAssignmentResponse[] {
    const start = this.returnedCurrentPage * this.supportingPageSize;

    return this.filteredReturnedAssignments.slice(start, start + this.supportingPageSize);
  }

  get forwardedTotalPages(): number {
    return Math.ceil(this.filteredForwardedAssignments.length / this.supportingPageSize);
  }

  get returnedTotalPages(): number {
    return Math.ceil(this.filteredReturnedAssignments.length / this.supportingPageSize);
  }

  get forwardedStartIndex(): number {
    return this.filteredForwardedAssignments.length === 0
      ? 0
      : this.forwardedCurrentPage * this.supportingPageSize + 1;
  }

  get forwardedEndIndex(): number {
    return Math.min(
      (this.forwardedCurrentPage + 1) * this.supportingPageSize,
      this.filteredForwardedAssignments.length,
    );
  }

  get returnedStartIndex(): number {
    return this.filteredReturnedAssignments.length === 0
      ? 0
      : this.returnedCurrentPage * this.supportingPageSize + 1;
  }

  get returnedEndIndex(): number {
    return Math.min(
      (this.returnedCurrentPage + 1) * this.supportingPageSize,
      this.filteredReturnedAssignments.length,
    );
  }

  get supportingOfficerStartIndex(): number {
    return this.supportingOfficerTotalElements === 0
      ? 0
      : this.supportingOfficerCurrentPage * this.supportingOfficerPageSize + 1;
  }

  get supportingOfficerEndIndex(): number {
    return Math.min(
      (this.supportingOfficerCurrentPage + 1) * this.supportingOfficerPageSize,
      this.supportingOfficerTotalElements,
    );
  }

  get initialAssignmentHistory(): ComplaintAssignmentHistoryResponse | null {
    return this.assignmentHistory.find((history) => history.newStatus === 'ASSIGNED') ?? null;
  }

  get meaningfulAssignmentHistory(): ComplaintAssignmentHistoryResponse[] {
    return this.assignmentHistory
      .filter((history) => history.newStatus === 'FORWARDED' || history.newStatus === 'RETURNED')
      .sort((a, b) => new Date(b.actionAt).getTime() - new Date(a.actionAt).getTime());
  }

  get displayedAssignmentHistory(): ComplaintAssignmentHistoryResponse[] {
    return this.showAllAssignmentHistory
      ? this.meaningfulAssignmentHistory
      : this.meaningfulAssignmentHistory.slice(0, 2);
  }

  get latestForwardHistory(): ComplaintAssignmentHistoryResponse | null {
    return (
      this.meaningfulAssignmentHistory.find((history) => history.newStatus === 'FORWARDED') ?? null
    );
  }

  get displayedStatusHistory(): ComplaintStatusHistoryResponse[] {
    const sortedHistory = [...this.statusHistory].sort(
      (a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime(),
    );

    return this.showAllStatusHistory ? sortedHistory : sortedHistory.slice(0, 2);
  }

  private filterSupportingAssignments(
    assignments: ComplaintAssignmentResponse[],
    status: string,
  ): ComplaintAssignmentResponse[] {
    const trackingNumber = this.trackingNumber.trim().toLowerCase();

    return assignments.filter((assignment) => {
      const matchesStatus = assignment.status === status;
      const assignmentTrackingNumber = assignment.trackingNumber?.toLowerCase() ?? '';

      const matchesTrackingNumber =
        !trackingNumber || assignmentTrackingNumber.includes(trackingNumber);

      const assignmentDate = assignment.updatedAt?.slice(0, 10);

      const matchesFromDate =
        !this.fromDate || (!!assignmentDate && assignmentDate >= this.fromDate);

      const matchesToDate = !this.toDate || (!!assignmentDate && assignmentDate <= this.toDate);

      return matchesStatus && matchesTrackingNumber && matchesFromDate && matchesToDate;
    });
  }

  get isAdmin(): boolean {
    return this.user?.roleName === 'ADMIN';
  }

  get isSuperAdmin(): boolean {
    return this.isAdmin && this.user?.superAdmin === true;
  }

  get isMainOfficer(): boolean {
    return this.user?.roleName === 'OFFICER' && this.user?.officerType === 'MAIN_OFFICER';
  }

  get isSupportingOfficer(): boolean {
    return this.user?.roleName === 'OFFICER' && this.user?.officerType === 'SUPPORTING_OFFICER';
  }

  get isRemarksRequired(): boolean {
    return (
      this.pendingAction === 'REJECT' ||
      this.pendingAction === 'FORWARD' ||
      this.pendingAction === 'RETURN'
    );
  }

  get actionModalTitle(): string {
    switch (this.pendingAction) {
      case 'START_PROGRESS':
        return 'Confirm Start Progress';
      case 'RESOLVE':
        return 'Confirm Complaint Resolution';
      case 'REJECT':
        return 'Confirm Complaint Rejection';
      case 'FORWARD':
        return 'Confirm Forward Complaint';
      case 'RETURN':
        return 'Confirm Return Complaint';
      default:
        return 'Confirm Action';
    }
  }

  get actionModalMessage(): string {
    switch (this.pendingAction) {
      case 'START_PROGRESS':
        return 'Are you sure you want to start working on this complaint?';
      case 'RESOLVE':
        return 'Are you sure you want to resolve this complaint?';
      case 'REJECT':
        return 'Are you sure you want to reject this complaint?';
      case 'FORWARD':
        return 'Are you sure you want to forward this complaint to the Supporting Officer?';
      case 'RETURN':
        return 'Are you sure you want to return this complaint to the Main Officer?';
      default:
        return 'Are you sure you want to continue?';
    }
  }

  ngOnInit(): void {
    const savedUser = sessionStorage.getItem('user');

    if (savedUser) {
      this.user = JSON.parse(savedUser);

      if (this.isSupportingOfficer) {
        this.activeComplaintPage = 'forwarded';
      }

      if (this.isAdmin || this.isMainOfficer || this.isSupportingOfficer) {
        this.loadComplaintSummary();
        this.loadRecentComplaints();
      }

      if (this.isMainOfficer || this.isSupportingOfficer) {
        this.loadMyAssignments();
      }

      if (this.isSupportingOfficer) {
        this.loadMyReturnedComplaints();
      }

      if (this.isMainOfficer) {
        this.loadComplaints();
        this.loadKanbanBoard();
        this.loadActiveStatuses();
      }

      if (this.isSuperAdmin) {
        this.loadOfficerStatistics();
      }
    } else {
      this.router.navigate(['/login']);
    }
  }

  loadComplaintSummary(): void {
    this.loadingSummary.set(true);
    this.summaryError = '';

    this.complaintService
      .getComplaintSummary()
      .pipe(
        finalize(() => {
          this.loadingSummary.set(false);
        }),
      )
      .subscribe({
        next: (response: ComplaintSummaryResponse) => {
          this.complaintSummary = response;
        },
        error: () => {
          this.summaryError = 'Unable to load dashboard summary. Please try again.';
        },
      });
  }

  get canOpenComplaintsFromSummary(): boolean {
    return !this.isAdmin || this.isSuperAdmin;
  }

  complaintSummaryCards(summary: ComplaintSummaryResponse): {
    page: SummaryComplaintPage;
    label: string;
    value: number;
    cardClass: string;
  }[] {
    return [
      { page: 'all', label: 'Total Complaints', value: summary.totalComplaints, cardClass: 'total-card' },
      { page: 'new', label: 'New Complaints', value: summary.newComplaints, cardClass: 'new-card' },
      { page: 'in-progress', label: 'In Progress', value: summary.inProgressComplaints, cardClass: 'in-progress-card' },
      { page: 'resolved', label: 'Resolved', value: summary.resolvedComplaints, cardClass: 'resolved-card' },
      { page: 'rejected', label: 'Rejected', value: summary.rejectedComplaints, cardClass: 'rejected-card' },
    ];
  }

  openComplaintsFromSummary(page: SummaryComplaintPage): void {
    if (!this.canOpenComplaintsFromSummary) {
      return;
    }

    if (this.isSuperAdmin) {
      this.selectAdminComplaintPage(page);
    } else if (this.isSupportingOfficer) {
      this.selectModule('complaints');
      this.selectComplaintPage('forwarded');
    } else {
      this.selectModule('complaints');
      this.selectComplaintPage(page);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  openOfficersFromSummary(filter: OfficerSummaryFilter): void {
    if (!this.isAdmin) {
      return;
    }

    this.officerFilterDivisionId = null;
    this.officerFilterDistrictId = null;
    this.officerFilterDistricts = [];
    this.officerFilterType = filter.type;
    this.officerFilterActive = filter.active;
    this.selectModule('officer-management');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private statusIdForCode(statusCode: string): number | null {
    const loaded = this.complaintStatuses.find((status) => status.code === statusCode);
    if (loaded) {
      return loaded.id;
    }

    return this.kanbanColumns.find((column) => column.statusCode === statusCode)?.statusId ?? null;
  }

  loadRecentComplaints(page: number = 0): void {
    this.loadingRecentComplaints.set(true);
    this.recentComplaintsError = '';

    this.complaintService
      .getComplaints(page, this.recentPageSize)
      .pipe(
        finalize(() => {
          this.loadingRecentComplaints.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintPageResponse) => {
          this.recentComplaints = response.content;
          this.recentCurrentPage = response.number;
          this.recentTotalElements = response.totalElements;
          this.recentTotalPages = response.totalPages;
        },
        error: () => {
          this.recentComplaintsError = 'Unable to load recent complaints. Please try again.';
        },
      });
  }

  previousRecentPage(): void {
    if (!this.loadingRecentComplaints() && this.recentCurrentPage > 0) {
      this.loadRecentComplaints(this.recentCurrentPage - 1);
    }
  }

  nextRecentPage(): void {
    if (!this.loadingRecentComplaints() && this.recentCurrentPage < this.recentTotalPages - 1) {
      this.loadRecentComplaints(this.recentCurrentPage + 1);
    }
  }

  loadMyAssignments(): void {
    this.loadingAssignments.set(true);
    this.assignmentsError = '';

    this.assignmentService
      .getMyAssignedComplaints()
      .pipe(
        finalize(() => {
          this.loadingAssignments.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintAssignmentResponse[]) => {
          this.myAssignments = response;
          this.adjustSupportingPages();
        },
        error: () => {
          this.assignmentsError = 'Unable to load your assignments. Please try again.';
        },
      });
  }

  loadMyReturnedComplaints(): void {
    this.loadingReturnedAssignments.set(true);
    this.returnedAssignmentsError = '';

    this.assignmentService
      .getMyReturnedComplaints()
      .pipe(
        finalize(() => {
          this.loadingReturnedAssignments.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintAssignmentResponse[]) => {
          this.returnedAssignments = response;
          this.adjustSupportingPages();
        },
        error: () => {
          this.returnedAssignmentsError =
            'Unable to load your returned complaints. Please try again.';
        },
      });
  }

  adjustSupportingPages(): void {
    const forwardedPages = this.forwardedTotalPages;
    const returnedPages = this.returnedTotalPages;

    if (forwardedPages === 0) {
      this.forwardedCurrentPage = 0;
    } else if (this.forwardedCurrentPage >= forwardedPages) {
      this.forwardedCurrentPage = forwardedPages - 1;
    }

    if (returnedPages === 0) {
      this.returnedCurrentPage = 0;
    } else if (this.returnedCurrentPage >= returnedPages) {
      this.returnedCurrentPage = returnedPages - 1;
    }
  }

  resetSupportingPagination(): void {
    if (this.activeComplaintPage === 'forwarded') {
      this.forwardedCurrentPage = 0;
    } else if (this.activeComplaintPage === 'returned') {
      this.returnedCurrentPage = 0;
    }

    this.cdr.detectChanges();
  }

  previousForwardedPage(): void {
    if (this.forwardedCurrentPage > 0) {
      this.forwardedCurrentPage--;
      this.cdr.detectChanges();
    }
  }

  nextForwardedPage(): void {
    if (this.forwardedCurrentPage < this.forwardedTotalPages - 1) {
      this.forwardedCurrentPage++;
      this.cdr.detectChanges();
    }
  }

  previousReturnedPage(): void {
    if (this.returnedCurrentPage > 0) {
      this.returnedCurrentPage--;
      this.cdr.detectChanges();
    }
  }

  nextReturnedPage(): void {
    if (this.returnedCurrentPage < this.returnedTotalPages - 1) {
      this.returnedCurrentPage++;
      this.cdr.detectChanges();
    }
  }

  loadSupportingOfficers(page: number = 0): void {
    if (!this.isMainOfficer) {
      return;
    }

    this.loadingSupportingOfficers.set(true);
    this.supportingOfficersError = '';

    this.systemUserService
      .getOfficers(page, this.supportingOfficerPageSize, undefined, 'SUPPORTING_OFFICER')
      .pipe(
        finalize(() => {
          this.loadingSupportingOfficers.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: SystemUserPageResponse) => {
          this.supportingOfficers = response.content;
          this.supportingOfficerCurrentPage = response.number;
          this.supportingOfficerTotalElements = response.totalElements;
          this.supportingOfficerTotalPages = response.totalPages;

          this.filterSupportingOfficers();
        },
        error: (error) => {
          console.error('Supporting Officers Error:', error);
          this.supportingOfficersError =
            error.error?.message || 'Unable to load supporting officers. Please try again.';
        },
      });
  }

  filterSupportingOfficers(): void {
    const search = this.supportingOfficerSearch.trim().toLowerCase();

    this.filteredSupportingOfficers = this.supportingOfficers.filter((officer) => {
      return (
        (officer.fullName ?? '').toLowerCase().includes(search) ||
        (officer.email ?? '').toLowerCase().includes(search)
      );
    });

    this.cdr.detectChanges();
  }

  searchSupportingOfficers(): void {
    this.filterSupportingOfficers();
  }

  clearSupportingOfficerSearch(): void {
    this.supportingOfficerSearch = '';
    this.filterSupportingOfficers();
  }

  previousSupportingOfficerPage(): void {
    if (!this.loadingSupportingOfficers() && this.supportingOfficerCurrentPage > 0) {
      this.loadSupportingOfficers(this.supportingOfficerCurrentPage - 1);
    }
  }

  nextSupportingOfficerPage(): void {
    if (
      !this.loadingSupportingOfficers() &&
      this.supportingOfficerCurrentPage < this.supportingOfficerTotalPages - 1
    ) {
      this.loadSupportingOfficers(this.supportingOfficerCurrentPage + 1);
    }
  }

  viewSupportingOfficerDetails(id: number): void {
    this.loadingSupportingOfficerDetails = true;
    this.supportingOfficerDetailsError = '';
    this.selectedSupportingOfficer = null;
    this.isSupportingOfficerDetailsOpen = true;

    this.systemUserService
      .getOfficerById(id)
      .pipe(
        finalize(() => {
          this.loadingSupportingOfficerDetails = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: SystemUserResponse) => {
          this.selectedSupportingOfficer = response;
        },
        error: (error) => {
          console.error('Supporting Officer Details Error:', error);
          this.supportingOfficerDetailsError =
            error.error?.message || 'Unable to load supporting officer details.';
        },
      });
  }

  closeSupportingOfficerDetails(): void {
    this.isSupportingOfficerDetailsOpen = false;
    this.selectedSupportingOfficer = null;
    this.supportingOfficerDetailsError = '';
    this.cdr.detectChanges();
  }

  loadComplaints(page: number = 0): void {
    this.loadingComplaints.set(true);
    this.complaintError = '';

    const hasFilters =
      this.selectedStatusId !== null ||
      this.selectedAssignmentStatus !== null ||
      !!this.fromDate ||
      !!this.toDate;

    const request: Observable<ComplaintPageResponse> = !hasFilters
      ? this.complaintService.getComplaints(page, this.pageSize)
      : this.complaintService.searchComplaints(
          {
            statusId: this.selectedStatusId,
            assignmentStatus: this.selectedAssignmentStatus,
            from: this.fromDate ? `${this.fromDate}T00:00:00` : null,
            to: this.toDate ? `${this.toDate}T23:59:59` : null,
          },
          page,
          this.pageSize,
        );

    request
      .pipe(
        finalize(() => {
          this.loadingComplaints.set(false);
        }),
      )
      .subscribe({
        next: (response: ComplaintPageResponse) => {
          this.complaints = response.content;
          this.currentPage = response.number;
          this.totalElements = response.totalElements;
          this.totalPages = response.totalPages;
        },
        error: () => {
          this.complaintError = 'Unable to load complaints. Please try again.';
        },
      });
  }

  selectComplaintPage(page: string): void {
    if (this.isSupportingOfficer && page !== 'forwarded' && page !== 'returned') {
      return;
    }

    if (this.isComplaintDetailsOpen) {
      this.closeComplaintDetails();
    }

    this.activeComplaintPage = page;
    this.selectedStatusId = null;
    this.selectedAssignmentStatus = null;

    this.forwardedCurrentPage = 0;
    this.returnedCurrentPage = 0;

    switch (page) {
      case 'new':
        this.selectedStatusId = 1;
        break;
      case 'in-progress':
        this.selectedStatusId = 2;
        break;
      case 'resolved':
        this.selectedStatusId = 3;
        break;
      case 'rejected':
        this.selectedStatusId = 4;
        break;
      case 'forwarded':
        this.selectedAssignmentStatus = 'FORWARDED';
        break;
      case 'returned':
        this.selectedAssignmentStatus = 'RETURNED';
        break;
    }

    this.searchResult = null;
    this.trackingNumber = '';
    this.searchError = '';
    this.dateFilterError = '';

    if (this.isSupportingOfficer) {
      if (page === 'forwarded' && this.myAssignments.length === 0 && !this.loadingAssignments()) {
        this.loadMyAssignments();
      }

      if (
        page === 'returned' &&
        this.returnedAssignments.length === 0 &&
        !this.loadingReturnedAssignments()
      ) {
        this.loadMyReturnedComplaints();
      }
    } else {
      this.loadComplaints(0);
    }

    this.cdr.detectChanges();
  }

  previousPage(): void {
    if (!this.loadingComplaints() && this.currentPage > 0) {
      this.loadComplaints(this.currentPage - 1);
    }
  }

  nextPage(): void {
    if (!this.loadingComplaints() && this.currentPage < this.totalPages - 1) {
      this.loadComplaints(this.currentPage + 1);
    }
  }

  loadKanbanBoard(): void {
    this.kanbanColumns.forEach((column) => {
      this.loadKanbanColumn(column, 0, false, true);
    });
  }

  loadKanbanColumn(
    column: ComplaintKanbanColumn,
    page: number = 0,
    append: boolean = false,
    force: boolean = false,
  ): void {
    if (column.loading && !force) {
      return;
    }

    if (page < 0 || (page > 0 && page >= column.totalPages)) {
      return;
    }

    column.loading = true;
    column.error = '';

    const requestId = ++column.requestId;

    this.complaintService
      .searchComplaints({ statusId: column.statusId }, page, this.kanbanPageSize)
      .pipe(
        finalize(() => {
          if (requestId === column.requestId) {
            column.loading = false;
            this.cdr.detectChanges();
          }
        }),
      )
      .subscribe({
        next: (response: ComplaintPageResponse) => {
          if (requestId !== column.requestId) {
            return;
          }

          column.complaints = append
            ? [...column.complaints, ...response.content]
            : response.content;

          column.currentPage = response.number;
          column.totalElements = response.totalElements;
          column.totalPages = response.totalPages;

          this.cdr.detectChanges();
        },
        error: (error) => {
          if (requestId !== column.requestId) {
            return;
          }

          console.error('Kanban Column Error:', error);
          column.error = 'Unable to load complaints. Please try again.';
          this.cdr.detectChanges();
        },
      });
  }

  previousKanbanPage(column: ComplaintKanbanColumn): void {
    if (!column.loading && column.currentPage > 0) {
      this.loadKanbanColumn(column, column.currentPage - 1);
    }
  }

  nextKanbanPage(column: ComplaintKanbanColumn): void {
    if (!column.loading && column.currentPage < column.totalPages - 1) {
      this.loadKanbanColumn(column, column.currentPage + 1);
    }
  }

  loadMoreKanbanComplaints(column: ComplaintKanbanColumn): void {
    if (!column.loading && column.currentPage < column.totalPages - 1) {
      this.loadKanbanColumn(column, column.currentPage + 1, true);
    }
  }

  loadActiveStatuses(): void {
    this.loadingStatuses = true;
    this.statusError = '';

    this.complaintService.getActiveStatuses().subscribe({
      next: (response: ComplaintStatusResponse[]) => {
        this.complaintStatuses = response;
        this.loadingStatuses = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.statusError = 'Unable to load complaint statuses. Please try again.';
        this.loadingStatuses = false;
        this.cdr.detectChanges();
      },
    });
  }

  filterComplaints(): void {
    this.loadComplaints(0);
  }

  applyDateFilter(): void {
    this.dateFilterError = '';

    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.dateFilterError = 'From Date cannot be later than To Date.';
      return;
    }

    this.searchResult = null;
    this.trackingNumber = '';
    this.searchError = '';

    if (this.isSupportingOfficer) {
      this.resetSupportingPagination();
    } else {
      this.loadComplaints(0);
    }

    this.cdr.detectChanges();
  }

  clearDateFilter(): void {
    this.fromDate = '';
    this.toDate = '';
    this.dateFilterError = '';

    if (this.isSupportingOfficer) {
      this.resetSupportingPagination();
    } else {
      this.loadComplaints(0);
    }

    this.cdr.detectChanges();
  }

  clearStatusFilter(): void {
    this.selectedStatusId = null;
    this.loadComplaints(0);
  }

  searchComplaintByTrackingNumber(): void {
    const trackingNumber = this.trackingNumber.trim();

    this.searchError = '';
    this.searchResult = null;

    if (!trackingNumber) {
      this.searchError = 'Please enter a tracking number.';
      return;
    }

    if (this.isSupportingOfficer) {
      this.resetSupportingPagination();

      const matchingAssignments =
        this.activeComplaintPage === 'returned'
          ? this.filteredReturnedAssignments
          : this.filteredForwardedAssignments;

      if (matchingAssignments.length === 0) {
        this.searchError = 'No matching complaint found in this list.';
      }

      this.cdr.detectChanges();
      return;
    }

    this.searchingComplaint = true;

    this.complaintService
      .getComplaintByTrackingNumber(trackingNumber)
      .pipe(
        finalize(() => {
          this.searchingComplaint = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintResponse) => {
          console.log('Tracking Search Response:', response);
          this.searchResult = response;
          this.cdr.detectChanges();
        },
        error: (error) => {
          console.error('Tracking Search Error:', error);

          this.searchError =
            error.error?.message ||
            'Unable to find the complaint. Please check the tracking number and try again.';
        },
      });
  }

  clearComplaintSearch(): void {
    this.trackingNumber = '';
    this.searchResult = null;
    this.searchError = '';
    this.searchingComplaint = false;

    if (this.isSupportingOfficer) {
      this.resetSupportingPagination();
    }

    this.cdr.detectChanges();
  }

  viewComplaintDetails(id: number): void {
    this.loadingComplaintDetails = true;
    this.complaintDetailsError = '';
    this.selectedComplaint = null;
    this.isComplaintDetailsOpen = true;

    this.currentAssignment = null;
    this.loadingCurrentAssignment = false;
    this.currentAssignmentError = '';

    this.assignmentHistory = [];
    this.loadingAssignmentHistory = false;
    this.assignmentHistoryError = '';
    this.showAllAssignmentHistory = false;

    this.statusHistory = [];
    this.loadingStatusHistory = false;
    this.statusHistoryError = '';
    this.showAllStatusHistory = false;

    this.clearCitizenSubmissions();

    this.cdr.detectChanges();

    this.complaintService.getComplaintById(id).subscribe({
      next: (response: ComplaintResponse) => {
        this.selectedComplaint = response;
        this.loadingComplaintDetails = false;

        this.loadAssignmentHistory(id);
        this.loadComplaintAttachments(id);
        this.loadReopenHistory(id);

        if (!this.isSupportingOfficer) {
          this.loadCurrentAssignment(id);
          this.loadComplaintStatusHistory(id);
        }

        this.cdr.detectChanges();
      },
      error: (error) => {
        console.error('Complaint Details Error:', error);
        this.complaintDetailsError = 'Unable to load complaint details. Please try again.';
        this.loadingComplaintDetails = false;
        this.cdr.detectChanges();
      },
    });
  }

  loadCurrentAssignment(complaintId: number): void {
    this.loadingCurrentAssignment = true;
    this.currentAssignmentError = '';
    this.currentAssignment = null;

    this.assignmentService
      .getCurrentAssignment(complaintId)
      .pipe(
        finalize(() => {
          this.loadingCurrentAssignment = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintAssignmentResponse) => {
          this.currentAssignment = response;
        },
        error: (error) => {
          console.error('Current Assignment Error:', error);
          this.currentAssignmentError = 'Unable to load assignment information.';
        },
      });
  }

  loadAssignmentHistory(complaintId: number): void {
    this.loadingAssignmentHistory = true;
    this.assignmentHistoryError = '';
    this.assignmentHistory = [];

    this.assignmentService
      .getAssignmentHistory(complaintId)
      .pipe(
        finalize(() => {
          this.loadingAssignmentHistory = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintAssignmentHistoryResponse[]) => {
          this.assignmentHistory = response;
        },
        error: () => {
          this.assignmentHistoryError = 'Unable to load assignment history.';
        },
      });
  }

  loadComplaintStatusHistory(complaintId: number): void {
    this.loadingStatusHistory = true;
    this.statusHistoryError = '';
    this.statusHistory = [];

    this.complaintService
      .getComplaintStatusHistory(complaintId)
      .pipe(
        finalize(() => {
          this.loadingStatusHistory = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintStatusHistoryResponse[]) => {
          this.statusHistory = response;
        },
        error: (error) => {
          console.error('Complaint Status History Error:', error);
          this.statusHistoryError = 'Unable to load complaint status history.';
        },
      });
  }

  loadComplaintAttachments(complaintId: number): void {
    this.loadingAttachments = true;
    this.attachmentsError = '';

    this.complaintService
      .getComplaintAttachments(complaintId)
      .pipe(
        finalize(() => {
          this.loadingAttachments = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (attachments: ComplaintAttachmentResponse[]) => {
          if (this.selectedComplaint?.id !== complaintId) {
            return;
          }

          this.complaintAttachments = attachments.map((attachment) => ({
            ...attachment,
            isImage: (attachment.fileType ?? '').startsWith('image/'),
            objectUrl: null,
            loadingFile: false,
            fileError: false,
          }));

          this.complaintAttachments.forEach((attachment) => this.loadAttachmentFile(complaintId, attachment));
        },
        error: (error) => {
          console.error('Complaint Attachments Error:', error);
          this.attachmentsError = 'Unable to load the citizen\'s attachments.';
        },
      });
  }

  openAttachment(attachment: LoadedAttachment): void {
    if (attachment.objectUrl) {
      window.open(attachment.objectUrl, '_blank', 'noopener');
      return;
    }

    if (this.selectedComplaint) {
      this.loadAttachmentFile(this.selectedComplaint.id, attachment, true);
    }
  }

  downloadAttachment(attachment: LoadedAttachment): void {
    const save = (url: string) => {
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.fileName;
      link.click();
    };

    if (attachment.objectUrl) {
      save(attachment.objectUrl);
      return;
    }

    if (this.selectedComplaint) {
      this.loadAttachmentFile(this.selectedComplaint.id, attachment, false, save);
    }
  }

  formatFileSize(bytes: number | null): string {
    if (bytes === null || bytes === undefined) {
      return '';
    }

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  private loadAttachmentFile(
    complaintId: number,
    attachment: LoadedAttachment,
    openWhenLoaded = false,
    onLoaded?: (url: string) => void,
  ): void {
    attachment.loadingFile = true;
    attachment.fileError = false;

    this.complaintService
      .getComplaintAttachmentFile(complaintId, attachment.id)
      .pipe(
        finalize(() => {
          attachment.loadingFile = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (file: Blob) => {
          if (this.selectedComplaint?.id !== complaintId || !this.complaintAttachments.includes(attachment)) {
            return;
          }

          attachment.objectUrl = URL.createObjectURL(file);

          if (openWhenLoaded) {
            window.open(attachment.objectUrl, '_blank', 'noopener');
          }

          onLoaded?.(attachment.objectUrl);
        },
        error: (error) => {
          console.error('Attachment File Error:', error);
          attachment.fileError = true;
        },
      });
  }

  loadReopenHistory(complaintId: number): void {
    this.loadingReopenHistory = true;
    this.reopenHistoryError = '';

    this.complaintService
      .getComplaintReopenHistory(complaintId)
      .pipe(
        finalize(() => {
          this.loadingReopenHistory = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (history: ComplaintReopenHistoryResponse[]) => {
          if (this.selectedComplaint?.id === complaintId) {
            this.reopenHistory = history;
          }
        },
        error: (error) => {
          console.error('Reopen History Error:', error);
          this.reopenHistoryError = 'Unable to load the reopen history.';
        },
      });
  }

  private clearCitizenSubmissions(): void {
    this.complaintAttachments.forEach((attachment) => {
      if (attachment.objectUrl) {
        URL.revokeObjectURL(attachment.objectUrl);
      }
    });

    this.complaintAttachments = [];
    this.loadingAttachments = false;
    this.attachmentsError = '';
    this.reopenHistory = [];
    this.loadingReopenHistory = false;
    this.reopenHistoryError = '';
  }

  closeComplaintDetails(): void {
    this.clearCitizenSubmissions();
    this.loadingComplaintDetails = false;
    this.selectedComplaint = null;
    this.complaintDetailsError = '';
    this.isComplaintDetailsOpen = false;

    this.currentAssignment = null;
    this.loadingCurrentAssignment = false;
    this.currentAssignmentError = '';

    this.assignmentHistory = [];
    this.loadingAssignmentHistory = false;
    this.assignmentHistoryError = '';
    this.showAllAssignmentHistory = false;

    this.statusHistory = [];
    this.loadingStatusHistory = false;
    this.statusHistoryError = '';
    this.showAllStatusHistory = false;

    this.cdr.detectChanges();
  }

  openReturnActionModal(complaintId: number): void {
    this.loadingActionComplaint = true;
    this.actionComplaintError = '';

    this.complaintService.getComplaintById(complaintId).subscribe({
      next: (complaint: ComplaintResponse) => {
        this.loadingActionComplaint = false;
        this.openActionModal('RETURN', complaint);
        this.cdr.detectChanges();
      },
      error: () => {
        this.loadingActionComplaint = false;
        this.actionComplaintError = 'Unable to load complaint details.';
        this.cdr.detectChanges();
      },
    });
  }

  openActionModal(action: ComplaintAction, complaint: ComplaintResponse): void {
    this.pendingAction = action;
    this.pendingActionComplaint = complaint;
    this.actionRemarks = '';
    this.actionModalError = '';
    this.isActionModalOpen = true;
  }

  closeActionModal(): void {
    if (this.submittingAction) {
      return;
    }

    this.isActionModalOpen = false;
    this.pendingAction = null;
    this.pendingActionComplaint = null;
    this.actionRemarks = '';
    this.actionModalError = '';
  }

  confirmComplaintAction(): void {
    if (this.submittingAction) {
      return;
    }

    this.actionModalError = '';

    if (!this.pendingAction || !this.pendingActionComplaint) {
      this.actionModalError = 'Unable to identify the selected complaint action.';
      return;
    }

    if (this.isRemarksRequired && !this.actionRemarks.trim()) {
      this.actionModalError = 'Please provide remarks before continuing.';
      return;
    }

    const complaintId = this.pendingActionComplaint.id;
    const remarks = this.actionRemarks.trim();

    let request: Observable<void>;

    switch (this.pendingAction) {
      case 'START_PROGRESS':
        request = this.complaintService.inProgressComplaint(complaintId);
        break;

      case 'RESOLVE':
        request = this.complaintService.resolveComplaint(complaintId);
        break;

      case 'REJECT':
        request = this.complaintService.rejectComplaint(complaintId, {
          reason: remarks,
        });
        break;

      case 'FORWARD':
        request = this.assignmentService.forwardToSupportingOfficer(complaintId, remarks);
        break;

      case 'RETURN':
        request = this.assignmentService.returnToMainOfficer(complaintId, remarks);
        break;

      default:
        this.actionModalError = 'This action is not available yet.';
        return;
    }

    this.submittingAction = true;

    request
      .pipe(
        finalize(() => {
          this.submittingAction = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.submittingAction = false;
          this.closeActionModal();

          if (!this.isSupportingOfficer) {
            this.loadComplaints(this.currentPage);
            this.loadKanbanBoard();
          }

          this.loadMyAssignments();
          this.loadComplaintSummary();
          this.loadRecentComplaints(this.recentCurrentPage);

          if (this.isSupportingOfficer) {
            this.loadMyReturnedComplaints();
          }

          if (this.isComplaintDetailsOpen && this.selectedComplaint) {
            this.viewComplaintDetails(this.selectedComplaint.id);
          }

          this.cdr.detectChanges();
        },
        error: (error) => {
          console.error('Complaint Action Error:', error);
          console.error('Error Status:', error.status);
          console.error('Error Response:', error.error);

          this.actionModalError =
            error.error?.message ||
            error.error?.error ||
            'Unable to complete the complaint action. Please try again.';

          this.cdr.detectChanges();
        },
      });
  }

  loadMyProfile(): void {
    this.loadingProfile = true;
    this.profileError = '';

    this.systemUserService
      .getMyProfile()
      .pipe(
        finalize(() => {
          this.loadingProfile = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: SystemUserResponse) => {
          this.profile = response;
          this.profileFullName = response.fullName ?? '';
          this.profilePhoneNumber = response.phoneNumber ?? '';
        },
        error: (error) => {
          console.error('My Profile Error:', error);
          this.profileError =
            error.error?.message || 'Unable to load your profile. Please try again.';
        },
      });
  }

  resetProfileForms(): void {
    this.profileFormError = '';
    this.profileSuccess = '';
    this.currentPassword = '';
    this.newPassword = '';
    this.confirmNewPassword = '';
    this.passwordError = '';
    this.passwordSuccess = '';
    this.cancelEmailChange();
  }

  updateMyProfile(): void {
    if (this.savingProfile || this.emailChangeCompleted) {
      return;
    }

    this.profileFormError = '';
    this.profileSuccess = '';

    const fullName = this.profileFullName.trim();
    const phoneNumber = this.profilePhoneNumber.trim();

    if (!fullName) {
      this.profileFormError = 'Full name is required.';
      return;
    }

    if (fullName.length > 150) {
      this.profileFormError = 'Full name cannot exceed 150 characters.';
      return;
    }

    if (!phoneNumber) {
      this.profileFormError = 'Phone number is required.';
      return;
    }

    if (!BANGLADESH_PHONE_PATTERN.test(phoneNumber)) {
      this.profileFormError = 'Please provide a valid Bangladesh mobile number.';
      return;
    }

    this.savingProfile = true;

    this.systemUserService
      .updateMyProfile({
        fullName,
        phoneNumber: this.normalizePhoneNumber(phoneNumber),
      })
      .pipe(
        finalize(() => {
          this.savingProfile = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: SystemUserResponse) => {
          this.profile = response;
          this.profileFullName = response.fullName;
          this.profilePhoneNumber = response.phoneNumber;
          this.profileSuccess = 'Profile updated successfully.';

          if (this.user) {
            this.user = { ...this.user, fullName: response.fullName };
            sessionStorage.setItem('user', JSON.stringify(this.user));
          }
        },
        error: (error) => {
          console.error('Update Profile Error:', error);
          this.profileFormError =
            error.error?.message || 'Unable to update your profile. Please try again.';
        },
      });
  }

  changePassword(): void {
    if (this.changingPassword || this.emailChangeCompleted) {
      return;
    }

    this.passwordError = '';
    this.passwordSuccess = '';

    if (!this.currentPassword || !this.newPassword || !this.confirmNewPassword) {
      this.passwordError = 'Please fill in all password fields.';
      return;
    }

    if (this.newPassword.length < 8 || this.newPassword.length > 100) {
      this.passwordError = 'New password must be between 8 and 100 characters.';
      return;
    }

    if (this.newPassword !== this.confirmNewPassword) {
      this.passwordError = 'New password and confirm password do not match.';
      return;
    }

    if (this.newPassword === this.currentPassword) {
      this.passwordError = 'New password must be different from current password.';
      return;
    }

    this.changingPassword = true;

    this.systemUserService
      .changePassword({
        currentPassword: this.currentPassword,
        newPassword: this.newPassword,
        confirmNewPassword: this.confirmNewPassword,
      })
      .pipe(
        finalize(() => {
          this.changingPassword = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.currentPassword = '';
          this.newPassword = '';
          this.confirmNewPassword = '';
          this.passwordSuccess = 'Password changed successfully.';
        },
        error: (error) => {
          console.error('Change Password Error:', error);
          this.passwordError =
            error.error?.message || 'Unable to change your password. Please try again.';
        },
      });
  }

  requestEmailChange(): void {
    if (this.requestingEmailChange || this.verifyingEmailChange || this.emailChangeCompleted) {
      return;
    }

    this.emailChangeError = '';
    this.emailChangeSuccess = '';

    const newEmail = this.newEmail.trim().toLowerCase();

    if (!newEmail) {
      this.emailChangeError = 'New email is required.';
      return;
    }

    if (newEmail.length > 150 || !EMAIL_PATTERN.test(newEmail)) {
      this.emailChangeError = 'Please provide a valid email address.';
      return;
    }

    if (newEmail === this.profile?.email?.toLowerCase()) {
      this.emailChangeError = 'New email must be different from your current email.';
      return;
    }

    this.sendEmailChangeOtp(newEmail, `A verification code has been sent to ${newEmail}.`);
  }

  resendEmailChangeOtp(): void {
    if (
      !this.pendingNewEmail ||
      this.requestingEmailChange ||
      this.verifyingEmailChange ||
      this.emailChangeCompleted
    ) {
      return;
    }

    this.emailChangeError = '';
    this.emailChangeSuccess = '';

    this.sendEmailChangeOtp(
      this.pendingNewEmail,
      `A new verification code has been sent to ${this.pendingNewEmail}.`,
    );
  }

  verifyEmailChange(): void {
    if (
      !this.pendingNewEmail ||
      this.requestingEmailChange ||
      this.verifyingEmailChange ||
      this.emailChangeCompleted
    ) {
      return;
    }

    this.emailChangeError = '';
    this.emailChangeSuccess = '';

    const otp = this.emailChangeOtp.trim();

    if (!OTP_PATTERN.test(otp)) {
      this.emailChangeError = 'Verification code must be exactly 6 digits.';
      return;
    }

    this.verifyingEmailChange = true;

    this.systemUserService
      .verifyEmailChange({
        email: this.pendingNewEmail,
        otp,
      })
      .pipe(
        finalize(() => {
          this.verifyingEmailChange = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.emailChangeCompleted = true;
          this.emailChangeSuccess = 'Email changed successfully. Redirecting to login...';

          setTimeout(() => {
            this.authService.logout();
            this.router.navigate(['/login'], {
              state: { successMessage: EMAIL_CHANGE_LOGIN_MESSAGE },
            });
          }, 2000);
        },
        error: (error) => {
          console.error('Verify Email Change Error:', error);
          this.emailChangeError =
            error.error?.message || 'Unable to verify the code. Please try again.';
        },
      });
  }

  cancelEmailChange(): void {
    this.newEmail = '';
    this.pendingNewEmail = '';
    this.emailChangeOtp = '';
    this.emailChangeError = '';
    this.emailChangeSuccess = '';
  }

  private sendEmailChangeOtp(newEmail: string, successMessage: string): void {
    this.requestingEmailChange = true;

    this.systemUserService
      .requestEmailChange({ newEmail })
      .pipe(
        finalize(() => {
          this.requestingEmailChange = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.pendingNewEmail = newEmail;
          this.emailChangeOtp = '';
          this.emailChangeSuccess = successMessage;
        },
        error: (error) => {
          console.error('Email Change Request Error:', error);
          this.emailChangeError =
            error.error?.message || 'Unable to send the verification code. Please try again.';
        },
      });
  }

  private normalizePhoneNumber(phoneNumber: string): string {
    if (phoneNumber.startsWith('+880')) {
      return phoneNumber;
    }

    if (phoneNumber.startsWith('880')) {
      return `+${phoneNumber}`;
    }

    return `+88${phoneNumber}`;
  }

  selectModule(module: string): void {
    if (this.isComplaintDetailsOpen) {
      this.closeComplaintDetails();
    }

    this.activeModule = module;

    if (module === 'profile' && !this.emailChangeCompleted) {
      this.resetProfileForms();
      this.loadMyProfile();
    }

    if (module === 'complaints' && this.isSupportingOfficer) {
      if (this.activeComplaintPage !== 'forwarded' && this.activeComplaintPage !== 'returned') {
        this.activeComplaintPage = 'forwarded';
      }
    }

    if (module === 'supporting-officers' && this.isMainOfficer) {
      this.supportingOfficerSearch = '';
      this.loadSupportingOfficers(0);
    }

    if (module === 'officer-management' && this.isAdmin) {
      this.closeSupportingOfficerDetails();
      this.officerStatusMessage = '';
      this.loadDivisions();
      this.refreshOfficerManagement(0);
    }

    if (module === 'complaints' && this.isSuperAdmin) {
      this.loadDivisions();
      if (this.complaintStatuses.length === 0) {
        this.loadActiveStatuses();
      }
      this.loadAdminComplaints(0);
    }

    if (module === 'admin-invitations' && this.isSuperAdmin) {
      this.invitationEmail = '';
      this.invitationError = '';
      this.invitationSuccess = '';
    }

    if (module === 'system-roles' && this.isSuperAdmin) {
      this.loadSystemRoles();
    }

    this.cdr.detectChanges();
  }

  loadDivisions(): void {
    if (this.divisions.length > 0) {
      return;
    }

    this.locationService.getDivisions().subscribe({
      next: (divisions: Division[]) => {
        this.divisions = divisions;
        this.cdr.detectChanges();
      },
      error: (error) => console.error('Divisions Error:', error),
    });
  }

  private loadDistrictOptions(divisionId: number | null, assign: (districts: District[]) => void): void {
    assign([]);

    if (divisionId === null) {
      return;
    }

    this.locationService.getDistricts(divisionId).subscribe({
      next: (districts: District[]) => {
        assign(districts);
        this.cdr.detectChanges();
      },
      error: (error) => console.error('Districts Error:', error),
    });
  }

  formatOfficerType(officerType: string | null): string {
    return OFFICER_TYPE_LABELS[officerType as OfficerType] ?? 'N/A';
  }

  loadOfficerStatistics(): void {
    this.loadingOfficerStats.set(true);
    this.officerStatsError = '';

    const count = (officerType?: string, active?: boolean) =>
      this.systemUserService.getOfficers(0, 1, undefined, officerType, active);

    forkJoin({
      total: count(),
      main: count('MAIN_OFFICER'),
      supporting: count('SUPPORTING_OFFICER'),
      active: count(undefined, true),
      inactive: count(undefined, false),
    })
      .pipe(
        finalize(() => {
          this.loadingOfficerStats.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (result) => {
          this.officerStats = [
            { label: 'Total Officers', value: result.total.totalElements, cardClass: 'total-card',
              filter: { type: null, active: null } },
            { label: 'Main Officers', value: result.main.totalElements, cardClass: 'new-card',
              filter: { type: 'MAIN_OFFICER', active: null } },
            { label: 'Supporting Officers', value: result.supporting.totalElements, cardClass: 'in-progress-card',
              filter: { type: 'SUPPORTING_OFFICER', active: null } },
            { label: 'Active Officers', value: result.active.totalElements, cardClass: 'resolved-card',
              filter: { type: null, active: true } },
            { label: 'Inactive Officers', value: result.inactive.totalElements, cardClass: 'rejected-card',
              filter: { type: null, active: false } },
          ];
        },
        error: (error) => {
          console.error('Officer Statistics Error:', error);
          this.officerStatsError = 'Unable to load officer statistics. Please try again.';
        },
      });
  }

  refreshOfficerManagement(page: number = 0): void {
    this.loadManagedOfficers(page);
    this.loadDistrictSlots();
  }

  onOfficerDivisionChange(): void {
    this.officerFilterDistrictId = null;
    this.loadDistrictOptions(this.officerFilterDivisionId, (districts) => {
      this.officerFilterDistricts = districts;
    });
    this.refreshOfficerManagement(0);
  }

  clearOfficerFilters(): void {
    this.officerFilterDivisionId = null;
    this.officerFilterDistrictId = null;
    this.officerFilterType = null;
    this.officerFilterActive = null;
    this.officerFilterDistricts = [];
    this.refreshOfficerManagement(0);
  }

  loadManagedOfficers(page: number = 0): void {
    this.loadingManagedOfficers.set(true);
    this.managedOfficersError = '';

    this.systemUserService
      .getOfficers(
        page,
        this.managedOfficerPageSize,
        this.officerFilterDistrictId ?? undefined,
        this.officerFilterType ?? undefined,
        this.officerFilterActive ?? undefined,
      )
      .pipe(
        finalize(() => {
          this.loadingManagedOfficers.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: SystemUserPageResponse) => {
          this.managedOfficers = response.content;
          this.managedOfficerPage = response.number;
          this.managedOfficerTotalElements = response.totalElements;
          this.managedOfficerTotalPages = response.totalPages;
        },
        error: (error) => {
          console.error('Officer Management Error:', error);
          this.managedOfficersError =
            error.error?.message || 'Unable to load officers. Please try again.';
        },
      });
  }

  loadDistrictSlots(): void {
    this.districtSlotsError = '';
    this.copiedRegistrationLink = '';
    this.districtSlotsIncomplete = false;

    const districtId = this.officerFilterDistrictId;
    const divisionId = this.officerFilterDivisionId;

    if (districtId === null || divisionId === null) {
      this.districtSlots = [];
      return;
    }

    this.loadingDistrictSlots.set(true);

    this.systemUserService
      .getOfficers(0, DISTRICT_OFFICERS_PAGE_SIZE, districtId)
      .pipe(
        finalize(() => {
          this.loadingDistrictSlots.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: SystemUserPageResponse) => {
          const officers = response.content;
          this.districtSlotsIncomplete = response.totalElements > officers.length;

          this.districtSlots = (Object.keys(OFFICER_TYPE_LABELS) as OfficerType[]).map(
            (officerType) => {
              const ofType = officers.filter((officer) => officer.officerType === officerType);

              return {
                officerType,
                label: OFFICER_TYPE_LABELS[officerType],
                holder: ofType.find((officer) => officer.holdsDistrictSlot) ?? null,
                awaitingVerification: ofType.filter(
                  (officer) => !officer.emailVerified && officer.active,
                ).length,
                registrationUrl: this.buildRegistrationUrl(divisionId, districtId, officerType),
              };
            },
          );
        },
        error: (error) => {
          console.error('District Slots Error:', error);
          this.districtSlots = [];
          this.districtSlotsError =
            error.error?.message || 'Unable to load district slot information.';
        },
      });
  }

  private buildRegistrationUrl(
    divisionId: number,
    districtId: number,
    officerType: OfficerType,
  ): string {
    const path = this.router.serializeUrl(
      this.router.createUrlTree(['/register'], {
        queryParams: { divisionId, districtId, officerType },
      }),
    );

    return `${window.location.origin}${path}`;
  }

  copyRegistrationLink(url: string): void {
    navigator.clipboard
      .writeText(url)
      .then(() => {
        this.copiedRegistrationLink = url;
        this.cdr.detectChanges();
      })
      .catch(() => {
        window.prompt('Copy this registration link:', url);
      });
  }

  previousManagedOfficerPage(): void {
    if (!this.loadingManagedOfficers() && this.managedOfficerPage > 0) {
      this.loadManagedOfficers(this.managedOfficerPage - 1);
    }
  }

  nextManagedOfficerPage(): void {
    if (
      !this.loadingManagedOfficers() &&
      this.managedOfficerPage < this.managedOfficerTotalPages - 1
    ) {
      this.loadManagedOfficers(this.managedOfficerPage + 1);
    }
  }

  get managedOfficerStartIndex(): number {
    return this.managedOfficerTotalElements === 0
      ? 0
      : this.managedOfficerPage * this.managedOfficerPageSize + 1;
  }

  get managedOfficerEndIndex(): number {
    return Math.min(
      (this.managedOfficerPage + 1) * this.managedOfficerPageSize,
      this.managedOfficerTotalElements,
    );
  }

  openOfficerStatusModal(officer: SystemUserResponse, action: OfficerStatusAction): void {
    this.officerStatusTarget = officer;
    this.officerStatusAction = action;
    this.officerStatusError = '';
    this.officerStatusMessage = '';
  }

  closeOfficerStatusModal(): void {
    if (this.submittingOfficerStatus) {
      return;
    }

    this.officerStatusTarget = null;
    this.officerStatusAction = null;
    this.officerStatusError = '';
  }

  isReleasePending(officer: SystemUserResponse): boolean {
    return !officer.active && officer.holdsDistrictSlot === true;
  }

  confirmOfficerStatusChange(): void {
    const officer = this.officerStatusTarget;
    const action = this.officerStatusAction;

    if (!officer || !action || this.submittingOfficerStatus) {
      return;
    }

    this.submittingOfficerStatus = true;
    this.officerStatusError = '';

    this.systemUserService
      .updateOfficerStatus(officer.id, action === 'REACTIVATE')
      .pipe(
        finalize(() => {
          this.submittingOfficerStatus = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (updated: SystemUserResponse) => {
          this.officerStatusMessage =
            action === 'DEACTIVATE'
              ? `${updated.fullName} is inactive. Their district slot has been released.`
              : updated.holdsDistrictSlot
                ? `${updated.fullName} is active again and holds the ${this.formatOfficerType(updated.officerType)} slot for ${updated.requestedDistrictName}.`
                : `${updated.fullName} is active again. The district slot will be assigned when their email is verified.`;

          if (this.selectedSupportingOfficer?.id === updated.id) {
            this.selectedSupportingOfficer = updated;
          }

          this.officerStatusTarget = null;
          this.officerStatusAction = null;
          this.refreshOfficerManagement(this.managedOfficerPage);

          if (this.isSuperAdmin) {
            this.loadOfficerStatistics();
          }
        },
        error: (error) => {
          console.error('Officer Status Error:', error);
          this.officerStatusError =
            error.error?.message || 'Unable to update the officer status. Please try again.';
        },
      });
  }

  onAdminComplaintDivisionChange(): void {
    this.adminComplaintFilter.districtId = null;
    this.loadDistrictOptions(this.adminComplaintFilter.divisionId, (districts) => {
      this.adminComplaintDistricts = districts;
    });
  }

  applyAdminComplaintFilters(): void {
    this.adminComplaintsError = '';

    const { from, to } = this.adminComplaintFilter;

    if (from && to && from > to) {
      this.adminComplaintsError = 'From Date cannot be later than To Date.';
      return;
    }

    this.activeAdminComplaintPage = this.adminPageForFilter();
    this.loadAdminComplaints(0);
  }

  clearAdminComplaintFilters(): void {
    this.adminComplaintFilter = {
      trackingNumber: '',
      statusId: null,
      assignmentStatus: null,
      divisionId: null,
      districtId: null,
      from: '',
      to: '',
    };
    this.adminComplaintDistricts = [];
    this.activeAdminComplaintPage = 'all';
    this.loadAdminComplaints(0);
  }

  selectAdminComplaintPage(page: AdminComplaintPage): void {
    const statusCode = page === 'forwarded' || page === 'returned' ? null : SUMMARY_PAGE_STATUS_CODES[page];

    this.adminComplaintFilter = {
      trackingNumber: '',
      statusId: statusCode === null ? null : this.statusIdForCode(statusCode),
      assignmentStatus: page === 'forwarded' ? 'FORWARDED' : page === 'returned' ? 'RETURNED' : null,
      divisionId: null,
      districtId: null,
      from: '',
      to: '',
    };
    this.adminComplaintDistricts = [];
    this.adminComplaintsError = '';
    this.activeAdminComplaintPage = page;

    this.selectModule('complaints');
  }

  private adminPageForFilter(): AdminComplaintPage | null {
    const filter = this.adminComplaintFilter;

    if (filter.trackingNumber.trim() || filter.divisionId !== null || filter.from || filter.to) {
      return null;
    }

    if (filter.statusId === null) {
      if (filter.assignmentStatus === null) {
        return 'all';
      }
      if (filter.assignmentStatus === 'FORWARDED') {
        return 'forwarded';
      }
      if (filter.assignmentStatus === 'RETURNED') {
        return 'returned';
      }
      return null;
    }

    if (filter.assignmentStatus !== null) {
      return null;
    }

    const pages: SummaryComplaintPage[] = ['new', 'in-progress', 'resolved', 'rejected'];
    return pages.find((page) => {
      const code = SUMMARY_PAGE_STATUS_CODES[page];
      return code !== null && this.statusIdForCode(code) === filter.statusId;
    }) ?? null;
  }

  loadAdminComplaints(page: number = 0): void {
    const filter = this.adminComplaintFilter;

    this.loadingAdminComplaints.set(true);
    this.adminComplaintsError = '';

    this.complaintService
      .searchComplaints(
        {
          trackingNumber: filter.trackingNumber.trim() || undefined,
          statusId: filter.statusId,
          assignmentStatus: filter.assignmentStatus,
          divisionId: filter.divisionId,
          districtId: filter.districtId,
          from: filter.from ? `${filter.from}T00:00:00` : null,
          to: filter.to ? `${filter.to}T23:59:59` : null,
        },
        page,
        this.adminComplaintPageSize,
      )
      .pipe(
        finalize(() => {
          this.loadingAdminComplaints.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (response: ComplaintPageResponse) => {
          this.adminComplaints = response.content;
          this.adminComplaintPage = response.number;
          this.adminComplaintTotalElements = response.totalElements;
          this.adminComplaintTotalPages = response.totalPages;
        },
        error: (error) => {
          console.error('Complaint Browser Error:', error);
          this.adminComplaintsError =
            error.error?.message || 'Unable to load complaints. Please try again.';
        },
      });
  }

  previousAdminComplaintPage(): void {
    if (!this.loadingAdminComplaints() && this.adminComplaintPage > 0) {
      this.loadAdminComplaints(this.adminComplaintPage - 1);
    }
  }

  nextAdminComplaintPage(): void {
    if (
      !this.loadingAdminComplaints() &&
      this.adminComplaintPage < this.adminComplaintTotalPages - 1
    ) {
      this.loadAdminComplaints(this.adminComplaintPage + 1);
    }
  }

  get adminComplaintStartIndex(): number {
    return this.adminComplaintTotalElements === 0
      ? 0
      : this.adminComplaintPage * this.adminComplaintPageSize + 1;
  }

  get adminComplaintEndIndex(): number {
    return Math.min(
      (this.adminComplaintPage + 1) * this.adminComplaintPageSize,
      this.adminComplaintTotalElements,
    );
  }

  sendAdminInvitation(): void {
    const email = this.invitationEmail.trim();

    this.invitationError = '';
    this.invitationSuccess = '';

    if (!EMAIL_PATTERN.test(email)) {
      this.invitationError = 'Please enter a valid email address.';
      return;
    }

    this.sendingInvitation = true;

    this.adminInvitationService
      .sendInvitation(email)
      .pipe(
        finalize(() => {
          this.sendingInvitation = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.invitationSuccess = `Invitation sent to ${email}. The link is valid for 24 hours.`;
          this.invitationEmail = '';
        },
        error: (error) => {
          console.error('Admin Invitation Error:', error);
          this.invitationError =
            error.error?.message || 'Unable to send the invitation. Please try again.';
        },
      });
  }

  loadSystemRoles(): void {
    this.loadingSystemRoles.set(true);
    this.systemRolesError = '';

    this.systemRoleService
      .getRoles()
      .pipe(
        finalize(() => {
          this.loadingSystemRoles.set(false);
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: (roles: SystemRoleResponse[]) => {
          this.systemRoles = roles;
        },
        error: (error) => {
          console.error('System Roles Error:', error);
          this.systemRolesError =
            error.error?.message || 'Unable to load system roles. Please try again.';
        },
      });
  }

  logout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
