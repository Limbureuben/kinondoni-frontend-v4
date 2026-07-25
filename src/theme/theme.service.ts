import { Injectable, Renderer2, RendererFactory2, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root',
})

export class ThemeService {
  private renderer: Renderer2;
  private darkThemeClass = 'dark-theme';
  private storageKey = 'darkTheme';
  private isDarkThemeSubject = new BehaviorSubject<boolean>(false);

  // Observable for components to subscribe to theme changes
  isDarkTheme$ = this.isDarkThemeSubject.asObservable();

  constructor(
    rendererFactory: RendererFactory2,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    this.renderer = rendererFactory.createRenderer(null, null);
    this.loadThemeFromStorage();
  }

  enableDarkTheme(enable: boolean): void {
    // Only manipulate DOM in browser environment
    if (isPlatformBrowser(this.platformId)) {
      if (enable) {
        this.renderer.addClass(document.body, this.darkThemeClass);
        this.renderer.addClass(document.documentElement, this.darkThemeClass);
      } else {
        this.renderer.removeClass(document.body, this.darkThemeClass);
        this.renderer.removeClass(document.documentElement, this.darkThemeClass);
      }

      this.renderer.setAttribute(
        document.documentElement,
        'data-theme',
        enable ? 'dark' : 'light'
      );
      this.renderer.setStyle(document.documentElement, 'color-scheme', enable ? 'dark' : 'light');

      // Save theme preference to localStorage
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, enable.toString());
      }
    }

    this.isDarkThemeSubject.next(enable);
  }

  getCurrentTheme(): boolean {
    return this.isDarkThemeSubject.value;
  }

  private loadThemeFromStorage(): void {
    // Only access localStorage in browser environment
    if (isPlatformBrowser(this.platformId) && typeof localStorage !== 'undefined') {
      const savedTheme = localStorage.getItem(this.storageKey);
      if (savedTheme !== null) {
        const isDark = savedTheme === 'true';
        this.enableDarkTheme(isDark);
      } else {
        const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
        this.enableDarkTheme(prefersDark);
      }
    }
  }

  toggleTheme(): void {
    const currentTheme = this.getCurrentTheme();
    this.enableDarkTheme(!currentTheme);
  }
}
