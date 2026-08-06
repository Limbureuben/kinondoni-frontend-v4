import { animate, style, transition, trigger } from '@angular/animations';
import { Component, ViewChild } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { BookingService } from '../../service/booking.service';

interface ReportHistoryItem {
  report_id: string;
  space_name?: string | null;
  description?: string | null;
  district?: string | null;
  street?: string | null;
  created_at: string;
}

@Component({
  selector: 'app-my-report',
  standalone: false,
  templateUrl: './my-report.component.html',
  styleUrl: './my-report.component.scss',
    animations: [
      trigger('popupAnimation', [
        transition(':enter', [
          style({ transform: 'scale(0.5)', opacity: 0 }),
          animate('300ms ease-out', style({ transform: 'scale(1)', opacity: 1 }))
        ]),
        transition(':leave', [
          animate('200ms ease-in', style({ transform: 'scale(0.5)', opacity: 0 }))
        ])
      ]),
      trigger('rowAnimation', [
        transition(':enter', [
          style({ opacity: 0, transform: 'translateY(-10px)' }),
          animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
        ])
      ])
    ]
})
export class MyReportComponent {
  readonly displayedColumns = ['report_id', 'space_name', 'description', 'created_at'];
  dataSource = new MatTableDataSource<ReportHistoryItem>([]);
  isLoading = true;
  errorMessage = '';

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    public dialogRef: MatDialogRef<MyReportComponent>,
    private bookingService: BookingService
  ) {
    this.dataSource.filterPredicate = (report, filter) => {
      const searchableText = [
        report.report_id,
        report.space_name,
        report.description,
        report.district,
        report.street
      ].filter(Boolean).join(' ').toLowerCase();

      return searchableText.includes(filter);
    };
  }

  ngOnInit(): void {
    this.loadReports();
  }

  loadReports(): void {
    this.isLoading = true;
    this.errorMessage = '';

    this.bookingService.getAllMyHistoryReporting().subscribe({
      next: (data) => {
        this.dataSource.data = Array.isArray(data) ? data : [];
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Error loading reporting history:', error);
        this.errorMessage = 'Check your connection and try again.';
        this.isLoading = false;
      }
    });
  }

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  applyFilter(event: Event): void {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
    this.dataSource.paginator?.firstPage();
  }

  closeReportHistoryDialog(): void {
    this.dialogRef.close();
  }
}
