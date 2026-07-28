import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnInit, ViewChild } from '@angular/core';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import Swal from 'sweetalert2';
import { OpenspaceService } from '../../../service/openspace.service';
import { ToastrService } from 'ngx-toastr';
import { MatDialog } from '@angular/material/dialog';
import { BookingService } from '../../../service/booking.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ViewbookigComponent } from '../viewbookig/viewbookig.component';
import { ReplyBookingComponent } from '../reply-booking/reply-booking.component';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-available-booking',
  standalone: false,
  templateUrl: './available-booking.component.html',
  styleUrl: './available-booking.component.scss',
  animations: [
      trigger('tableEnterAnimation', [
        transition(':enter', [
          style({ opacity: 0, transform: 'translateX(50px)' }),
          animate('500ms ease-out', style({ opacity: 1, transform: 'translateX(0)' }))
        ])
      ]),
      trigger('rowAnimation', [
        transition(':enter', [
          style({ opacity: 0, transform: 'translateY(-10px)' }),
          animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
        ]),
        transition(':leave', [
          animate('300ms ease-in', style({ opacity: 0, transform: 'translateY(10px)' }))
        ])
      ])
    ]
})
export class AvailableBookingComponent implements OnInit{

  dataSource = new MatTableDataSource<any>([]);
  displayedColumns: string[] = ['space_name', 'username', 'status', 'actions'];
  originalData: any[] = [];

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  selectedReport: any = null;
  showPopup: boolean = false;
  backendUrl = 'https://kinodonibackend.ubunix.co.tz';
  // backendUrl = 'http://95.111.247.129:8099';

  constructor(
    private bookingService: BookingService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private snackBar: MatSnackBar,
    private translate: TranslateService
  ) {}


  ngOnInit(): void {
  this.loadBookings();
  }

loadBookings() {
    this.bookingService.getAdminBookingsByDistrict().subscribe((data) => {
      this.dataSource.data = data;
      this.originalData = data;
      this.dataSource.paginator = this.paginator;
      this.dataSource.sort = this.sort;
    });
  }

  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }

  viewReport(report: any): void {
    this.dialog.open(ViewbookigComponent, {
      width: '600px',
      data: report
    });
  }

  closePopup(): void {
  this.showPopup = false;
  this.selectedReport = null;
}

  getFullFileUrl(filePath: string): string {
      if (!filePath) return '';
      return `${this.backendUrl}${filePath}`;
  }


  confirmReport(reportId: number): void {
    console.log('Confirming booking:', reportId);
  }


acceptNewBooking(row: any): void {
  Swal.fire({
    title: this.translate.instant('ADMIN.REPORTS.CONFIRM_TITLE'),
    text: this.translate.instant('ADMIN.BOOKING.ACCEPT_TEXT'),
    icon: "question",
    showCancelButton: true,
    confirmButtonColor: "rgb(100, 100, 177)",
    cancelButtonColor: "#d33",
    confirmButtonText: this.translate.instant('ADMIN.BOOKING.YES_ACCEPT'),
    cancelButtonText: this.translate.instant('ADMIN.REPORTS.NO_CANCEL')
  }).then((result) => {
    if (result.isConfirmed) {
      this.bookingService.acceptNewBooking(row.id).subscribe({
        next: () => {
          Swal.fire(this.translate.instant('ADMIN.BOOKING.ACCEPTED_BANG'), this.translate.instant('ADMIN.BOOKING.ACCEPT_SUCCESS'), "success");
          this.loadBookings();  // Refresh booking table
        },
        error: (error) => {
          console.error('Accept error:', error);
          Swal.fire(this.translate.instant('AUTH.ERROR'), this.translate.instant('ADMIN.BOOKING.ACCEPT_FAILED'), "error");
        }
      });
    }
  });
}


rejectBooking(row: any): void {
  Swal.fire({
    title: this.translate.instant('ADMIN.REPORTS.CONFIRM_TITLE'),
    text: this.translate.instant('ADMIN.REPORTS.CONFIRM_REPORT_TEXT'),
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: 'rgb(100, 100, 177)',
    cancelButtonColor: '#d33',
    confirmButtonText: this.translate.instant('ADMIN.BOOKING.YES_REJECT'),
    cancelButtonText: this.translate.instant('ADMIN.REPORTS.NO_CANCEL')
  }).then((result) => {
    if (result.isConfirmed) {
      // Call the API to reject booking
      this.bookingService.rejectBooking(row.id).subscribe({
        next: (response) => {
          Swal.fire({
            title: this.translate.instant('ADMIN.BOOKING.REJECTED_BANG'),
            text: this.translate.instant('ADMIN.BOOKING.REJECT_SUCCESS'),
            icon: 'success'
          });
          // Refresh the table
          this.loadBookings();
        },
        error: (error) => {
          console.error('Error rejecting booking:', error);
          Swal.fire({
            title: this.translate.instant('ADMIN.REPORTS.ERROR'),
            text: this.translate.instant('ADMIN.BOOKING.REJECT_FAILED'),
            icon: 'error'
          });
        }
      });
    }
  });
}

