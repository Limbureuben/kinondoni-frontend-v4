import { animate, style, transition, trigger } from '@angular/animations';
import { Component, OnInit, ViewChild, ViewEncapsulation } from '@angular/core';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { OpenspaceService } from '../../service/openspace.service';
import { ToastrService } from 'ngx-toastr';
import { Router } from '@angular/router';
import Swal from 'sweetalert2';
import { BookingService } from '../../service/booking.service';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-report-ussd',
  standalone: false,
  templateUrl: './report-ussd.component.html',
  styleUrl: './report-ussd.component.scss',
  encapsulation: ViewEncapsulation.None,
  animations: [
    trigger('tableEnterAnimation', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateX(50px)' }),
        animate('500ms ease-out', style({ opacity: 1, transform: 'translateX(0)' }))
      ])
    ]),
    trigger('tableLeaveAnimation', [
      transition(':leave', [
        animate('500ms ease-in', style({ opacity: 0, transform: 'translateX(-50px)' }))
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
export class ReportUssdComponent implements OnInit {
  dataSource = new MatTableDataSource<any>([]);
  displayedColumns: string[] = ['referenceNumber', 'openSpace', 'description', 'status', 'actions'];
  originalData: any[] = [];

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private openspace: OpenspaceService,
    private toastr: ToastrService,
    private router: Router,
    private bookingservice: BookingService,
    private translate: TranslateService
  ) {}

  ngOnInit(): void {
    this.loadreportussd();
  }

  loadreportussd() {
    this.openspace.getAllReportUssd().subscribe((data) => {
      this.dataSource.data = data;
      this.originalData = data;
      this.dataSource.paginator = this.paginator;
      this.dataSource.sort = this.sort;
    })
  }

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
  }

  confirmReport(report: any) {
    const reportId = report.id;

    Swal.fire({
      title: this.translate.instant('ADMIN.REPORTS.CONFIRM_TITLE'),
      text: this.translate.instant('ADMIN.REPORTS.ABOUT_CONFIRM'),
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "rgb(100, 100, 177)",
      cancelButtonColor: "#d33",
      confirmButtonText: this.translate.instant('ADMIN.REPORTS.YES_CONFIRM'),
      cancelButtonText: this.translate.instant('ADMIN.REPORTS.NO_CANCEL')
    }).then((result) => {
      if (result.isConfirmed) {
        this.openspace.ConfirmReportUssd(reportId).subscribe({
          next: () => {
            Swal.fire({
              title: this.translate.instant('ADMIN.REPORTS.CONFIRMED'),
              text: this.translate.instant('ADMIN.REPORTS.CONFIRMED_SMS'),
              icon: "success"
            });
            report.status = 'processed';

            this.dataSource.data = [...this.dataSource.data];
          },
          error: (err) => {
            Swal.fire({
              title: this.translate.instant('ADMIN.REPORTS.ERROR'),
              text: this.translate.instant('ADMIN.REPORTS.CONFIRM_FAILED'),
              icon: "error"
            });
            console.error(err);
          }
        });
      }
    });
  }

  replyToReport(report: any) {
    Swal.fire({
      title: this.translate.instant('ADMIN.REPORTS.REPLY_REPORTER'),
      input: 'text',
      customClass: {
      input: 'no-border'
      },
      inputLabel: this.translate.instant('ADMIN.REPORTS.ENTER_REPLY'),
      inputPlaceholder: this.translate.instant('ADMIN.REPORTS.TYPE_MESSAGE'),
      inputAttributes: {
        autocapitalize: 'off'
      },
      showCancelButton: true,
      confirmButtonText: this.translate.instant('ADMIN.REPORTS.SEND_REPLY'),
      cancelButtonText: this.translate.instant('ADMIN.REPORTS.NO_CANCEL'),
      showLoaderOnConfirm: true,
      preConfirm: (message) => {
        if (!message) {
          Swal.showValidationMessage(this.translate.instant('ADMIN.REPORTS.MESSAGE_REQUIRED'));
          return;
        }

        // Send reply to backend
        return this.bookingservice.replyToReport(report.id, message).toPromise()
          .then(() => {
            return true;
          })
          .catch(() => {
            Swal.showValidationMessage(this.translate.instant('ADMIN.REPORTS.REPLY_FAILED'));
          });
      },
      allowOutsideClick: () => !Swal.isLoading()
    }).then((result) => {
      if (result.isConfirmed) {
        Swal.fire({
          icon: 'success',
          title: this.translate.instant('ADMIN.REPORTS.REPLY_SUCCESS')
        });
      }
    });
  }

  deleteReport(report: any) {
  Swal.fire({
    title: this.translate.instant('ADMIN.REPORTS.CONFIRM_TITLE'),
    text: this.translate.instant('ADMIN.REPORTS.CONFIRM_REPORT_TEXT'),
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: 'rgb(100, 100, 177)',
    cancelButtonColor: '#d33',
    confirmButtonText: this.translate.instant('ADMIN.REPORTS.YES_DELETE'),
    cancelButtonText: this.translate.instant('ADMIN.REPORTS.NO_CANCEL')
  }).then((result) => {
    if (result.isConfirmed) {
      this.bookingservice.deleteReport(report.id).subscribe({
        next: () => {
          this.dataSource.data = this.dataSource.data.filter(r => r.id !== report.id);
          this.toastr.success(this.translate.instant('ADMIN.REPORTS.DELETE_SUCCESS'));
          Swal.fire(
            this.translate.instant('ADMIN.REPORTS.DELETED'),
            this.translate.instant('ADMIN.REPORTS.DELETED_TEXT'),
            'success'
          );
        },
        error: () => {
          this.toastr.error(this.translate.instant('ADMIN.REPORTS.DELETE_FAILED'));
        }
      });
    }
  });
}

  // New helper methods for the enhanced UI
  getPendingReportsCount(): number {
    return this.dataSource.data.filter(report => report.status !== 'processed').length;
  }

  getProcessedReportsCount(): number {
    return this.dataSource.data.filter(report => report.status === 'processed').length;
  }

  getUniqueOpenSpaces(): string[] {
    const spaces = this.originalData.map(report => report.openSpace).filter(Boolean);
    return [...new Set(spaces)];
  }

  getShortDescription(description: string): string {
    if (!description) return this.translate.instant('ADMIN.REPORTS.NO_DESCRIPTION');
    return description.length > 50 ? description.substring(0, 50) + '...' : description;
  }

  getStatusClass(status: string): string {
    return status === 'processed' ? 'processed' : 'pending';
  }

  getStatusIcon(status: string): string {
    return status === 'processed' ? 'check_circle' : 'schedule';
  }

  getStatusText(status: string): string {
    return this.translate.instant(status === 'processed' ? 'ADMIN.REPORTS.PROCESSED' : 'ADMIN.REPORTS.PENDING');
  }

  refreshData(): void {
    this.loadreportussd();
    this.toastr.success(this.translate.instant('ADMIN.REPORTS.USSD_REFRESH_SUCCESS'), this.translate.instant('AUTH.SUCCESS'));
  }

  filterByStatus(status: string): void {
    if (status === 'all') {
      this.dataSource.data = this.originalData;
    } else if (status === 'pending') {
      this.dataSource.data = this.originalData.filter(report => report.status !== 'processed');
    } else if (status === 'processed') {
      this.dataSource.data = this.originalData.filter(report => report.status === 'processed');
    }
    this.dataSource._updateChangeSubscription();
  }

  filterByOpenSpace(space: string): void {
    if (space === 'all') {
      this.dataSource.data = this.originalData;
    } else {
      this.dataSource.data = this.originalData.filter(report => report.openSpace === space);
    }
    this.dataSource._updateChangeSubscription();
  }

  showFullDescription(report: any): void {
    Swal.fire({
      title: this.translate.instant('ADMIN.REPORTS.FULL_DESCRIPTION'),
      text: report.description,
      icon: 'info',
      confirmButtonText: this.translate.instant('ADMIN.REPORTS.CLOSE'),
      confirmButtonColor: 'rgb(100, 100, 177)'
    });
  }

  viewReportDetails(report: any): void {
    Swal.fire({
      title: `${this.translate.instant('ADMIN.REPORTS.USSD_REPORT')} #${report.referenceNumber}`,
      html: `
        <div style="text-align: left;">
          <p><strong>${this.translate.instant('ADMIN.REPORTS.OPEN_SPACE')}:</strong> ${report.openSpace}</p>
          <p><strong>${this.translate.instant('ADMIN.REPORTS.DESCRIPTION')}:</strong> ${report.description}</p>
          <p><strong>${this.translate.instant('ADMIN.REPORTS.STATUS')}:</strong> ${this.getStatusText(report.status)}</p>
          <p><strong>${this.translate.instant('ADMIN.REPORTS.REFERENCE_ID')}:</strong> ${report.referenceNumber}</p>
        </div>
      `,
      icon: 'info',
      confirmButtonText: this.translate.instant('ADMIN.REPORTS.CLOSE'),
      confirmButtonColor: 'rgb(100, 100, 177)',
      width: '500px'
    });
  }

}
