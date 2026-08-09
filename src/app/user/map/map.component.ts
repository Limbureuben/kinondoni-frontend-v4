import { Component, OnInit, ViewChild, ElementRef, AfterViewInit, OnDestroy, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Map, config, Marker, Popup } from '@maptiler/sdk';
import '@maptiler/sdk/dist/maptiler-sdk.css';
import { OpenspaceService } from '../../service/openspace.service';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { response } from 'express';
import { switchMap } from 'rxjs/operators';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../service/auth.service';
import { MatDialog } from '@angular/material/dialog';
import Swal from 'sweetalert2';
import { Feature, Polygon } from 'geojson';



@Component({
  selector: 'app-map',
  standalone: false,
  templateUrl: './map.component.html',
  styleUrls: ['./map.component.scss']
})
export class MapComponent implements OnInit, AfterViewInit, OnDestroy {
  map: Map | undefined;
  searchQuery: string = '';
  suggestions: any[] = [];
  locationName: string = '';
  selectedSpace: any = null;
  openSpaces: any[] = [];
  currentMapStyle = 'streets';
  emailWarning: boolean = false;
  showConfirmationModal = false;
  private mapStyleReady = false;
  private resizeObserver?: ResizeObserver;
  private openSpaceMarkers = new globalThis.Map<string, Marker>();
  private layerHandlers = new globalThis.Map<string, {
    click: (event: any) => void;
    mouseenter: () => void;
    mouseleave: () => void;
  }>();
  private readonly restoreOpenSpacesAfterStyleChange = (): void => {
    // isStyleLoaded() can remain false when a basemap sprite is unavailable,
    // even though style.load has fired and custom layers can safely be added.
    this.mapStyleReady = true;
    if (this.openSpaces.length) this.addMarkersToMap();
  };


  message: string = '';

  reportForm: FormGroup;
  selectedFile: File | null = null;
  selectedFileName: string = '';
  submitting = false;
  success = false;
  errorMessage = '';
  reportId: string = '';

  @ViewChild('map') private mapContainer!: ElementRef<HTMLElement>;

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private openSpaceService: OpenspaceService,
    private fb: FormBuilder,
    private toastr: ToastrService,
    private authservice: AuthService,
) {
  this.reportForm = this.fb.group({
    description: ['', [Validators.required, Validators.minLength(20)]],
    email: ['', [Validators.email]],
  });
}


  ngOnInit(): void {
    config.apiKey = '9rtSKNwbDOYAoeEEeW9B';

    this.reportForm.valueChanges.subscribe(() => {
      const email = this.reportForm.get('email')?.value;
      this.emailWarning = !email; // Show warning if email is empty
    });
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.initializeMap();
      this.fetchOpenSpaces();

      // Add event listener to close form button
      document.getElementById('closeFormBtn')?.addEventListener('click', () => {
        this.closeForm();
      });
    }
  }

  initializeMap(): void {
    this.map = new Map({
      container: this.mapContainer.nativeElement,
      style: 'https://api.maptiler.com/maps/streets/style.json?key=9rtSKNwbDOYAoeEEeW9B',
      center: [39.230099, -6.774133],
      zoom: 14
    });

    this.resizeObserver = new ResizeObserver(() => this.map?.resize());
    this.resizeObserver.observe(this.mapContainer.nativeElement);
    requestAnimationFrame(() => this.map?.resize());

    // Base-map style changes remove custom sources and layers. Keep one
    // permanent listener so every style reload restores all open-space shapes.
    this.map.on('style.load', this.restoreOpenSpacesAfterStyleChange);
  }

  fetchOpenSpaces(): void {
    this.openSpaceService.getAllOpenSpacesUser().subscribe(
      (data) => {
        this.openSpaces = data;
        this.addMarkersToMap();
      },
      (error) => {
        console.error('Error fetching open spaces:', error);
      }
    );
  }