deleteBooking(row: any) {
  Swal.fire({
    title: this.translate.instant('ADMIN.REPORTS.CONFIRM_TITLE'),
    text: this.translate.instant('ADMIN.REPORTS.CONFIRM_REPORT_TEXT'),
    icon: "warning",
    showCancelButton: true,
    confirmButtonColor: "rgb(100, 100, 177)",
    cancelButtonColor: "#d33",
    confirmButtonText: this.translate.instant('ADMIN.REPORTS.YES_DELETE'),
    cancelButtonText: this.translate.instant('ADMIN.REPORTS.NO_CANCEL')
  }).then((result) => {
    if (result.isConfirmed) {
      this.bookingService.deleteBooking(row.id).subscribe({
        next: () => {
          Swal.fire({
            title: this.translate.instant('ADMIN.REPORTS.DELETED'),
            text: this.translate.instant('ADMIN.BOOKING.DELETE_SUCCESS'),
            icon: "success",
            timer: 1500,
            showConfirmButton: false
          });
          this.loadBookings(); // Refresh table
        },
        error: (err) => {
          console.error('Delete error:', err);
          Swal.fire(this.translate.instant('AUTH.ERROR'), this.translate.instant('ADMIN.BOOKING.DELETE_FAILED'), "error");
        }
      });
    }
  });
}


openReplyDialog(row: any) {
  console.log('Booking row:', row);
  const dialogRef = this.dialog.open(ReplyBookingComponent, {
    width: '400px',
    data: {
      userId: row.user,
      username: row.username
    }
  });

  dialogRef.afterClosed().subscribe(result => {
    if (result) {
      this.toastr.success(this.translate.instant('ADMIN.REPORTS.REPLY_SUCCESS'), this.translate.instant('AUTH.SUCCESS'));
    }
  });
}

  // New helper methods for the enhanced UI
  getPendingBookingsCount(): number {
    return this.dataSource.data.filter(booking => booking.status === 'pending').length;
  }

  getAcceptedBookingsCount(): number {
    return this.dataSource.data.filter(booking => booking.status === 'accepted').length;
  }

  getRejectedBookingsCount(): number {
    return this.dataSource.data.filter(booking => booking.status === 'rejected').length;
  }

  getUniqueSpaces(): string[] {
    const spaces = this.originalData.map(booking => booking.space_name).filter(Boolean);
    return [...new Set(spaces)];
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'pending': return 'pending';
      case 'accepted': return 'accepted';
      case 'rejected': return 'rejected';
      default: return 'pending';
    }
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'pending': return 'schedule';
      case 'accepted': return 'check_circle';
      case 'rejected': return 'cancel';
      default: return 'help';
    }
  }

  getStatusText(status: string): string {
    switch (status) {
      case 'pending': return this.translate.instant('ADMIN.BOOKING.PENDING');
      case 'accepted': return this.translate.instant('ADMIN.BOOKING.ACCEPTED');
      case 'rejected': return this.translate.instant('ADMIN.BOOKING.REJECTED');
      default: return this.translate.instant('ADMIN.BOOKING.UNKNOWN');
    }
  }

  getAcceptButtonTitle(status: string): string {
    if (status === 'accepted') return this.translate.instant('ADMIN.BOOKING.ALREADY_ACCEPTED');
    if (status === 'rejected') return this.translate.instant('ADMIN.BOOKING.CANNOT_ACCEPT');
    return this.translate.instant('ADMIN.BOOKING.ACCEPT');
  }

  getRejectButtonTitle(status: string): string {
    if (status === 'rejected') return this.translate.instant('ADMIN.BOOKING.ALREADY_REJECTED');
    if (status === 'accepted') return this.translate.instant('ADMIN.BOOKING.CANNOT_REJECT');
    return this.translate.instant('ADMIN.BOOKING.REJECT');
  }

  getDeleteButtonTitle(status: string): string {
    if (status === 'pending') return this.translate.instant('ADMIN.BOOKING.CANNOT_DELETE');
    return this.translate.instant('ADMIN.BOOKING.DELETE');
  }

  refreshData(): void {
    this.loadBookings();
    this.toastr.success(this.translate.instant('ADMIN.BOOKING.REFRESH_SUCCESS'), this.translate.instant('AUTH.SUCCESS'));
  }

  filterByStatus(status: string): void {
    if (status === 'all') {
      this.dataSource.data = this.originalData;
    } else {
      this.dataSource.data = this.originalData.filter(booking => booking.status === status);
    }
    this.dataSource._updateChangeSubscription();
  }

  filterBySpace(space: string): void {
    if (space === 'all') {
      this.dataSource.data = this.originalData;
    } else {
      this.dataSource.data = this.originalData.filter(booking => booking.space_name === space);
    }
    this.dataSource._updateChangeSubscription();
  }

}
