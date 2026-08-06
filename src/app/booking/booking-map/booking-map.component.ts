import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, PLATFORM_ID, Inject } from '@angular/core';
import { Map, MapStyle } from '@maptiler/sdk';
import { isPlatformBrowser } from '@angular/common';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
import { OpenspaceService } from '../../service/openspace.service';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../service/auth.service';
import { Marker, Popup } from '@maptiler/sdk';
import { BookingService } from '../../service/booking.service';

const config: any = {}; // Store map API key config

@Component({
  selector: 'app-booking-map',
  standalone: false,
  templateUrl: './booking-map.component.html',
  styleUrls: ['./booking-map.component.scss']
})
export class BookingMapComponent implements OnInit, AfterViewInit, OnDestroy {
  map: Map | undefined;
  searchQuery = '';
  suggestions: any[] = [];
  selectedSpace: any = null;
  openSpaces: any[] = [];
  submitting = false;
  readonly minimumStartDate = (() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + 4);
    return date;
  })();
  currentMapStyle = 'streets';
  private spaceMarkers = new globalThis.Map<string, Marker>();
  private activePopup?: Popup;
  private layerHandlers = new globalThis.Map<string, {
    click: () => void;
    mouseenter: () => void;
    mouseleave: () => void;
  }>();
  private readonly restoreSpacesAfterStyleChange = (): void => {
    if (this.openSpaces.length) this.addMarkersToMap(true);
  };

  districts: string[] = [
    'Bunju', 'Hananasif', 'Kawe', 'Kigogo', 'Kijitonyama', 'Kinondoni',
    'Kunduchi', 'Mabwepande', 'Magomeni', 'Makongo', 'Makumbusho',
    'Mbezi juu', 'Mbweni', 'Mikocheni', 'Msasani', 'Mwananyamala',
    'Mzimuni', 'Ndugumbi', 'Tandale', 'Wazo'
  ];

  @ViewChild('map') private mapContainer!: ElementRef<HTMLElement>;

  reportForm: FormGroup;
  private loggedInUsername = '';

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private openSpaceService: OpenspaceService,
    private fb: FormBuilder,
    private toastr: ToastrService,
    private authservice: AuthService,
    private bookingService: BookingService
  ) {
    this.reportForm = this.fb.group({
      username: ['', [Validators.required, Validators.minLength(2)]],
      contact: ['', [Validators.required, Validators.pattern(/^[+0-9][0-9\s-]{8,15}$/)]],
      startdate: ['', Validators.required],
      enddate: ['', Validators.required],
      district: ['', Validators.required],
      purpose: ['', [Validators.required, Validators.minLength(10)]]
    }, { validators: this.dateRangeValidator });
  }

  get endDateMin(): Date {
    const selectedStartDate = this.reportForm.get('startdate')?.value;
    if (!selectedStartDate) return this.minimumStartDate;

    const minimumEndDate = new Date(selectedStartDate);
    minimumEndDate.setHours(0, 0, 0, 0);
    minimumEndDate.setDate(minimumEndDate.getDate() + 1);
    return minimumEndDate;
  }

  private dateRangeValidator(control: AbstractControl): ValidationErrors | null {
    const startDate = control.get('startdate')?.value;
    const endDate = control.get('enddate')?.value;
    if (!startDate || !endDate) return null;
    return new Date(endDate).getTime() <= new Date(startDate).getTime() ? { dateRange: true } : null;
  }

  ngOnInit(): void {
    config.apiKey = '9rtSKNwbDOYAoeEEeW9B';
    this.prefillLoggedInUser();
  }

  private prefillLoggedInUser(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    try {
      const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
      this.setLoggedInUsername(storedUser?.username);
    } catch {
      // Fall back to the authenticated profile endpoint below.
    }

    this.authservice.getProfile().subscribe({
      next: (profile) => this.setLoggedInUsername(profile?.username),
      error: () => undefined
    });
  }

  private setLoggedInUsername(username: unknown): void {
    if (typeof username !== 'string' || !username.trim()) return;
    this.loggedInUsername = username.trim();
    this.reportForm.patchValue({ username: this.loggedInUsername });
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.initializeMap();
      this.fetchOpenSpaces();
      document.getElementById('closeFormBtn')?.addEventListener('click', () => this.closeForm());
    }
  }

  initializeMap(): void {
    this.map = new Map({
      container: this.mapContainer.nativeElement,
      style: `https://api.maptiler.com/maps/streets/style.json?key=${config.apiKey}`,
      center: [39.230099, -6.774133],
      zoom: 14
    });
    this.map.on('style.load', this.restoreSpacesAfterStyleChange);
  }

  fetchOpenSpaces(): void {
    this.openSpaceService.getAllOpenSpacesUser().subscribe(
      (data) => {
        this.openSpaces = data;
        this.addMarkersToMap();
      },
      (error) => console.error('Error fetching open spaces:', error)
    );
  }

  addMarkersToMap(styleLoadConfirmed = false): void {
    if (!this.map) return;

    const renderSpaces = () => {
      this.openSpaces.forEach(space => {
        const markerId = String(space.id);
        const isAvailable = space.status === 'available';
        let spaceMarker = this.spaceMarkers.get(markerId);
        if (!spaceMarker) {
          const markerElement = this.createSpaceMarker(space);
          spaceMarker = new Marker({ element: markerElement, anchor: 'bottom' })
            .setLngLat([space.longitude, space.latitude])
            .addTo(this.map!);
          this.spaceMarkers.set(markerId, spaceMarker);
        }

        const markerElement = spaceMarker.getElement();
        markerElement.classList.toggle('available', isAvailable);
        markerElement.classList.toggle('unavailable', !isAvailable);
        markerElement.setAttribute(
          'aria-label',
          `${space.name || 'Open space'} - ${space.status || 'status unknown'}`
        );

        const coordinates = this.getBoundaryCoordinates(space.boundary);
        if (!coordinates) return;

        const sourceId = `booking-space-${space.id}`;
        const polygonGeoJSON: GeoJSON.Feature<GeoJSON.Polygon> = {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates },
          properties: {
            id: space.id,
            name: space.name,
            status: space.status,
            shapeType: space.shapeType
          }
        };

        if (!this.map!.getSource(sourceId)) {
          const isSatellite = this.currentMapStyle === 'hybrid';
          this.map!.addSource(sourceId, { type: 'geojson', data: polygonGeoJSON });
          this.map!.addLayer({
            id: sourceId,
            type: 'fill',
            source: sourceId,
            paint: {
              'fill-color': isAvailable ? '#0b7a5b' : '#c75043',
              'fill-opacity': isSatellite ? 0.58 : 0.42
            }
          });
          this.map!.addLayer({
            id: `${sourceId}-border`,
            type: 'line',
            source: sourceId,
            paint: {
              'line-color': isSatellite ? '#ffffff' : (isAvailable ? '#07543f' : '#91372e'),
              'line-width': isSatellite ? 3 : 2
            }
          });
        } else {
          (this.map!.getSource(sourceId) as any).setData(polygonGeoJSON);
        }

        if (this.map!.getLayer(sourceId)) {
          this.map!.setPaintProperty(sourceId, 'fill-color', isAvailable ? '#0b7a5b' : '#c75043');
          this.map!.setPaintProperty(
            sourceId,
            'fill-opacity',
            this.currentMapStyle === 'hybrid' ? 0.58 : 0.42
          );
        }
        if (this.map!.getLayer(`${sourceId}-border`)) {
          this.map!.setPaintProperty(
            `${sourceId}-border`,
            'line-color',
            this.currentMapStyle === 'hybrid' ? '#ffffff' : (isAvailable ? '#07543f' : '#91372e')
          );
        }

        const previousHandlers = this.layerHandlers.get(sourceId);
        if (previousHandlers) {
          this.map!.off('click', sourceId, previousHandlers.click);
          this.map!.off('mouseenter', sourceId, previousHandlers.mouseenter);
          this.map!.off('mouseleave', sourceId, previousHandlers.mouseleave);
        }

        const handlers = {
          click: () => this.selectSpace(space),
          mouseenter: () => { this.map!.getCanvas().style.cursor = 'pointer'; },
          mouseleave: () => { this.map!.getCanvas().style.cursor = ''; }
        };
        this.map!.on('click', sourceId, handlers.click);
        this.map!.on('mouseenter', sourceId, handlers.mouseenter);
        this.map!.on('mouseleave', sourceId, handlers.mouseleave);
        this.layerHandlers.set(sourceId, handlers);
      });
    };

    if (styleLoadConfirmed || (this.map as any).isStyleLoaded?.()) {
      renderSpaces();
    } else {
      this.map.once('style.load', () => this.addMarkersToMap(true));
    }
  }

  private getBoundaryCoordinates(rawBoundary: unknown): number[][][] | null {
    let boundary: any = rawBoundary;

    try {
      if (typeof boundary === 'string') boundary = JSON.parse(boundary);
      if (typeof boundary === 'string') boundary = JSON.parse(boundary);
    } catch {
      return null;
    }

    if (
      boundary?.type !== 'Polygon' ||
      !Array.isArray(boundary.coordinates?.[0]) ||
      boundary.coordinates[0].length < 4
    ) {
      return null;
    }

    return boundary.coordinates;
  }

  private createSpaceMarker(space: any): HTMLElement {
    const isAvailable = space.status === 'available';
    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = `booking-space-marker ${isAvailable ? 'available' : 'unavailable'}`;
    marker.setAttribute('aria-label', `${space.name || 'Open space'} — ${space.status || 'status unknown'}`);
    marker.innerHTML = `
      <svg viewBox="0 0 48 58" aria-hidden="true">
        <path class="marker-pin" d="M24 1.5C12.4 1.5 3 10.9 3 22.5c0 15.4 21 33.8 21 33.8s21-18.4 21-33.8C45 10.9 35.6 1.5 24 1.5Z"/>
        <circle class="marker-center" cx="24" cy="22.5" r="10"/>
        <path class="marker-symbol" d="M18 21.5h12v3H18zm4-6h4v15h-4z"/>
      </svg>`;
    marker.addEventListener('click', (event) => {
      event.stopPropagation();
      const latestSpace = this.openSpaces.find(item => String(item.id) === String(space.id)) || space;
      this.selectSpace(latestSpace);
    });
    return marker;
  }

  private selectSpace(space: any): void {
    if (!this.map) return;

    this.activePopup?.remove();
    this.activePopup = new Popup({ offset: 24 })
      .setLngLat([space.longitude, space.latitude])
      .setHTML(`<div><h3>${space.name}</h3><p>Status: ${space.status}</p></div>`)
      .addTo(this.map);

    space.status === 'available'
      ? this.openBookingForm(space)
      : this.toastr.warning('This space is currently booked.', 'Not Available');
  }

  openBookingForm(space: any) {
    this.selectedSpace = space;
    this.reportForm.patchValue({ district: space.district || '' });
    const formContainer = document.getElementById('detailsForm') as HTMLElement;
    const locationName = document.getElementById('location-name') as HTMLElement;
    if (locationName) locationName.textContent = space.name;
    if (formContainer) {
      formContainer.style.display = 'flex';
      setTimeout(() => formContainer.classList.add('open'), 20);
    }
  }

  closeForm() {
    const formContainer = document.getElementById('detailsForm') as HTMLElement;
    if (formContainer) {
      formContainer.classList.add('closing');
      setTimeout(() => {
        formContainer.classList.remove('open', 'closing');
        formContainer.style.display = 'none';
      }, 300);
    }
  }

  submitBook(): void {
    if (this.submitting) return;

    if (!this.reportForm.valid || !this.selectedSpace) {
      this.reportForm.markAllAsTouched();
      this.toastr.warning('Please complete all required booking details.', 'Check the form');
      return;
    }

    this.submitting = true;
    this.sendBookingRequest(this.selectedSpace);
  }

  private sendBookingRequest(space: any): void {
    const { username, contact, startdate, enddate, district, purpose } = this.reportForm.value;
    const formData = new FormData();
    formData.append('username', username);
    formData.append('contact', contact);
    formData.append('startdate', this.formatDateForApi(startdate));
    formData.append('enddate', this.formatDateForApi(enddate));
    formData.append('district', district);
    formData.append('purpose', purpose);
    formData.append('location', space.name || space.address || '');
    if (space.latitude) formData.append('latitude', space.latitude.toString());
    if (space.longitude) formData.append('longitude', space.longitude.toString());
    formData.append('space_id', space.id.toString());

    this.bookingService.bookOpenSpace(formData).subscribe({
      next: (booking) => {
        this.submitting = false;
        this.markSpaceUnavailable(space);
        if (booking?.already_submitted) {
          this.toastr.info(
            'Your booking request for this space was already submitted.',
            'Booking already received'
          );
        } else {
          this.toastr.success(
            'Your booking request was submitted successfully.',
            'Booking successful'
          );
        }
        this.reportForm.reset({ username: this.loggedInUsername });
        this.closeForm();
        this.selectedSpace = null;
      },
      error: (err) => {
        console.error('Booking error:', err);
        this.submitting = false;
        const message = this.extractBookingError(err);
        if (err?.status === 409 || message.toLowerCase().includes('unavailable')) {
          this.markSpaceUnavailable(space);
          this.closeForm();
          this.selectedSpace = null;
        }
        this.toastr.error(message, 'Booking not completed');
      }
    });
  }

  private extractBookingError(error: any): string {
    const payload = error?.error;
    if (typeof payload === 'string' && payload.trim()) return payload;

    const preferredKeys = ['space', 'startdate', 'enddate', 'contact', 'purpose', 'detail', 'non_field_errors'];
    for (const key of preferredKeys) {
      const value = payload?.[key];
      if (Array.isArray(value) && value.length) return String(value[0]);
      if (typeof value === 'string' && value.trim()) return value;
    }

    return 'The booking request could not be completed. Please check the details and try again.';
  }

  private markSpaceUnavailable(space: any): void {
    space.status = 'unavailable';
    this.activePopup?.remove();
    this.activePopup = undefined;

    const marker = this.spaceMarkers.get(String(space.id));
    const markerElement = marker?.getElement();
    if (markerElement) {
      markerElement.classList.remove('available');
      markerElement.classList.add('unavailable');
      markerElement.setAttribute('aria-label', `${space.name || 'Open space'} - unavailable`);
    }

    const sourceId = `booking-space-${space.id}`;
    if (this.map?.getLayer(sourceId)) {
      this.map.setPaintProperty(sourceId, 'fill-color', '#c75043');
    }
    if (this.map?.getLayer(`${sourceId}-border`)) {
      this.map.setPaintProperty(
        `${sourceId}-border`,
        'line-color',
        this.currentMapStyle === 'hybrid' ? '#ffffff' : '#91372e'
      );
    }
  }

  private formatDateForApi(value: Date | string): string {
    const date = new Date(value);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  ngOnDestroy() {
    this.activePopup?.remove();
    this.spaceMarkers.forEach(marker => marker.remove());
    this.spaceMarkers.clear();
    this.map?.off('style.load', this.restoreSpacesAfterStyleChange);
    this.map?.remove();
  }

  fetchSuggestions() {
    if (!this.searchQuery) {
      this.suggestions = [];
      return;
    }

    fetch(`https://api.maptiler.com/geocoding/${this.searchQuery}.json?key=${config.apiKey}&country=TZ`)
      .then(res => res.json())
      .then(data => {
        this.suggestions = data.features.map((feature: any) => ({
          name: feature.place_name,
          center: feature.center
        }));
      })
      .catch(err => console.error("Suggestion fetch error:", err));
  }

  searchLocation() {
    if (!this.searchQuery) return;
    fetch(`https://api.maptiler.com/geocoding/${this.searchQuery}.json?key=${config.apiKey}&country=TZ`)
      .then(res => res.json())
      .then(data => {
        if (data.features.length > 0) {
          const { center } = data.features[0];
          this.map?.flyTo({ center, zoom: 14 });
        }
      })
      .catch(err => console.error("Search error:", err));
  }

  selectSuggestion(suggestion: any) {
    this.searchQuery = suggestion.name;
    this.map?.flyTo({ center: suggestion.center, zoom: 14 });
    this.suggestions = [];
  }

  changeMapStyle(styleName: string): void {
    if (!this.map || styleName === this.currentMapStyle) return;

    this.currentMapStyle = styleName;
    const styleUrl = `https://api.maptiler.com/maps/${styleName}/style.json?key=${config.apiKey}`;
    this.map.setStyle(styleUrl);
  }
}



































