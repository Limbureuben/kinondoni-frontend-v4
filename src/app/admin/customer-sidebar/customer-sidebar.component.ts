import { Component, signal } from '@angular/core';
import { AuthService } from '../../service/auth.service';

export type MenuItem = {
  icon: string;
  labelKey: string;
  route?: string;
  color?: string;
}

@Component({
  selector: 'app-customer-sidebar',
  standalone: false,
  templateUrl: './customer-sidebar.component.html',
  styleUrl: './customer-sidebar.component.scss'
})
export class CustomerSidebarComponent {
  MenuItems = signal<MenuItem[]>([
    { icon: 'dashboard', labelKey: 'ADMIN.NAV.DASHBOARD', route: 'dash', color: 'rgb(100, 100, 177)' },
    { icon: 'public', labelKey: 'ADMIN.NAV.MAP', route: 'map-common', color: 'rgb(100, 100, 177)' },
    { icon: 'park', labelKey: 'ADMIN.NAV.OPEN_SPACES', route: 'openspace', color: 'rgb(100, 100, 177)' },
    { icon: 'assessment', labelKey: 'ADMIN.NAV.REPORTS', route: 'reports', color: 'rgb(100, 100, 177)'},
    { icon: 'booking', labelKey: 'ADMIN.NAV.BOOKING', route: 'booking', color: 'rgb(100, 100, 177)' },
    { icon: 'history', labelKey: 'ADMIN.NAV.HISTORY', route: 'history', color: 'rgb(100, 100, 177)' },
    { icon: 'supervisor_account', labelKey: 'ADMIN.NAV.WARD_EXECUTIVES', route: 'manage-wardexecutive', color: 'rgb(100, 100, 177)' },
    { icon: 'location_city', labelKey: 'ADMIN.NAV.WARDS', route: 'register-wards', color: 'rgb(100, 100, 177)'},
    { icon: 'logout', labelKey: 'ADMIN.NAV.LOGOUT', color: 'rgb(100, 100, 177)' }
  ]);

  constructor(
    private authservice: AuthService
  ){}

  onLogout() {
    this.authservice.Logout();
  }
}

