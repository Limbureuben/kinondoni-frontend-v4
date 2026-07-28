import { Component, ElementRef, ViewChild, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../service/auth.service';
import { ViewHistoryComponent } from '../view-history/view-history.component';
import { MatDialog } from '@angular/material/dialog';
import { ThemeService } from '../../../theme/theme.service';
import { Subscription } from 'rxjs';
import { LanguageService } from '../../service/language.service';

@Component({
  selector: 'app-user-home',
  standalone: false,
  templateUrl: './user-home.component.html',
  styleUrls: ['./user-home.component.scss']
})
export class UserHomeComponent implements OnInit, OnDestroy {
  showPopup = false;
  menuOpen = false;
  showHistoryPopup = false;
  isDarkTheme = false;
  currentLanguage: 'en' | 'sw' = 'en';
  private themeSubscription: Subscription = new Subscription();

  @ViewChild('chatbotContainer') chatbotContainer!: ElementRef;

  constructor(
    private router: Router,
    private authservice: AuthService,
    private dialog: MatDialog,
    private themeService: ThemeService,
    private languageService: LanguageService
  ) { }

  ngOnInit(): void {
    // Subscribe to theme changes
    this.themeSubscription = this.themeService.isDarkTheme$.subscribe(
      (isDark) => (this.isDarkTheme = isDark)
    );
    this.currentLanguage = this.languageService.getCurrentLanguage() === 'sw' ? 'sw' : 'en';

  }

  ngOnDestroy(): void {
    this.themeSubscription.unsubscribe();
  }

  // ===================== Theme & Popup =====================
  toggleTheme(): void { this.themeService.toggleTheme(); }
  changeLanguage(language: 'en' | 'sw'): void {
    this.currentLanguage = language;
    this.languageService.changeLanguage(language);
  }
  toggleMenu(): void { this.menuOpen = !this.menuOpen; }
  openPopup(): void { this.showPopup = true; }
  closePopup(): void { this.showPopup = false; }
  navigateToCreateAccount(): void {
    this.closePopup();
    this.router.navigate(['/register']);
  }

  navigateToLogin(): void {
    this.closePopup();
    this.router.navigate(['/login']);
  }

  continueAsAnonymous(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      let sessionID = localStorage.getItem('session_id');
      if (!sessionID) this.authservice.generateSessionId();
    }
    this.router.navigate(['/map-display']);
  }

  openReportHistoryDialog(): void {
    this.showHistoryPopup = true;
  }

  closeReportHistoryPopup(): void {
    this.showHistoryPopup = false;
  }

  openChat(): void {
    if (this.chatbotContainer) {
      this.chatbotContainer.nativeElement.style.display = 'block';
      if ((window as any).eapps) (window as any).eapps.init();
    }
  }

}