// export class BookingMapComponent implements OnInit, AfterViewInit, OnDestroy {
//   map: Map | undefined;
//   searchQuery = '';
//   suggestions: any[] = [];
//   selectedSpace: any = null;
//   openSpaces: any[] = [];
//   submitting = false;
//   districts: string[] = [
//     'Bunju', 'Hananasif', 'Kawe','Kigogo', 'Kijitonyama', 'Kinondoni',
//     'Kunduchi', 'Mabwepande', 'Magomeni', 'Makongo', 'Makumbusho',
//     'Mbezi juu', 'Mbweni', 'Mikocheni', 'Msasani', 'Mwananyamala',
//     'Mzimuni', 'Ndugumbi', 'Tandale', 'Wazo'
//   ];

//   @ViewChild('map') private mapContainer!: ElementRef<HTMLElement>;

//   reportForm: FormGroup;

//   selectedFile: File | null = null;
//   selectedFileName: string = '';
//   pdfBlob: Blob | null = null;
//   pdfUrl: any = null;
//   showPreview: boolean = false;


//   constructor(
//     @Inject(PLATFORM_ID) private platformId: Object,
//     private openSpaceService: OpenspaceService,
//     private fb: FormBuilder,
//     private toastr: ToastrService,
//     private authservice: AuthService,
//     private bookingService: BookingService
//   ) {
//     this.reportForm = this.fb.group({
//       username: ['', Validators.required],
//       contact: ['', Validators.required],
//       startdate: ['', Validators.required],
//       enddate: ['', Validators.required],
//       district: ['', Validators.required],
//       duration: ['', Validators.required],
//       purpose: ['', Validators.required],
//       pdfFile: [null]
//     });
//   }

