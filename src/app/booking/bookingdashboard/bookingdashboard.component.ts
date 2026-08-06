import { animate, query, stagger, style, transition, trigger } from '@angular/animations';
import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BookingService } from '../../service/booking.service';

@Component({
  selector: 'app-bookingdashboard',
  standalone: false,
  templateUrl: './bookingdashboard.component.html',
  styleUrl: './bookingdashboard.component.scss',
  animations: [
    trigger('cardStagger', [
      transition(':enter', [
        query('.dashboard-card', [
          style({ opacity: 0, transform: 'translateY(20px)' }),
          stagger(100, [
            animate('500ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))
          ])
        ], { optional: true })
      ])
    ])
  ]
})
export class BookingdashboardComponent implements OnInit {

    bookingStats = { total: 0, accepted: 0, pending: 0 };
    bookings: any[] = [];
    displayedColumns: string[] = ['username', 'startdate', 'enddate', 'purpose', 'status'];

    constructor(
      private toastr: ToastrService,
      private mybooking: BookingService,
      private router: Router
    ) {}

    ngOnInit(): void {
      this.loadmyBooking();
    }

    loadmyBooking(): void {
      this.mybooking.getAllMyBookings().subscribe({
        next: (data) => {
          const userBookings = Array.isArray(data) ? data : (data?.results || []);
          this.bookingStats = {
            total: userBookings.length,
            accepted: this.countByStatus(userBookings, 'accepted'),
            pending: this.countByStatus(userBookings, 'pending')
          };
          this.bookings = userBookings.slice(0, 3);
        },
        error: (error) => {
          console.error('Error loading bookings:', error);
          this.bookings = [];
          this.bookingStats = { total: 0, accepted: 0, pending: 0 };
          this.toastr.error('Could not load your booking summary.', 'Dashboard unavailable');
        }
      });
    }

    private countByStatus(bookings: any[], status: string): number {
      return bookings.filter(
        booking => String(booking?.status || '').trim().toLowerCase() === status
      ).length;
    }

    deleteBooking(id: any) {

    }

    openHistory() {
      this.router.navigate(['/my-bookings']);
    }
}
