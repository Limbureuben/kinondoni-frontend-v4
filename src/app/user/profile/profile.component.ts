import { Component, ElementRef, Inject, OnInit, ViewChild } from '@angular/core';
import { AuthService } from '../../service/auth.service';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { animate, style, transition, trigger } from '@angular/animations';

@Component({
  selector: 'app-profile',
  standalone: false,
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
  animations: [
    trigger('dialogFadeIn', [
      transition(':enter', [ // when component enters the DOM
        style({ opacity: 0, transform: 'scale(0.8)' }),
        animate('300ms ease-out', style({ opacity: 1, transform: 'scale(1)' }))
      ])
    ])
  ]
})
export class ProfileComponent implements OnInit{
  user: any;
  selectedFile: File | null = null;
  defaultProfileImage = 'assets/images/profileicon.png';
  isLoading = true;
  isUploading = false;
  errorMessage = '';
  uploadError = '';

  @ViewChild('fileInput') fileInput!: ElementRef;

  constructor(
    private userService: AuthService,
    private dialogRef: MatDialogRef<ProfileComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.loadUserProfile();
  }

  get roleLabel(): string {
    return this.user?.role ? this.user.role.replace(/_/g, ' ') : 'Resident';
  }

  loadUserProfile(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.userService.getProfile().subscribe({
      next: (data) => {
        this.user = data;
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Profile fetch error:', err);
        this.errorMessage = 'Check your connection and try again.';
        this.isLoading = false;
      }
    });
  }

  triggerFileInput(): void {
    this.fileInput.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.uploadError = '';

    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.uploadError = 'Please choose a valid image file.';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.uploadError = 'Please choose an image smaller than 5 MB.';
      return;
    }

    this.selectedFile = file;
    this.uploadImage();
  }

  uploadImage(): void {
    if (!this.selectedFile) return;

    this.isUploading = true;
    this.uploadError = '';
    const formData = new FormData();
    formData.append('profile_image', this.selectedFile);

    this.userService.uploadProfileImage(formData).subscribe({
      next: () => {
        this.selectedFile = null;
        this.isUploading = false;
        this.loadUserProfile();
      },
      error: (err) => {
        console.error('Image upload failed:', err);
        this.uploadError = 'The image could not be uploaded. Please try again.';
        this.isUploading = false;
      }
    });
  }

  closeDialog(): void {
    this.dialogRef.close();
  }

  resetPassword(): void {
    this.dialogRef.close();
    this.router.navigate(['/forgot-password']);
  }
}
