import { animate, style, transition, trigger } from '@angular/animations';
import { AfterViewInit, Component, OnInit, ViewChild } from '@angular/core';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { MatTableDataSource } from '@angular/material/table';
import { BookingService } from '../../service/booking.service';
import Swal from 'sweetalert2';


@Component({
  selector: 'app-booking-history',
  standalone: false,
  templateUrl: './booking-history.component.html',
  styleUrl: './booking-history.component.scss',
  animations: [
      // Table Pop-up Animation
      trigger('pageAnimation', [
        transition(':enter', [
          style({ transform: 'translateY(10px)', opacity: 0 }),
          animate('180ms ease-out', style({ transform: 'translateY(0)', opacity: 1 }))
        ]),
        transition(':leave', [
          animate('130ms ease-in', style({ transform: 'translateY(6px)', opacity: 0 }))
        ])
      ]),

      // Table Row Animation
      trigger('rowAnimation', [
        transition(':enter', [
          style({ opacity: 0, transform: 'translateY(-10px)' }),
          animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
        ])
      ])
    ]
  })
export class BookingHistoryComponent implements OnInit, AfterViewInit {
  dataSource = new MatTableDataSource<any>([]);
  displayedColumns: string[] = ['space', 'schedule', 'purpose', 'status', 'actions'];
  isLoading = true;
  loadError = false;

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild(MatSort) sort!: MatSort;

  constructor(
    private bookingservice: BookingService
  ) {}


  ngOnInit(): void {
      this.loadbooking()
  }

  loadbooking(): void {
    this.isLoading = true;
    this.loadError = false;
    this.bookingservice.getAllMyHistoryBooking().subscribe({
      next: (data) => {
        this.dataSource.data = Array.isArray(data) ? data : (data?.results || []);
        this.dataSource.paginator = this.paginator;
        this.dataSource.sort = this.sort;
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Error loading booking history:', error);
        this.dataSource.data = [];
        this.loadError = true;
        this.isLoading = false;
      }
    });
  }

  ngAfterViewInit() {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();
    this.dataSource.paginator?.firstPage();
  }

  deleteBooking(bookingId: number): void {
    Swal.fire({
      title: 'Are you sure?',
      text: 'You are about to delete this booking. This action cannot be undone.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#b83e3e',
      cancelButtonColor: '#667b75',
      confirmButtonText: 'Yes, delete it!',
      cancelButtonText: 'Cancel'
    }).then((result) => {
      if (result.isConfirmed) {
        // Proceed to delete the booking
        this.bookingservice.deleteMyBooking(bookingId).subscribe({
          next: () => {
            Swal.fire('Deleted!', 'The booking has been deleted.', 'success');
            this.loadbooking(); // reload your bookings if needed
          },
          error: (err) => {
            Swal.fire('Failed', err.error.error || 'Could not delete booking.', 'error');
          }
        });
      }
    });
  }


}
