import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LocationService, Division, District } from '../../../core/services/location.service';
import { OfficerRegistrationService } from '../../../core/services/officer-registration.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register implements OnInit {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private locationService = inject(LocationService);
  private registrationService = inject(OfficerRegistrationService);
  private cdr = inject(ChangeDetectorRef);

  divisions: Division[] = [];
  districts: District[] = [];

  isLoadingDivisions = false;
  isLoadingDistricts = false;
  isRegistering = false;

  errorMessage = '';
  successMessage = '';
  isSubmitted = false;

  registerForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(150)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
    phoneNumber: [
      '',
      [
        Validators.required,
        Validators.pattern(/^(?:\+8801[3-9]\d{8}|8801[3-9]\d{8}|01[3-9]\d{8})$/),
      ],
    ],
    employeeId: ['', [Validators.required, Validators.maxLength(50)]],
    designation: ['', [Validators.required, Validators.maxLength(150)]],
    divisionId: [0, Validators.min(1)],
    districtId: [{ value: 0, disabled: true }, Validators.min(1)],
    officerType: ['MAIN_OFFICER' as 'MAIN_OFFICER' | 'SUPPORTING_OFFICER', Validators.required],
  });

  ngOnInit(): void {
    this.applySlotFromLink();
    this.loadDivisions();
  }

  private applySlotFromLink(): void {
    const params = this.route.snapshot.queryParamMap;
    const divisionId = Number(params.get('divisionId'));
    const districtId = Number(params.get('districtId'));
    const officerType = params.get('officerType');

    if (officerType === 'MAIN_OFFICER' || officerType === 'SUPPORTING_OFFICER') {
      this.registerForm.controls.officerType.setValue(officerType);
    }

    if (divisionId > 0) {
      this.registerForm.controls.divisionId.setValue(divisionId);
      this.onDivisionChange(districtId > 0 ? districtId : undefined);
    }
  }

  loadDivisions(): void {
    this.isLoadingDivisions = true;
    this.errorMessage = '';

    this.locationService.getDivisions().subscribe({
      next: (divisions) => {
        this.divisions = divisions;
        this.isLoadingDivisions = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMessage = 'Failed to load divisions. Please try again.';
        this.isLoadingDivisions = false;
        this.cdr.detectChanges();
      },
    });
  }

  onDivisionChange(preselectDistrictId?: number): void {
    const divisionId = this.registerForm.controls.divisionId.value;
    const districtControl = this.registerForm.controls.districtId;

    districtControl.reset(0);
    districtControl.disable();
    this.districts = [];

    if (divisionId === 0) {
      return;
    }

    this.isLoadingDistricts = true;
    this.errorMessage = '';

    this.locationService.getDistricts(divisionId).subscribe({
      next: (districts) => {
        this.districts = districts;
        this.isLoadingDistricts = false;

        if (districts.length > 0) {
          districtControl.enable();
        }

        if (preselectDistrictId && districts.some((district) => district.id === preselectDistrictId)) {
          districtControl.setValue(preselectDistrictId);
        }

        this.cdr.detectChanges();
      },
      error: () => {
        this.errorMessage = 'Failed to load districts. Please try again.';
        this.isLoadingDistricts = false;
        this.cdr.detectChanges();
      },
    });
  }

  onSubmit(): void {
    this.isSubmitted = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.registerForm.markAllAsTouched();

    if (this.registerForm.invalid || this.isRegistering) {
      return;
    }

    const formValue = this.registerForm.getRawValue();

    const request = {
      fullName: formValue.fullName,
      email: formValue.email,
      password: formValue.password,
      phoneNumber: formValue.phoneNumber,
      employeeId: formValue.employeeId,
      designation: formValue.designation,
      districtId: formValue.districtId,
      officerType: formValue.officerType,
    };

    this.isRegistering = true;

    this.registrationService.registerOfficer(request).subscribe({
      next: () => {
        this.isRegistering = false;

        this.router.navigate(['/verify-email'], {
          state: {
            email: formValue.email,
          },
        });
      },
      error: (error) => {
        this.isRegistering = false;
        this.errorMessage =
          error.error?.message || 'Registration failed. Please check your information and try again.';
        this.cdr.detectChanges();
      },
    });
  }
}
