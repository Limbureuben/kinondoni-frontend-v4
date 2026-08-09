import { animate, state, style, transition, trigger } from '@angular/animations';
import { Component, ViewChild } from '@angular/core';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { BookingService } from '../../service/booking.service';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { MatSnackBar } from '@angular/material/snack-bar';
import Swal from 'sweetalert2';
import { ReportDialogComponent } from '../report-dialog/report-dialog.component';
import { OpenspaceService } from '../../service/openspace.service';
import { ReplyDialogComponent } from '../reply-dialog/reply-dialog.component';

@Component({
  selector: 'app-street-reports',
  standalone: false,
  templateUrl: './street-reports.component.html',
  styleUrl: './street-reports.component.scss',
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
    trigger('tableEnterAnimation', [
      state('void', style({ opacity: 0, transform: 'translateY(20px)' })),
      transition(':enter', [
        animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
    ]),
    trigger('rowAnimation', [
      state('void', style({ opacity: 0, transform: 'translateX(-20px)' })),
      transition(':enter', [
        animate('200ms ease-out', style({ opacity: 1, transform: 'translateX(0)' })),
      ]),
    ]),
  ],
})
export class StreetReportsComponent {
   dataSource = new MatTableDataSource<any>([]);
  displayedColumns: string[] = ['space_name', 'district', 'street', 'status', 'created_at', 'actions'];

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  selectedReport: any = null;
  showPopup: boolean = false;
  backendUrl = 'https://kinodonibackend.ubunix.co.tz';
  isLoading: boolean = false;
  confirmingReportId: number | null = null;
  forwardingReportId: number | null = null;

  constructor(
    private bookingService: BookingService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private snackBar: MatSnackBar,
    private reportService: OpenspaceService
  ) {}


  ngOnInit(): void {
  this.loadStreetReports();
  }

  loadStreetReports() {
    this.isLoading = true;
    this.bookingService.getStreetReports().subscribe({
      next: (reports) => {
        this.dataSource.data = reports;
        this.dataSource.paginator = this.paginator;
        this.dataSource.sort = this.sort;
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Error loading street reports', err);
        this.toastr.error('Failed to load reports');
        this.isLoading = false;
      }
    });
  }

  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }


  closePopup(): void {
  this.showPopup = false;
  this.selectedReport = null;
}

  getFullFileUrl(filePath: string): string {
      if (!filePath) return '';
      return `${this.backendUrl}${filePath}`;
  }


  getReportId(row: any): number {
    return Number(row?.report?.id || row?.id);
  }

  formatLabel(value: string | null | undefined, fallback: string): string {
    const text = (value || fallback).replace(/_/g, ' ');
    return text.replace(/\b\w/g, letter => letter.toUpperCase());
  }

  isConfirmed(row: any): boolean {
    const report = row?.report || row;
    return !!report?.status && report.status !== 'submitted';
  }

  isForwarded(row: any): boolean {
    const report = row?.report || row;
    return report?.current_level === 'ward'
      || report?.current_level === 'municipal'
      || report?.current_level === 'completed'
      || ['forwarded_to_ward', 'forwarded_to_municipal', 'resolved', 'closed'].includes(report?.status)
      || !!row?.forwarded_to_admin;
  }

  canForward(row: any): boolean {
    const id = this.getReportId(row);
    const report = row?.report || row;
    return report?.current_level === 'street'
      && ['under_review', 'clarification_requested', 'verified'].includes(report?.status)
      && !this.isForwarded(row)
      && this.forwardingReportId !== id;
  }

  confirmReport(row: any): void {
    if (this.isConfirmed(row)) return;

    Swal.fire({
      title: 'Confirm this report?',
      text: 'This confirms that the street office has received and reviewed the report.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, confirm',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#0b7a5b'
    }).then(result => {
      if (!result.isConfirmed) return;
      const reportId = this.getReportId(row);
      this.confirmingReportId = reportId;
      this.reportService.updateReportWorkflow(
        reportId,
        'accept',
        'The street office has confirmed and accepted your report for review.'
      ).subscribe({
        next: (res) => {
          Object.assign(row, res.report || { status: 'under_review', current_level: 'street' });
          this.dataSource.data = [...this.dataSource.data];
          this.snackBar.open('Report confirmed successfully', 'Close', { duration: 3000 });
          this.confirmingReportId = null;
        },
        error: (err) => {
          this.snackBar.open(err.error?.error || 'Failed to confirm report', 'Close', { duration: 4000 });
          this.confirmingReportId = null;
        }
      });
    });
  }

  forwardReport(row: any): void {
    if (!this.canForward(row)) return;

    Swal.fire({
      title: 'Forward to ward office?',
      text: 'The ward executive will receive the report and continue updating its timeline.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Forward report',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#0b7a5b'
    }).then(result => {
      if (!result.isConfirmed) return;
      const reportId = this.getReportId(row);
      this.forwardingReportId = reportId;
      this.reportService.forwardReportToWard(reportId).subscribe({
      next: (res) => {
        row.status = 'forwarded_to_ward';
        row.current_level = 'ward';
        row.forwarded_to_admin = true;
        this.dataSource.data = [...this.dataSource.data];
        this.snackBar.open(res.success || res.message || 'Report forwarded to the ward office', 'Close', { duration: 3500 });
        this.forwardingReportId = null;
      },
      error: (err) => {
        this.snackBar.open(err.error?.error || 'Failed to forward report', 'Close', { duration: 4000 });
        this.forwardingReportId = null;
      }
      });
    });
  }


private performForwardReport(forwardId: number, message: string = ''): void {
  this.isLoading = true;
  console.log('Forwarding report with forwardId:', forwardId, 'and message:', message);

  this.bookingService.forwardReportToAdmin(forwardId, message).subscribe({
    next: () => {
      this.toastr.success('Report forwarded to admin successfully!', 'Success', {
        positionClass: 'toast-top-right',
        timeOut: 3000
      });

      // Refresh the table
      this.loadStreetReports();
      Swal.fire({
        title: 'Forwarded!',
        text: 'The report has been successfully forwarded to the admin.',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      });

      this.isLoading = false;
    },
    error: (error) => {
      console.error('Error forwarding report:', error);

      let errorMessage = 'Failed to forward report to admin.';
      if (error.error && error.error.message) {
        errorMessage = error.error.message;
      } else if (error.message) {
        errorMessage = error.message;
      }

      this.toastr.error(errorMessage, 'Error', {
        positionClass: 'toast-top-right',
        timeOut: 5000
      });

      Swal.fire({
        title: 'Error!',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      });

      this.isLoading = false;
    }
  });
}


viewReportDetails(report: any, showTimeline: boolean = false) {
   const normalized = report.report ? report.report : report;

    this.dialog.open(ReportDialogComponent, {
      width: '680px',
      maxWidth: '94vw',
      maxHeight: '92vh',
      data: { ...normalized, showTimeline }
    });
  }



  replyReport(report: any): void {
  const dialogRef = this.dialog.open(ReplyDialogComponent, {
    width: '520px',
    maxWidth: '94vw',
    data: { report }
  });

  dialogRef.afterClosed().subscribe(result => {
    if (result) {
      // refresh table if needed
      this.loadStreetReports();
    }
  });
}

}
