import { Component, OnInit, ViewChild, ElementRef, AfterViewInit, OnDestroy, Inject, PLATFORM_ID, Output } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Map, config } from '@maptiler/sdk';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { OpenSpaceRegisterData, OpenspaceService } from '../../service/openspace.service';
import { AuthService } from '../../service/auth.service';
import { TranslateService } from '@ngx-translate/core';

type ShapeType = 'polygon' | 'triangle' | 'square' | 'hexagon' | 'decagon';


@Component({
  selector: 'app-map-admin',
  standalone: false,
  templateUrl: './map-admin.component.html',
  styleUrl: './map-admin.component.scss'
})
export class MapAdminComponent implements OnInit {
  map: Map | undefined;
  showForm: boolean = false;
  lat: string = '';
  lng: string = '';
  region: string = '';
  district: string = '';
  showShapePicker = false;
  isDrawing = false;
  selectedShape: ShapeType | null = null;
  drawingPoints: [number, number][] = [];
  boundaryCoordinates: [number, number][] = [];
  shapeArea = 0;
  utmPointText = '';
  registeredOpenSpaces: any[] = [];
  private regularShapeCenter: [number, number] | null = null;

  clickedLat: number | null = null;
  clickedLng: number | null = null;
  districts: { id: number; name: string }[] = [];
  // streets: string[] = [];
  streets: { id: number, name: string }[] = [];



  addOpenspace: FormGroup;

  // districts: string[] = ['Kinondoni', 'Ilala', 'Ubungo', 'Temeke', 'Kigamboni'];

