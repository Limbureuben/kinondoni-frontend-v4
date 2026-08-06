import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { ThemeService } from '../theme/theme.service';
import { LanguageService } from './service/language.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  standalone: false,
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  title = 'test';

  constructor(
    private router: Router,
    private themeService: ThemeService,
    private languageService: LanguageService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    this.themeService.enableDarkTheme(this.themeService.getCurrentTheme());
    // Initialize translations globally so direct visits and browser refreshes
    // use the language selected on the landing page.
    this.languageService.initializeLanguage();

    this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe((event: NavigationEnd) => {
        localStorage.setItem('lastRoute', event.urlAfterRedirects);
      });

    const token = localStorage.getItem('token');
    const lastRoute = localStorage.getItem('lastRoute');
    const isRootPage = window.location.pathname === '/';

    if (token && lastRoute && isRootPage) {
      this.router.navigateByUrl(lastRoute);
    } else if (isRootPage) {
      this.router.navigate(['/user-home']);
    }
  }
}
