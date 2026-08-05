import { isPlatformBrowser } from '@angular/common';
import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

@Injectable({
  providedIn: 'root'
})
export class LanguageService {

  constructor(
    private translate: TranslateService,
    @Inject(PLATFORM_ID) private platformId: Object

  ) {
    this.translate.addLangs(['en', 'sw']);
    this.translate.setDefaultLang('en');
    this.initializeLanguage();
   }

  initializeLanguage() {
    if (isPlatformBrowser(this.platformId)) {
      const lang = localStorage.getItem('language') === 'sw' ? 'sw' : 'en';
      this.translate.use(lang);
    } else {
      this.translate.use('en');
    }
  }

  changeLanguage(language: string) {
    const supportedLanguage = language === 'sw' ? 'sw' : 'en';
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem('language', supportedLanguage);
    }
    // Reload first so a previously cached in-memory dictionary cannot leave
    // newly added keys displayed as their dotted translation paths.
    this.translate.reloadLang(supportedLanguage).subscribe({
      next: () => this.translate.use(supportedLanguage),
      error: () => this.translate.use(supportedLanguage)
    });
  }

  getCurrentLanguage(): string {
    return this.translate.currentLang || 'en';
  }

}