  @ViewChild('map') private mapContainer!: ElementRef<HTMLElement>;

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private router: Router,
    private fb: FormBuilder,
    private toastr: ToastrService,
    private openService: OpenspaceService,
    private authservice: AuthService,
    private translate: TranslateService
  ) {
    this.addOpenspace = this.fb.group({
      name: ['', Validators.required],
      latitude: ['', Validators.required],
      longitude: ['', Validators.required],
      district: ['', Validators.required],
      street: ['', Validators.required],
      boundary: ['']
      ,utmPoints: ['', Validators.required]
    });
  }

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      config.apiKey = '9rtSKNwbDOYAoeEEeW9B';
    }
     this.loadDistricts();
  }

  loadDistricts() {
    this.authservice.getAdminWards().subscribe({
      next: (wards) => {
        this.districts = wards;
      },
      error: err => console.error('Failed to load wards:', err)
    });
  }

  onDistrictChange(event: any) {
    const selectedDistrict = event.value || event.target?.value;

    if (!selectedDistrict) {
      this.streets = [];
      this.addOpenspace.controls['street'].setValue(null);
      return;
    }

    this.authservice.getStreetsByWard(selectedDistrict).subscribe({
      next: (streets) => {
        this.streets = streets;
        this.addOpenspace.controls['street'].setValue(null);
      },
      error: err => {
        console.error('Failed to load streets:', err);
        this.streets = [];
      }
    });
  }

  ngAfterViewInit() {
  if (isPlatformBrowser(this.platformId)) {
    this.map = new Map({
      container: this.mapContainer.nativeElement,
      style: 'https://api.maptiler.com/maps/streets/style.json?key=9rtSKNwbDOYAoeEEeW9B',
      center: [39.230099, -6.774133],
      zoom: 17
    });

    this.map.once('load', () => this.loadRegisteredOpenSpaces());

    this.map.doubleClickZoom.disable();

    this.map.on('click', (event) => {
      const { lng, lat } = event.lngLat;
      if (!this.isDrawing || !this.selectedShape) return;

      if (this.selectedShape === 'polygon') {
        const point: [number, number] = [lng, lat];
        if (this.drawingPoints.length >= 3 && this.isNearStartingPoint(point)) {
          this.completeBoundary(this.drawingPoints);
          return;
        }
        this.drawingPoints.push(point);
        this.renderBoundary(this.drawingPoints, false);
        return;
      }

      if (!this.regularShapeCenter) {
        this.regularShapeCenter = [lng, lat];
        this.drawingPoints = [[lng, lat]];
        return;
      }

      const sides = this.shapeSides(this.selectedShape);
      const coordinates = this.createRegularPolygon(this.regularShapeCenter, [lng, lat], sides);
      this.completeBoundary(coordinates);
    });

    this.map.on('mousemove', (event) => {
      if (this.isDrawing && this.selectedShape === 'polygon' && this.drawingPoints.length) {
        const cursor: [number, number] = [event.lngLat.lng, event.lngLat.lat];
        this.renderBoundary([...this.drawingPoints, cursor], false, true);
        return;
      }
      if (!this.isDrawing || !this.selectedShape || this.selectedShape === 'polygon' || !this.regularShapeCenter) return;
      const edge: [number, number] = [event.lngLat.lng, event.lngLat.lat];
      this.renderBoundary(this.createRegularPolygon(this.regularShapeCenter, edge, this.shapeSides(this.selectedShape)), true);
    });

  }
}


  onSubmit() {
    if (this.addOpenspace.invalid) {
      this.addOpenspace.markAllAsTouched();
      return;
    }

    const utmPoints = this.parseUtmPoints(this.utmPointText || this.addOpenspace.get('utmPoints')?.value || '');
    if (utmPoints.length < 3) {
      this.toastr.error('Enter at least 3 valid UTM points, one per line.', 'Invalid points');
      return;
    }
    const coordinates = utmPoints.map(point => this.utmToLonLat(point.easting, point.northing));
    coordinates.push(coordinates[0]);
    const boundary = { type: 'Polygon', coordinates: [coordinates] };
    const center = this.calculateCenter(coordinates.slice(0, -1));
    const openspaceData: OpenSpaceRegisterData = {
      name: this.addOpenspace.value.name,
      latitude: center[1],
      longitude: center[0],
      district: this.addOpenspace.value.district,
      street: this.addOpenspace.value.street,
      shapeType: this.selectedShape || this.shapeTypeForPointCount(utmPoints.length),
      boundary: JSON.stringify(boundary),
      area: this.calculateArea(coordinates),
      utmPoints
    };

    this.openService.addSpace(openspaceData).subscribe({
      next: (result) => {
        const response = result.data.addSpace.output;
        if (response.success) {
          this.toastr.success(response.message, this.translate.instant('AUTH.SUCCESS'), { positionClass: 'toast-top-right' });
          this.closeForm();
          this.clearBoundary();
          this.addOpenspace.reset();
          this.loadRegisteredOpenSpaces();
        }
      },
      error: () => {
        this.toastr.error(
          this.translate.instant('ADMIN.MAP.SOMETHING_WRONG'),
          this.translate.instant('AUTH.ERROR'),
          { positionClass: 'toast-top-right' }
        );
      }
    });
  }

  enableAddingMode() {
    this.showForm = true;
    this.showShapePicker = false;
    this.selectedShape = 'polygon';
  }

  onUtmPointsChange() {
    const points = this.parseUtmPoints(this.utmPointText || this.addOpenspace.get('utmPoints')?.value || '');
    if (points.length < 3) {
      this.selectedShape = null;
      this.clearBoundary();
      this.addOpenspace.patchValue({ latitude: '', longitude: '', boundary: '' }, { emitEvent: false });
      return;
    }

    const coordinates = points.map(point => this.utmToLonLat(point.easting, point.northing));
    coordinates.push(coordinates[0]);
    const center = this.calculateCenter(coordinates.slice(0, -1));
    this.selectedShape = this.shapeTypeForPointCount(points.length);
    this.boundaryCoordinates = coordinates;
    this.clickedLng = center[0];
    this.clickedLat = center[1];
    this.shapeArea = this.calculateArea(coordinates);
    this.addOpenspace.patchValue({
      latitude: center[1],
      longitude: center[0],
      boundary: JSON.stringify({ type: 'Polygon', coordinates: [coordinates] }, null, 2)
    }, { emitEvent: false });
    this.renderBoundary(coordinates.slice(0, -1), true);
  }

  private shapeTypeForPointCount(count: number): ShapeType {
    return count === 3 ? 'triangle' : count === 4 ? 'square' : count === 6 ? 'hexagon' : 'polygon';
  }

  private parseUtmPoints(text: string): { label: string; easting: number; northing: number; option?: string }[] {
    type ParsedUtmPoint = { label: string; easting: number; northing: number; option?: string };
    const points: (ParsedUtmPoint | null)[] = text.split(/\r?\n/).map((line): ParsedUtmPoint | null => {
      const match = line.trim().match(/^(P\d+)\s*[-:]?\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*\(?\s*(Op:\s*\d+)\s*\)?)?$/i);
      if (!match) return null;
      return { label: match[1].toUpperCase(), easting: Number(match[2]), northing: Number(match[3]), option: match[4]?.replace(/\s/g, '') };
    });
    return points.filter((point): point is ParsedUtmPoint => point !== null);
  }

  /** WGS84 UTM Zone 37S (EPSG:32737) to [longitude, latitude]. */
  private utmToLonLat(easting: number, northing: number): [number, number] {
    const a = 6378137, eccSquared = 0.00669438, k0 = 0.9996;
    const x = easting - 500000, y = northing - 10000000;
    const eccPrimeSquared = eccSquared / (1 - eccSquared);
    const M = y / k0, mu = M / (a * (1 - eccSquared / 4 - 3 * eccSquared ** 2 / 64 - 5 * eccSquared ** 3 / 256));
    const e1 = (1 - Math.sqrt(1 - eccSquared)) / (1 + Math.sqrt(1 - eccSquared));
    const phi1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu);
    const N1 = a / Math.sqrt(1 - eccSquared * Math.sin(phi1) ** 2), T1 = Math.tan(phi1) ** 2;
    const C1 = eccPrimeSquared * Math.cos(phi1) ** 2, R1 = a * (1 - eccSquared) / (1 - eccSquared * Math.sin(phi1) ** 2) ** 1.5;
    const D = x / (N1 * k0);
    const lat = phi1 - (N1 * Math.tan(phi1) / R1) * (D ** 2 / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * eccPrimeSquared) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * eccPrimeSquared - 3 * C1 ** 2) * D ** 6 / 720);
    const lon = (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * eccPrimeSquared + 24 * T1 ** 2) * D ** 5 / 120) / Math.cos(phi1);
    return [(37 - 1) * 6 - 180 + 3 + lon * 180 / Math.PI, lat * 180 / Math.PI];
  }

  closeForm() {
    this.showForm = false;
  }

  startDrawing(shape: ShapeType) {
    this.clearBoundary();
    this.selectedShape = shape;
    this.showShapePicker = false;
    this.isDrawing = true;
    this.drawingPoints = [];
    this.regularShapeCenter = null;
    this.map?.getCanvas().classList.add('drawing-cursor');
  }

  cancelDrawing(clear = true) {
    this.isDrawing = false;
    this.selectedShape = null;
    this.drawingPoints = [];
    this.regularShapeCenter = null;
    this.map?.getCanvas().classList.remove('drawing-cursor');
    if (clear) this.clearBoundary();
  }

  undoLastPoint() {
    if (this.selectedShape !== 'polygon' || !this.drawingPoints.length) return;
    this.drawingPoints.pop();
    this.renderBoundary(this.drawingPoints, false);
  }

  finishPolygon() {
    if (this.selectedShape === 'polygon' && this.drawingPoints.length >= 3) {
      this.completeBoundary(this.drawingPoints);
    }
  }

  private completeBoundary(points: [number, number][]) {
    if (points.length < 3) return;
    this.boundaryCoordinates = [...points, points[0]];
    this.renderBoundary(points, true);
    const center = this.calculateCenter(points);
    this.clickedLng = center[0];
    this.clickedLat = center[1];
    this.shapeArea = this.calculateArea(this.boundaryCoordinates);
    this.addOpenspace.patchValue({
      latitude: center[1],
      longitude: center[0],
      boundary: JSON.stringify({ type: 'Polygon', coordinates: [this.boundaryCoordinates] }, null, 2)
    });
    this.isDrawing = false;
    this.map?.getCanvas().classList.remove('drawing-cursor');
    this.showForm = true;
  }

  private shapeSides(shape: ShapeType): number {
    return { triangle: 3, square: 4, hexagon: 6, decagon: 10, polygon: 0 }[shape];
  }

  private createRegularPolygon(center: [number, number], edge: [number, number], sides: number): [number, number][] {
    const dx = edge[0] - center[0];
    const dy = edge[1] - center[1];
    const radius = Math.sqrt(dx * dx + dy * dy);
    const startAngle = Math.atan2(dy, dx);
    return Array.from({ length: sides }, (_, i) => {
      const angle = startAngle + (i * Math.PI * 2) / sides;
      return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)] as [number, number];
    });
  }

  private renderBoundary(points: [number, number][], closed: boolean, hasCursorPreview = false) {
    if (!this.map) return;
    const path = closed && points.length >= 3 ? [...points, points[0]] : points;
    const boundaryFeature = points.length >= 2 ? {
      type: 'Feature',
      properties: {},
      geometry: closed && points.length >= 3
        ? { type: 'Polygon', coordinates: [path] }
        : { type: 'LineString', coordinates: path }
    } : null;
    const fixedPoints = hasCursorPreview ? points.slice(0, -1) : points;
    const vertexFeatures = fixedPoints.map((point, index) => ({
      type: 'Feature',
      properties: { vertex: true, first: index === 0 },
      geometry: { type: 'Point', coordinates: point }
    }));
    const data: any = {
      type: 'FeatureCollection',
      features: [...(boundaryFeature ? [boundaryFeature] : []), ...vertexFeatures]
    };
    const source: any = this.map.getSource('openspace-boundary');
    if (source) source.setData(data);
    else {
      this.map.addSource('openspace-boundary', { type: 'geojson', data });
      this.map.addLayer({ id: 'openspace-fill', type: 'fill', source: 'openspace-boundary', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#19a974', 'fill-opacity': 0.35 } });
      this.map.addLayer({ id: 'openspace-border', type: 'line', source: 'openspace-boundary', paint: { 'line-color': '#075d46', 'line-width': 3 } });
      this.map.addLayer({
        id: 'openspace-vertices',
        type: 'circle',
        source: 'openspace-boundary',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'first'], true], 8, 5],
          'circle-color': ['case', ['==', ['get', 'first'], true], '#f4b942', '#ffffff'],
          'circle-stroke-color': '#075d46',
          'circle-stroke-width': 3
        }
      });
    }
  }

  private clearBoundary() {
    if (this.map) {
      ['openspace-fill', 'openspace-border', 'openspace-vertices'].forEach(id => { if (this.map!.getLayer(id)) this.map!.removeLayer(id); });
      if (this.map.getSource('openspace-boundary')) this.map.removeSource('openspace-boundary');
    }
    this.boundaryCoordinates = [];
    this.shapeArea = 0;
    this.clickedLat = null;
    this.clickedLng = null;
    this.addOpenspace.patchValue({ latitude: '', longitude: '', boundary: '' });
  }

  redrawBoundary() {
    this.showForm = false;
    this.startDrawing('polygon');
  }

  private loadRegisteredOpenSpaces() {
    this.openService.getAllOpenSpacesAdmin().subscribe({
      next: spaces => {
        this.registeredOpenSpaces = spaces;
        this.renderRegisteredOpenSpaces();
      },
      error: err => console.error('Failed to load registered open spaces:', err)
    });
  }

  private renderRegisteredOpenSpaces() {
    if (!this.map || !this.map.loaded()) return;

    this.registeredOpenSpaces.forEach(space => {
      const geometry = this.parseBoundary(space.boundary);
      if (!geometry) return;

      const sourceId = `registered-space-${space.id}`;
      const fillLayerId = `${sourceId}-fill`;
      const borderLayerId = `${sourceId}-border`;
      const markerSourceId = `${sourceId}-marker`;
      const data: any = {
        type: 'Feature',
        properties: { id: space.id, name: space.name },
        geometry
      };
      const source: any = this.map!.getSource(sourceId);

      if (source) {
        source.setData(data);
        return;
      }

      this.map!.addSource(sourceId, { type: 'geojson', data });
      this.map!.addLayer({
        id: fillLayerId,
        type: 'fill',
        source: sourceId,
        paint: { 'fill-color': '#0b7a5b', 'fill-opacity': 0.38 }
      });
      this.map!.addLayer({
        id: borderLayerId,
        type: 'line',
        source: sourceId,
        paint: { 'line-color': '#064b39', 'line-width': 3 }
      });

      if (!this.map!.getSource(markerSourceId)) {
        this.map!.addSource(markerSourceId, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: { id: space.id, name: space.name },
            geometry: { type: 'Point', coordinates: [space.longitude, space.latitude] }
          } as any
        });
        this.map!.addLayer({
          id: `${markerSourceId}-circle`,
          type: 'circle',
          source: markerSourceId,
          maxzoom: 16,
          paint: {
            'circle-radius': 8,
            'circle-color': '#d32f2f',
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 3
          }
        });
        this.map!.addLayer({
          id: `${markerSourceId}-label`,
          type: 'symbol',
          source: markerSourceId,
          maxzoom: 16,
          layout: {
            'text-field': ['get', 'name'],
            'text-size': 11,
            'text-offset': [0, 1.5],
            'text-anchor': 'top',
            'text-allow-overlap': false
          },
          paint: {
            'text-color': '#092c3f',
            'text-halo-color': '#ffffff',
            'text-halo-width': 2
          }
        });
      }
      this.map!.on('mouseenter', fillLayerId, () => { this.map!.getCanvas().style.cursor = 'pointer'; });
      this.map!.on('mouseleave', fillLayerId, () => { this.map!.getCanvas().style.cursor = ''; });
    });
  }

  private parseBoundary(rawBoundary: unknown): { type: 'Polygon'; coordinates: number[][][] } | null {
    let boundary: any = rawBoundary;
    try {
      if (typeof boundary === 'string') boundary = JSON.parse(boundary);
      if (typeof boundary === 'string') boundary = JSON.parse(boundary);
    } catch {
      return null;
    }

    if (boundary?.type !== 'Polygon' || !Array.isArray(boundary.coordinates?.[0]) || boundary.coordinates[0].length < 4) {
      return null;
    }
    return boundary;
  }

  private calculateCenter(points: [number, number][]): [number, number] {
    const sum = points.reduce((acc, point) => [acc[0] + point[0], acc[1] + point[1]] as [number, number], [0, 0]);
    return [sum[0] / points.length, sum[1] / points.length];
  }

  private isNearStartingPoint(point: [number, number]): boolean {
    if (!this.map || !this.drawingPoints.length) return false;
    const start = this.map.project(this.drawingPoints[0]);
    const current = this.map.project(point);
    const dx = start.x - current.x;
    const dy = start.y - current.y;
    return Math.sqrt(dx * dx + dy * dy) <= 14;
  }

  private calculateArea(points: [number, number][]): number {
    if (points.length < 4) return 0;
    const meanLat = points.reduce((sum, p) => sum + p[1], 0) / points.length;
    const metresLng = 111320 * Math.cos(meanLat * Math.PI / 180);
    const metresLat = 110540;
    let area = 0;
    for (let i = 0; i < points.length - 1; i++) {
      area += (points[i][0] * metresLng) * (points[i + 1][1] * metresLat) -
        (points[i + 1][0] * metresLng) * (points[i][1] * metresLat);
    }
    return Math.abs(area / 2);
  }

  goBack() {
    this.router.navigate(['/admindashboard']);
  }

  changeMapStyle(styleName: string) {
    const styleUrl = `https://api.maptiler.com/maps/${styleName}/style.json?key=9rtSKNwbDOYAoeEEeW9B`;
    this.map?.setStyle(styleUrl);
  }
}