//   ngOnInit(): void {
//     config.apiKey = '9rtSKNwbDOYAoeEEeW9B';
//   }

//   ngAfterViewInit() {
//     if (isPlatformBrowser(this.platformId)) {
//       this.initializeMap();
//       this.fetchOpenSpaces();

//       document.getElementById('closeFormBtn')?.addEventListener('click', () => {
//         this.closeForm();
//       });
//     }
//   }

//   initializeMap(): void {
//     this.map = new Map({
//       container: this.mapContainer.nativeElement,
//       style: `https://api.maptiler.com/maps/streets/style.json?key=${config.apiKey}`,
//       center: [39.230099, -6.774133],
//       zoom: 14
//     });
//   }

//   fetchOpenSpaces(): void {
//     this.openSpaceService.getAllOpenSpacesUser().subscribe(
//       (data) => {
//         this.openSpaces = data;
//         this.addMarkersToMap();
//       },
//       (error) => {
//         console.error('Error fetching open spaces:', error);
//       }
//     );
//   }



//   addMarkersToMap(): void {
//   if (!this.map) return;

//   this.map.on('load', () => {
//     this.openSpaces.forEach(space => {
//       const size = 0.00025;

//       const coordinates = [
//         [
//           [space.longitude - size, space.latitude - size],
//           [space.longitude + size, space.latitude - size],
//           [space.longitude + size, space.latitude + size],
//           [space.longitude - size, space.latitude + size],
//           [space.longitude - size, space.latitude - size]
//         ]
//       ];