addMarkersToMap(): void {
  if (!this.map || !this.mapStyleReady) return;

  const renderSpaces = () => {
    this.openSpaces.forEach(space => {
          const coordinates = this.getBoundaryCoordinates(space);

          const polygonGeoJSON: GeoJSON.Feature<GeoJSON.Polygon> = {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: coordinates
            },
            properties: {
              name: space.name,
              latitude: space.latitude,
              longitude: space.longitude,
              street: space.street,
              spaceId: space.id,
              shapeType: space.shapeType,
              area: space.area
            }
          };

          const sourceId = `space-${space.id}`;
          const isSatellite = this.currentMapStyle === 'hybrid';

          // Add polygon source/layers
          if (!this.map?.getSource(sourceId)) {
            this.map?.addSource(sourceId, {
              type: 'geojson',
              data: polygonGeoJSON
            });

            this.map?.addLayer({
              id: sourceId,
              type: 'fill',
              source: sourceId,
              paint: {
                'fill-color': '#0b7a5b',
                'fill-opacity': isSatellite ? 0.58 : 0.42
              }
            });

            this.map?.addLayer({
              id: `${sourceId}-border`,
              type: 'line',
              source: sourceId,
              paint: {
                'line-color': isSatellite ? '#d7ffef' : '#07543f',
                'line-width': isSatellite ? 3 : 2
              }
            });
          }

          // DOM markers are independent from the base-map style, so they remain
          // visible when switching between street, satellite, topo, and basic maps.
          const markerId = String(space.id);
          if (!this.openSpaceMarkers.has(markerId)) {
            const markerElement = this.createOpenSpaceMarker(space);
            const marker = new Marker({ element: markerElement, anchor: 'bottom' })
              .setLngLat([space.longitude, space.latitude])
              .addTo(this.map!);

            this.openSpaceMarkers.set(markerId, marker);
          }

          const previousHandlers = this.layerHandlers.get(sourceId);
          if (previousHandlers) {
            this.map?.off('click', sourceId, previousHandlers.click);
            this.map?.off('mouseenter', sourceId, previousHandlers.mouseenter);
            this.map?.off('mouseleave', sourceId, previousHandlers.mouseleave);
          }

          const handlers = {
            click: () => this.showSpacePopup(space),
            mouseenter: () => {
            this.map!.getCanvas().style.cursor = 'pointer';
            },
            mouseleave: () => {
            this.map!.getCanvas().style.cursor = '';
            }
          };

          this.map?.on('click', sourceId, handlers.click);
          this.map?.on('mouseenter', sourceId, handlers.mouseenter);
          this.map?.on('mouseleave', sourceId, handlers.mouseleave);
          this.layerHandlers.set(sourceId, handlers);
        });
  };

  renderSpaces();
}

private createOpenSpaceMarker(space: any): HTMLElement {
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'open-space-marker';
  marker.setAttribute('aria-label', `View ${space.name || 'open space'}`);
  marker.innerHTML = `
    <svg viewBox="0 0 48 58" role="img" aria-hidden="true">
      <path class="marker-pin" d="M24 1.5C12.4 1.5 3 10.9 3 22.5c0 15.4 21 33.8 21 33.8s21-18.4 21-33.8C45 10.9 35.6 1.5 24 1.5Z"/>
      <circle class="marker-center" cx="24" cy="22.5" r="11"/>
      <path class="marker-tree" d="M24 13.5l-6.5 9h4v3.5h5v-3.5h4l-6.5-9Zm-2.5 14h5v4h-5v-4Z"/>
    </svg>`;
  marker.addEventListener('click', (event) => {
    event.stopPropagation();
    this.showSpacePopup(space);
  });
  return marker;
}

private showSpacePopup(space: any): void {
  if (!this.map) return;

  const popupContent = document.createElement('div');
  popupContent.innerHTML = `
    <div style="font-family: Poppins, sans-serif; padding: 5px 7px; font-size: 12px; color: #243f49; max-width: 250px;">
      <div><strong>Name:</strong> ${space.name || 'Open space'}</div>
      <div><strong>Kata:</strong> ${space.district || 'Not specified'}</div>
      <div><strong>Mtaa:</strong> ${space.street || 'Not specified'}</div>
      <div style="margin-top: 10px;">
        <button type="button" id="report-btn-${space.id}" style="background:#0b7a5b;color:#fff;border:0;padding:7px 12px;font-size:11px;border-radius:6px;cursor:pointer;">
          Report illegal use
        </button>
      </div>
    </div>`;

  const popup = new Popup({ closeOnClick: true, offset: 28 })
    .setLngLat([space.longitude, space.latitude])
    .setDOMContent(popupContent)
    .addTo(this.map);

  popupContent.querySelector<HTMLButtonElement>(`#report-btn-${space.id}`)
    ?.addEventListener('click', () => {
      popup.remove();
      this.openReportForm(space);
    });
}

private getBoundaryCoordinates(space: any): number[][][] {
  let boundary = space.boundary;

  try {
    if (typeof boundary === 'string') boundary = JSON.parse(boundary);
    // Support a JSON string returned inside GraphQL's JSONString scalar.
    if (typeof boundary === 'string') boundary = JSON.parse(boundary);
  } catch {
    boundary = null;
  }

  if (
    boundary?.type === 'Polygon' &&
    Array.isArray(boundary.coordinates) &&
    Array.isArray(boundary.coordinates[0]) &&
    boundary.coordinates[0].length >= 4
  ) {
    return boundary.coordinates;
  }

  // Backward compatibility for open spaces registered before boundaries existed.
  const size = 0.00025;
  return [[
    [space.longitude - size, space.latitude - size],
    [space.longitude + size, space.latitude - size],
    [space.longitude + size, space.latitude + size],
    [space.longitude - size, space.latitude + size],
    [space.longitude - size, space.latitude - size]
  ]];
}




  ngOnDestroy() {
    this.resizeObserver?.disconnect();
    this.openSpaceMarkers.forEach(marker => marker.remove());
    this.openSpaceMarkers.clear();
    this.map?.off('style.load', this.restoreOpenSpacesAfterStyleChange);
    this.map?.remove();
  }

  openReportForm(space: any) {
    this.selectedSpace = space;
    const formContainer = document.getElementById('detailsForm') as HTMLElement;
    const locationName = document.getElementById('location-name') as HTMLElement;

    if (locationName) {
      locationName.textContent = space.name; // Bind location name
    } else {
      console.error('Location or region element not found');
    }

    if (formContainer) {
      console.log('Opening form for:', space.name);
      formContainer.style.display = 'flex';

      setTimeout(() => {
        formContainer.classList.add('open');
      }, 20);
    } else {
      console.error('Form container not found');
    }
  }

  closeForm() {
    const formContainer = document.getElementById('detailsForm') as HTMLElement;

    if (formContainer) {
      formContainer.classList.add('closing');

      // Wait for animation to complete before hiding
      setTimeout(() => {
        formContainer.classList.remove('open', 'closing');
        formContainer.style.display = 'none';
      }, 300); // Matches CSS transition duration
    }
  }