// export class MapAdminComponent implements OnInit {
//   map: Map | undefined;
//   showForm: boolean = false;
//   lat: string = '';
//   lng: string = '';
//   region: string = '';
//   district: string = '';
//   marker: Marker | null = null;

//   clickedLat: number | null = null;
//   clickedLng: number | null = null;

//   addOpenspace: FormGroup;

//   districts: string[] = ['Kinondoni', 'Ilala', 'Ubungo', 'Temeke', 'Kigamboni'];

//   @ViewChild('map') private mapContainer!: ElementRef<HTMLElement>;

//   constructor(
//     @Inject(PLATFORM_ID) private platformId: Object,
//     private router: Router,
//     private fb: FormBuilder,
//     private toastr: ToastrService,
//     private openService: OpenspaceService
//   ) {
//     this.addOpenspace = this.fb.group({
//       name: ['', Validators.required],
//       latitude: ['', Validators.required],
//       longitude: ['', Validators.required],
//       district: ['', Validators.required]
//     })
//   }

//   ngOnInit(): void {
//     if (isPlatformBrowser(this.platformId)) {
//       console.log("Running in the browser. Initializing API key.");
//       config.apiKey = '9rtSKNwbDOYAoeEEeW9B';
//     }
//   }

//   ngAfterViewInit() {
//     if (isPlatformBrowser(this.platformId)) {
//       this.map = new Map({
//         container: this.mapContainer.nativeElement,
//         style: 'https://api.maptiler.com/maps/streets/style.json?key=9rtSKNwbDOYAoeEEeW9B',
//         center: [39.230099, -6.774133],
//         zoom: 14
//       });

