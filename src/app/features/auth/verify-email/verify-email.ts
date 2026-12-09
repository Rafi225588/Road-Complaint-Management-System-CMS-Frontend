import { Component, ChangeDetectorRef, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { OfficerRegistrationService } from '../../../core/services/officer-registration.service';

@Component({
  selector: 'app-verify-email',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './verify-email.html',
  styleUrl: './verify-email.css',
})
export class VerifyEmail {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private registrationService = inject(OfficerRegistrationService);
  private cdr = inject(ChangeDetectorRef);

  email = window.history.state?.email ?? '';

  isVerifying = false;
  isResending = false;

  errorMessage = '';
  successMessage = '';

  otpForm = this.fb.nonNullable.group({
    otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
  });

  onVerify(): void {
    this.errorMessage = '';
    this.successMessage = '';

    this.otpForm.markAllAsTouched();

    if (!this.email) {
      this.errorMessage = 'Registration email not found. Please register again.';
      return;
    }

    if (this.otpForm.invalid || this.isVerifying || this.isResending) {
      return;
    }

    this.isVerifying = true;

    this.registrationService
      .verifyEmail({
        email: this.email,
        otp: this.otpForm.getRawValue().otp,
      })
      .subscribe({
        next: () => {
          this.isVerifying = false;
          this.router.navigate(['/login']);
        },
        error: () => {
          this.isVerifying = false;
          this.errorMessage = 'OTP verification failed. Please check the OTP.';
          this.cdr.detectChanges();
        },
      });
  }

  onResendOtp(): void {
    this.errorMessage = '';
    this.successMessage = '';

    if (!this.email) {
      this.errorMessage = 'Registration email not found. Please register again.';
      return;
    }

    if (this.isResending || this.isVerifying) {
      return;
    }

    this.isResending = true;

    this.registrationService
      .resendOtp({
        email: this.email,
      })
      .subscribe({
        next: () => {
          this.isResending = false;
          this.successMessage = 'A new OTP has been sent to your email.';
          this.cdr.detectChanges();
        },
        error: () => {
          this.isResending = false;
          this.errorMessage = 'Failed to resend OTP. Please try again.';
          this.cdr.detectChanges();
        },
      });
  }
}
