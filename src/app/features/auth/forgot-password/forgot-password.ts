import { ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

type ResetStep = 'request' | 'reset' | 'done';

const RESEND_COOLDOWN_SECONDS = 60;
const REDIRECT_DELAY_MS = 4000;

const passwordsMatch = (group: AbstractControl): ValidationErrors | null =>
  group.get('newPassword')?.value === group.get('confirmNewPassword')?.value
    ? null
    : { passwordMismatch: true };

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
})
export class ForgotPassword {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  step: ResetStep = 'request';
  email = '';

  isSending = false;
  isResetting = false;
  showPassword = false;
  resendSecondsLeft = 0;

  errorMessage = '';
  infoMessage = '';

  private cooldownTimer: ReturnType<typeof setInterval> | null = null;
  private redirectTimer: ReturnType<typeof setTimeout> | null = null;

  emailForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  resetForm = this.fb.nonNullable.group(
    {
      otp: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
      newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
      confirmNewPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopCooldown();

      if (this.redirectTimer) {
        clearTimeout(this.redirectTimer);
      }
    });
  }

  showResetError(field: 'otp' | 'newPassword' | 'confirmNewPassword'): boolean {
    const control = this.resetForm.controls[field];
    return control.invalid && control.touched;
  }

  get showMismatchError(): boolean {
    return (
      this.resetForm.hasError('passwordMismatch') &&
      this.resetForm.controls.confirmNewPassword.touched &&
      !this.resetForm.controls.confirmNewPassword.hasError('required')
    );
  }

  onRequestCode(): void {
    this.emailForm.markAllAsTouched();

    if (this.emailForm.invalid || this.isSending) {
      return;
    }

    this.email = this.emailForm.getRawValue().email.trim().toLowerCase();
    this.sendCode();
  }

  onResendCode(): void {
    if (this.resendSecondsLeft > 0 || this.isSending || this.isResetting) {
      return;
    }

    this.sendCode();
  }

  onResetPassword(): void {
    this.errorMessage = '';
    this.resetForm.markAllAsTouched();

    if (this.resetForm.invalid || this.isResetting || this.isSending) {
      return;
    }

    const { otp, newPassword, confirmNewPassword } = this.resetForm.getRawValue();
    this.isResetting = true;

    this.authService
      .resetPassword({ email: this.email, otp, newPassword, confirmNewPassword })
      .pipe(
        finalize(() => {
          this.isResetting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.step = 'done';
          this.stopCooldown();
          this.redirectTimer = setTimeout(() => this.goToLogin(), REDIRECT_DELAY_MS);
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage = this.describeError(error, 'Unable to reset your password. Please try again.');
        },
      });
  }

  useDifferentEmail(): void {
    this.step = 'request';
    this.errorMessage = '';
    this.infoMessage = '';
    this.resetForm.reset();
    this.stopCooldown();
  }

  goToLogin(): void {
    this.router.navigate(['/login'], {
      state: { successMessage: 'Your password has been reset. Please log in with your new password.' },
    });
  }

  private sendCode(): void {
    this.errorMessage = '';
    this.infoMessage = '';
    this.isSending = true;

    this.authService
      .requestPasswordReset(this.email)
      .pipe(
        finalize(() => {
          this.isSending = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.step = 'reset';
          this.infoMessage =
            `If an account exists for ${this.email}, a 6-digit reset code has been sent to it. ` +
            'The code expires in 10 minutes. Check your spam folder if it does not arrive.';
          this.startCooldown();
        },
        error: (error: HttpErrorResponse) => {
          this.errorMessage = this.describeError(error, 'Unable to send the reset code. Please try again later.');
        },
      });
  }

  private startCooldown(): void {
    this.stopCooldown();
    this.resendSecondsLeft = RESEND_COOLDOWN_SECONDS;

    this.cooldownTimer = setInterval(() => {
      this.resendSecondsLeft -= 1;

      if (this.resendSecondsLeft <= 0) {
        this.stopCooldown();
      }

      this.cdr.detectChanges();
    }, 1000);
  }

  private stopCooldown(): void {
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
      this.cooldownTimer = null;
    }

    this.resendSecondsLeft = 0;
  }

  private describeError(error: HttpErrorResponse, fallback: string): string {
    return error.status === 400 && typeof error.error?.message === 'string' ? error.error.message : fallback;
  }
}