//       const polygonGeoJSON: GeoJSON.Feature<GeoJSON.Polygon> = {
//         type: 'Feature',
//         geometry: {
//           type: 'Polygon',
//           coordinates: coordinates
//         },
//         properties: {
//           name: space.name,
//           latitude: space.latitude,
//           longitude: space.longitude,
//           status: space.status
//         }
//       };

//       const sourceId = `space-${space.name}-${space.latitude}`;

//       if (!this.map!.getSource(sourceId)) {
//         this.map!.addSource(sourceId, {
//           type: 'geojson',
//           data: polygonGeoJSON
//         });

//         this.map!.addLayer({
//           id: sourceId,
//           type: 'fill',
//           source: sourceId,
//           paint: {
//             'fill-color': space.status === 'available' ? '#00cc00' : '#cc0000',
//             'fill-opacity': 0.5
//           }
//         });

//         this.map!.addLayer({
//           id: `${sourceId}-border`,
//           type: 'line',
//           source: sourceId,
//           paint: {
//             'line-color': '#000',
//             'line-width': 1
//           }
//         });

//         // Popup on click
//         this.map!.on('click', sourceId, () => {
//           new Popup({ offset: 10 })
//             .setLngLat([space.longitude, space.latitude])
//             .setHTML(`
//               <div>
//                 <h3>${space.name}</h3>
//                 <p>Location: (${space.latitude}, ${space.longitude})</p>
//                 <p>Status: ${space.status === 'available' ? ' Available' : ' Booked'}</p>
//               </div>
//             `)
//             .addTo(this.map!);

