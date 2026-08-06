import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { BookingService } from '../../service/booking.service';

@Component({
  selector: 'app-booking-header',
  standalone: false,
  templateUrl: './booking-header.component.html',
  styleUrl: './booking-header.component.scss'
})
export class BookingHeaderComponent implements OnInit {
  unreadCount: number = 0;
  sidebarOpen = false;

  constructor(
    private router: Router,
    private toastr: ToastrService,
    private notificationService: BookingService
  ) {}

  ngOnInit(): void {
    this.fetchUnreadCount();
  }


  NavigateToDashboard() {
    this.router.navigate(['/booking-dashboard']);
  }

  NavigateToOpenspace() {
    this.router.navigate(['/booking-map']);
  }

  NavigateToLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('role');

  this.toastr.success('Logout success', '', {
    timeOut: 1500,
    progressBar: true,
    positionClass: 'toast-top-right'
  });
  setTimeout(() => {
    this.router.navigate(['/user-home']);
  }, 1500);
}

  NavigateToCalender() {
    this.router.navigate(['/calender']);
  }

  closeSidebar() { this.sidebarOpen = false; }

  NavigateToContact() {
    this.router.navigate(['/homepage'], { fragment: 'contact' });
  }

  fetchUnreadCount(): void {
    this.notificationService.getUnreadCount().subscribe({
      next: (count) => {
        this.unreadCount = count;
      },
      error: (err) => {
        console.error('Error fetching unread count:', err);
      }
    });
  }

  openNotificationDialog() {

  }

}
