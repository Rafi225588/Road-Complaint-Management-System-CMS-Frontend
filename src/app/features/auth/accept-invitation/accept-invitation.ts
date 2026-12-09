import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AdminInvitationService } from '../../../core/services/admin-invitation.service';

const passwordsMatch = (group: AbstractControl): ValidationErrors | null =>
  group.get('password')?.value === group.get('confirmPassword')?.value ? null : { passwordMismatch: true };

@Component({
  selector: 'app-accept-invitation',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './accept-invitation.html',
  styleUrl: '../register/register.css',
})
export class AcceptInvitation {
  private fb = inject(FormBuilder);
  private router = inject(Router);
  private invitationService = inject(AdminInvitationService);
  private cdr = inject(ChangeDetectorRef);

  readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token') ?? '';

  isSubmitted = false;
  isSubmitting = false;
  errorMessage = '';

  form = this.fb.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.maxLength(150)]],
      phoneNumber: [
        '',
        [Validators.required, Validators.pattern(/^(?:\+8801[3-9]\d{8}|8801[3-9]\d{8}|01[3-9]\d{8})$/)],
      ],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(100)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  showError(field: 'fullName' | 'phoneNumber' | 'password' | 'confirmPassword'): boolean {
    const control = this.form.controls[field];
    return control.invalid && (control.touched || this.isSubmitted);
  }

  onSubmit(): void {
    this.isSubmitted = true;
    this.errorMessage = '';
    this.form.markAllAsTouched();

    if (this.form.invalid || this.isSubmitting || !this.token) {
      return;
    }

    const { fullName, phoneNumber, password } = this.form.getRawValue();
    this.isSubmitting = true;

    this.invitationService
      .acceptInvitation({ token: this.token, fullName: fullName.trim(), phoneNumber, password })
      .pipe(
        finalize(() => {
          this.isSubmitting = false;
          this.cdr.detectChanges();
        }),
      )
      .subscribe({
        next: () => {
          this.router.navigate(['/login'], {
            state: { successMessage: 'Your admin account has been created. Please log in.' },
          });
        },
        error: (error) => {
          this.errorMessage =
            error.error?.message || 'Unable to accept the invitation. Please try again.';
        },
      });
  }
}