//           if (space.status === 'available') {
//             this.openBookingForm(space);
//           } else {
//             this.toastr.warning('This space is currently booked.', 'Not Available');
//           }
//         });

//         // Cursor change
//         this.map!.on('mouseenter', sourceId, () => {
//           this.map!.getCanvas().style.cursor = 'pointer';
//         });

//         this.map!.on('mouseleave', sourceId, () => {
//           this.map!.getCanvas().style.cursor = '';
//         });
//       }
//     });
//   });
// }

//   openBookingForm(space: any) {
//     this.selectedSpace = space;

//     const formContainer = document.getElementById('detailsForm') as HTMLElement;
//     const locationName = document.getElementById('location-name') as HTMLElement;

//     if (locationName) locationName.textContent = space.name;

//     if (formContainer) {
//       formContainer.style.display = 'flex';
//       setTimeout(() => formContainer.classList.add('open'), 20);
//     }
//   }

//   closeForm() {
//     const formContainer = document.getElementById('detailsForm') as HTMLElement;
//     if (formContainer) {
//       formContainer.classList.add('closing');
//       setTimeout(() => {
//         formContainer.classList.remove('open', 'closing');
//         formContainer.style.display = 'none';
//       }, 300);
//     }
//     // Also reset preview state when closing form
//     this.closePreview();
//   }

