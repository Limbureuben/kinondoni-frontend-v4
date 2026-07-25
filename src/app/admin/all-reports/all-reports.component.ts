import { Component } from '@angular/core';

@Component({
  selector: 'app-all-reports',
  standalone: false,
  templateUrl: './all-reports.component.html',
  styleUrl: './all-reports.component.scss'
})
export class AllReportsComponent {
  selectedReportView: 'system' | 'ussd' = 'system';
}