//       // Listen for click events on the map
//       this.map.on('click', (event) => {
//         const { lng, lat } = event.lngLat;
//         this.clickedLat = lat;
//         this.clickedLng = lng;

//         // Remove previous marker if it exists
//         if (this.marker) {
//           this.marker.remove();
//         }

//         this.marker = new Marker({ color: 'black', scale: 0.6 })
//           .setLngLat([lng, lat])
//           .addTo(this.map!);
//       });
//     }
//   }

//   onSubmit() {
//     if(this.addOpenspace.invalid) {
//       this.addOpenspace.markAllAsTouched();
//       return;
//     }

//     const openspaceData: OpenSpaceRegisterData = {
//       name: this.addOpenspace.value.name,
//       latitude: parseFloat(this.addOpenspace.value.latitude),
//       longitude: parseFloat(this.addOpenspace.value.longitude),
//       district: this.addOpenspace.value.district
//     };

//     console.log("Data being sent to mutation:", openspaceData);

//     this.openService.addSpace(openspaceData).subscribe({
//       next: (result) => {
//         console.log('GraphQL Response:', result);
//         const response = result.data.addSpace.output;

//         if(response.success) {
//           this.toastr.success(response.message, 'Success', { positionClass: 'toast-top-right' });

//           this.closeForm();
//         }
//       },
//       error: (error) => {
//         this.toastr.error('Something went wrong.', 'Error', { positionClass: 'toast-top-right' });
//       }

//     })
//   }

//   enableAddingMode() {
//     this.showForm = true;
//   }

//   closeForm() {
//     this.showForm = false;
//   }

//   goBack() {
//     this.router.navigate(['/admindashboard'])
//   }

//   changeMapStyle(styleName: string) {
//     const styleUrl = `https://api.maptiler.com/maps/${styleName}/style.json?key=9rtSKNwbDOYAoeEEeW9B`;
//     this.map?.setStyle(styleUrl);
//   }
// }