//   triggerFileInput() {
//     document.getElementById('file-upload')?.click();
//   }

//   onFileSelected(event: any) {
//     const file: File = event.target.files[0];
//     if (file) {
//       this.selectedFile = file;
//       this.selectedFileName = file.name;
//     }
//   }

//   submitBook() {
//     if (this.reportForm.invalid || !this.selectedSpace) {
//       this.toastr.warning('Please fill all fields and select a space.');
//       return;
//     }

//     if (!this.pdfBlob) {
//       this.toastr.warning('Please preview the PDF before submitting.');
//       return;
//     }

//     this.submitting = true;

//     const formData = new FormData();
//     formData.append('space_id', this.selectedSpace.id.toString());
//     formData.append('username', this.reportForm.value.username);
//     formData.append('contact', this.reportForm.value.contact);

//     const dateObj = new Date(this.reportForm.value.date);
//     const formattedDate = dateObj.toISOString().split('T')[0]; // Format: yyyy-mm-dd
//     formData.append('startdate', formattedDate);
//     formData.append('enddate', formattedDate);
//     formData.append('duration', this.reportForm.value.duration);
//     formData.append('purpose', this.reportForm.value.purpose);
//     formData.append('district', this.reportForm.value.district);

//     const fileToAttach = this.pdfBlob || this.selectedFile;
//     if (fileToAttach) {
//       const fileName = this.pdfBlob ? 'booking-details.pdf' : this.selectedFileName || 'uploaded-file.pdf';
//       formData.append('file', fileToAttach, fileName);
//     }

//     this.bookingService.bookOpenSpace(formData).subscribe({
//       next: () => {
//         this.toastr.success('Booking successful!', 'Success');
//         this.reportForm.reset();
//         this.selectedFile = null;
//         this.selectedFileName = '';
//         this.pdfBlob = null;
//         this.pdfUrl = null;
//         this.showPreview = false;
//         this.closeForm();
//         this.submitting = false;
//         this.fetchOpenSpaces();
//       },
//       error: (err) => {
//         console.error(err);
//         this.toastr.error('Booking failed', 'Error');
//         this.submitting = false;
//       }
//     });
//   }


//   fetchSuggestions() {
//     if (!this.searchQuery) {
//       this.suggestions = [];
//       return;
//     }

//     fetch(`https://api.maptiler.com/geocoding/${this.searchQuery}.json?key=${config.apiKey}&country=TZ`)
//       .then(res => res.json())
//       .then(data => {
//         this.suggestions = data.features.map((feature: any) => ({
//           name: feature.place_name,
//           center: feature.center
//         }));
//       })
//       .catch(err => console.error("Suggestion fetch error:", err));
//   }