triggerFileInput() {
  document.getElementById('file-upload')?.click();
}

  fetchSuggestions() {
    if (!this.searchQuery) {
      this.suggestions = [];
      return;
    }

    fetch(`https://api.maptiler.com/geocoding/${this.searchQuery}.json?key=9rtSKNwbDOYAoeEEeW9B&country=TZ`)
      .then(res => res.json())
      .then(data => {
        this.suggestions = data.features.map((feature: any) => ({
          name: feature.place_name,
          center: feature.center
        }));
      })
      .catch(err => console.error("Error fetching suggestions:", err));
  }

  searchLocation() {
    if (!this.searchQuery) return;

    fetch(`https://api.maptiler.com/geocoding/${this.searchQuery}.json?key=9rtSKNwbDOYAoeEEeW9B&country=TZ`)
      .then(res => res.json())
      .then(data => {
        if (data.features.length > 0) {
          const { center } = data.features[0];
          this.map?.flyTo({ center, zoom: 14 });
        }
      })
      .catch(err => console.error("Error fetching location:", err));
  }

  selectSuggestion(suggestion: any) {
    this.searchQuery = suggestion.name;
    this.map?.flyTo({ center: suggestion.center, zoom: 14 });
    this.suggestions = [];
  }

onFileSelected(event: any): void {
  const file = event.target.files[0];
  if (file) {
    this.selectedFile = file;
    this.selectedFileName = file.name;
  } else {
    this.selectedFile = null;
    this.selectedFileName = '';
  }
}


submitReport(): void {
  if (this.reportForm.invalid) {
    Object.keys(this.reportForm.controls).forEach(key => {
      const control = this.reportForm.get(key);
      control?.markAsTouched();
    });
    return;
  }

  this.closeForm(); // Optional to close form first
  this.showConfirmationModal = true;
}



confirmSubmission(): void {
  if (this.reportForm.invalid) {
    Object.keys(this.reportForm.controls).forEach(key => {
      this.reportForm.get(key)?.markAsTouched();
    });
    return;
  }

  this.closeForm();
  this.showConfirmationModal = true;
  this.submitting = true;
  this.errorMessage = '';
  this.success = false;

  const formData = new FormData();
  formData.append('description', this.reportForm.get('description')?.value);
  formData.append('email', this.reportForm.get('email')?.value || '');
  formData.append('space_name', this.selectedSpace.name || '');
  formData.append('district', this.selectedSpace.district || '');
  formData.append('street', this.selectedSpace.street || '');
  formData.append('latitude', this.selectedSpace.latitude?.toString() || '');
  formData.append('longitude', this.selectedSpace.longitude?.toString() || '');

  if (this.selectedFile) {
    formData.append('file', this.selectedFile, this.selectedFile.name);
  }

  console.log('Submitting report FormData:', formData);

  this.openSpaceService.submitReportREST(formData).subscribe({
    next: (response) => {
      console.log('Report submitted successfully:', response);
      this.submitting = false;
      this.success = true;
      this.reportId = response.reportId;

      Swal.fire({
        title: `Report ID ${this.reportId} submitted successfully!`,
        icon: 'success',
        customClass: { title: 'custom-title', popup: 'custom-popup' }
      });

      this.showConfirmationModal = false;
      setTimeout(() => {
        this.closeForm();
        this.resetForm();
      }, 1000);
    },
    error: (error) => {
      console.error('Error submitting report:', error);
      this.submitting = false;
      this.errorMessage = 'Failed to submit report. Please try again.';
      this.toastr.error('Error submitting report', 'Error', { positionClass: 'toast-top-right' });
    }
  });
}




cancelSubmission(): void {
  this.showConfirmationModal = false;
}

  private resetForm(): void {
    this.reportForm.reset();
    this.selectedFile = null;
    this.selectedFileName = '';
    this.selectedSpace = null;
  }

  changeMapStyle(styleName: string): void {
    if (!this.map || styleName === this.currentMapStyle) return;

    this.currentMapStyle = styleName;
    this.mapStyleReady = false;
    const styleUrl = `https://api.maptiler.com/maps/${styleName}/style.json?key=9rtSKNwbDOYAoeEEeW9B`;
    this.map.setStyle(styleUrl);
  }
}
