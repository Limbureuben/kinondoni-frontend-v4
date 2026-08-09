import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { StreetDirectionComponent } from '../street-direction/street-direction.component';
import { animate, state, style, transition, trigger } from '@angular/animations';
import { OpenspaceService } from '../../service/openspace.service';

@Component({
  selector: 'app-report-dialog',
  standalone: false,
  templateUrl: './report-dialog.component.html',
  styleUrl: './report-dialog.component.scss',
  animations: [
    trigger('fadeScale', [
      state('void', style({ opacity: 0, transform: 'scale(0.9)' })),
      transition(':enter', [
        animate('250ms ease-out', style({ opacity: 1, transform: 'scale(1)' })),
      ]),
      transition(':leave', [
        animate('200ms ease-in', style({ opacity: 0, transform: 'scale(0.9)' })),
      ]),
    ]),
    trigger('fadeInOut', [
      state('void', style({ opacity: 0 })),
      transition(':enter', [animate('200ms ease-in', style({ opacity: 1 }))]),
      transition(':leave', [animate('150ms ease-out', style({ opacity: 0 }))]),
    ]),
  ],
})
export class ReportDialogComponent implements OnInit {


  isMediaModalOpen = false;
  selectedMedia: string = '';
  isVideo: boolean = false;
  isTimelineLoading = false;
  timelineError = '';

  constructor(
    public dialogRef: MatDialogRef<ReportDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
    private dialog: MatDialog,
    private reportService: OpenspaceService,
  ) {
    console.log('Dialog data:', this.data);
  }

  ngOnInit(): void {
    if (!this.data?.id) return;
    this.isTimelineLoading = true;
    this.reportService.getReportTimeline(this.data.id).subscribe({
      next: (tracking) => {
        this.data = { ...this.data, ...tracking };
        this.isTimelineLoading = false;
      },
      error: (error) => {
        this.timelineError = error.error?.error || 'The report timeline could not be loaded.';
        this.isTimelineLoading = false;
      }
    });
  }

  getTimelineIcon(action: string): string {
    const icons: Record<string, string> = {
      submit: 'send',
      accept: 'task_alt',
      request_clarification: 'help_outline',
      add_note: 'notes',
      verify: 'verified',
      forward_to_ward: 'account_balance',
      forward_to_municipal: 'location_city',
      start_work: 'engineering',
      resolve: 'check_circle',
      close: 'lock',
      reject: 'cancel'
    };
    return icons[action] || 'radio_button_checked';
  }

  formatLabel(value: string | null | undefined, fallback: string): string {
    const text = (value || fallback).replace(/_/g, ' ');
    return text.replace(/\b\w/g, letter => letter.toUpperCase());
  }



  getFileUrl(): string {
      if (!this.data?.file) return '';

      // If full URL already provided from backend
      if (this.data.file.startsWith('http://') || this.data.file.startsWith('https://')) {
        return this.data.file;
      }

      // If backend already gave us `/media/...` path
      if (this.data.file.startsWith('/media/')) {
        return `https://kinodonibackend.ubunix.co.tz${this.data.file}`;
      }

      // Otherwise assume it's a relative path without media/
      return `https://kinodonibackend.ubunix.co.tz/media/${this.data.file}`;
    }


    isVideoFile(fileUrl: string): boolean {
      if (!fileUrl) return false;
      const ext = fileUrl.split('.').pop()?.toLowerCase();
      return ['mp4', 'webm', 'ogg', 'mov', 'avi'].includes(ext || '');
    }

    openMediaModal(mediaUrl: string): void {
      this.selectedMedia = mediaUrl;
      this.isVideo = this.isVideoFile(mediaUrl);
      this.isMediaModalOpen = true;
    }

    closeMediaModal(): void {
      this.isMediaModalOpen = false;
    }

    openMapDirections(lat: number, lng: number): void {
      const mapUrl = `https://www.google.com/maps?q=${lat},${lng}&output=embed`;
      this.dialog.open(StreetDirectionComponent, {
        width: '600px',
        data: { mapUrl }
      });
    }

      closeForm(): void {
        this.dialogRef.close();
      }
}
