import { Component, OnInit, Inject, PLATFORM_ID } from '@angular/core';
import { CalendarOptions } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import { BookingService } from '../../service/booking.service';
import { isPlatformBrowser } from '@angular/common';

@Component({
  selector: 'app-calender',
  standalone: false,
  templateUrl: './calender.component.html',
  styleUrl: './calender.component.scss'
})
export class CalenderComponent implements OnInit {
  calendarReady = false;
  loadError = false;
  bookings: any[] = [];
  spaceOptions: string[] = [];
  selectedSpace = 'all';
  selectedStatus = 'all';
  selectedBooking: any = null;

  calendarOptions: CalendarOptions = {
    plugins: [dayGridPlugin, interactionPlugin],
    initialView: 'dayGridMonth',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: ''
    },
    events: [],
    eventClick: this.handleEventClick.bind(this),
    eventDidMount: this.handleEventTooltip.bind(this),
    dayMaxEvents: 3,
    fixedWeekCount: false,
    displayEventTime: false,
    height: 'auto'
  };

  constructor(
    private bookingService: BookingService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) this.loadBookings();
  }

  loadBookings(): void {
    this.calendarReady = false;
    this.loadError = false;

    this.bookingService.getBookedSpaces().subscribe({
      next: (bookings) => {
        this.bookings = Array.isArray(bookings) ? bookings : [];
        this.spaceOptions = Array.from(new Set(
          this.bookings.map(booking => booking.spaceName).filter(Boolean)
        )).sort((a, b) => a.localeCompare(b));
        this.applyFilters();
        this.calendarReady = true;
      },
      error: (error) => {
        console.error('Error loading booking calendar:', error);
        this.bookings = [];
        this.calendarReady = false;
        this.loadError = true;
      }
    });
  }

  applyFilters(): void {
    const filteredBookings = this.bookings.filter(booking => {
      const matchesSpace = this.selectedSpace === 'all' || booking.spaceName === this.selectedSpace;
      const matchesStatus = this.selectedStatus === 'all' || booking.status === this.selectedStatus;
      return matchesSpace && matchesStatus;
    });

    const events = filteredBookings.map(booking => {
      const isAccepted = booking.status === 'accepted';
      return {
        id: String(booking.id),
        title: booking.spaceName || 'Open space',
        start: booking.startdate,
        end: this.addOneDay(booking.enddate || booking.startdate),
        backgroundColor: isAccepted ? '#c75043' : '#d99125',
        borderColor: isAccepted ? '#a63f35' : '#b77518',
        textColor: '#ffffff',
        extendedProps: { booking }
      };
    });

    this.calendarOptions = { ...this.calendarOptions, events };
    if (this.selectedBooking && !filteredBookings.some(item => item.id === this.selectedBooking.id)) {
      this.selectedBooking = null;
    }
  }

  handleEventClick(info: any): void {
    this.selectedBooking = info.event.extendedProps.booking;
  }

  handleEventTooltip(info: any): void {
    const booking = info.event.extendedProps.booking;
    info.el.setAttribute('title', `${booking.spaceName || 'Open space'} — ${booking.status}`);
  }

  private addOneDay(value: string): string {
    if (!value) return value;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day + 1));
    return date.toISOString().split('T')[0];
  }
}