//   searchLocation() {
//     if (!this.searchQuery) return;

//     fetch(`https://api.maptiler.com/geocoding/${this.searchQuery}.json?key=${config.apiKey}&country=TZ`)
//       .then(res => res.json())
//       .then(data => {
//         if (data.features.length > 0) {
//           const { center } = data.features[0];
//           this.map?.flyTo({ center, zoom: 14 });
//         }
//       })
//       .catch(err => console.error("Search error:", err));
//   }

//   downloadPDF() {
//     if (this.reportForm.invalid) {
//       this.toastr.warning('Please fill all form fields before downloading the PDF.');
//       return;
//     }

//     const doc = new jsPDF();
//     const leftColX = 20;
//     const rightColX = 80;
//     let currentY = 30;

//     const username = this.reportForm.get('username')?.value;
//     const contact = this.reportForm.get('contact')?.value;
//     const startdate = this.reportForm.get('date')?.value;
//     const district = this.reportForm.get('district')?.value;
//     const enddate = this.reportForm.get('duration')?.value;
//     const purpose = this.reportForm.get('purpose')?.value;

//     const formattedDate = new Date(startdate).toLocaleDateString();
//     const sendingDate = new Date().toLocaleDateString();

//     // Title
//     doc.setFontSize(16);
//     doc.setFont("helvetica", "bold");
//     doc.text("KINONDONI OPENSPACE MANAGEMENT MUNICIPAL", 105, 15, { align: "center" });

//     // Divider
//     doc.setDrawColor(0);
//     doc.line(20, 20, 190, 20);

//     // Booking Flow (Two-sided)
//     doc.setFontSize(12);
//     doc.setFont("helvetica", "bold");
//     doc.text("FROM:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(`${username }`, rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("THROUGH:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text("Ward Executive Officer", rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("TO:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text("Kinondoni Municipal Staff", rightColX, currentY);
//     currentY += 15;

//     // Booking Details
//     doc.setFont("helvetica", "bold");
//     doc.text("USERNAME:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(username, rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("CONTACT:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(contact, rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("WARD:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(district, rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("BOOKING DATE:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(formattedDate, rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("DURATION:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(enddate, rightColX, currentY);
//     currentY += 8;

//     doc.setFont("helvetica", "bold");
//     doc.text("PURPOSE:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(purpose, rightColX, currentY);
//     currentY += 15;

//     // Sending Date
//     doc.setFont("helvetica", "bold");
//     doc.text("SENDING DATE:", leftColX, currentY);
//     doc.setFont("helvetica", "normal");
//     doc.text(sendingDate, rightColX, currentY);
//     currentY += 15;

//     // Signature
//     doc.setFont("helvetica", "bold");
//     doc.text("USER SIGNATURE:", leftColX, currentY);
//     doc.setFont("helvetica", "italic");
//     doc.text(username, rightColX, currentY);
//     currentY += 15;

//     // Footer
//     doc.setDrawColor(150);
//     doc.line(20, 280, 190, 280);
//     doc.setFontSize(10);
//     doc.setTextColor(100);
//     doc.setFont("helvetica", "normal");
//     doc.text("Managed by Kinondoni Municipal Council – Digital Booking System", 105, 285, { align: "center" });

//     // Create PDF Blob for uploading
//     this.pdfBlob = doc.output('blob');

//     // Trigger download
//     doc.save('booking-details.pdf');

//     this.toastr.success('PDF downloaded successfully.');
//   }



//   closePreview() {
//     this.showPreview = false;
//     if (this.pdfUrl) {
//       URL.revokeObjectURL(this.pdfUrl);
//       this.pdfUrl = null;
//     }
//     this.pdfBlob = null;
//   }

//   ngOnDestroy() {
//     if (this.pdfUrl) {
//       URL.revokeObjectURL(this.pdfUrl);
//     }
//   }

//     selectSuggestion(suggestion: any) {
//     this.searchQuery = suggestion.name;
//     this.map?.flyTo({ center: suggestion.center, zoom: 14 });
//     this.suggestions = [];
//   }

//     changeMapStyle(styleName: string) {
//     const styleUrl = `https://api.maptiler.com/maps/${styleName}/style.json?key=${config.apiKey}`;
//     this.map?.setStyle(styleUrl);
//   }

// }
