export type ZoneTag = 'tourism' | 'campus' | 'general';

export type CrowdStatus = 'GREEN' | 'YELLOW' | 'RED';

export type ReportType = 'FULL' | 'QUEUE' | 'TRAFFIC';

export interface PocketBaseListResponse<T> {
  page: number;
  perPage: number;
  totalItems: number;
  totalPages: number;
  items: T[];
}

export interface Corridor {
  id: string;
  code: string;
  name: string;
  mode?: string;
  origin: string;
  destination: string;
  fare: number;
  operating_hours: string;
  student_friendly: boolean;
  color?: string;
  /** Route line towards `destination` (encoded polyline). */
  polyline?: string;
  /** Route line back towards `origin`; empty until the backend syncs it. */
  polyline_return?: string;
}

export interface Stop {
  id: string;
  name: string;
  corridor: string;
  /** Terminal this direction heads to. Opposite-side stops share the name, not `toward`. */
  toward: string;
  /** Order within this direction, not within the corridor. */
  sequence: number;
  latitude: number;
  longitude: number;
  zone_tag: ZoneTag;
  nearby_landmark: string;
  facilities?: string;
  expand?: {
    corridor?: Corridor;
  };
}

export interface Vehicle {
  id: string;
  plate_number: string;
  corridor: string;
  vehicle_type: string;
  latitude: number;
  longitude: number;
  capacity_max: number;
  passenger_count: number;
  load_factor: number;
  crowd_status: CrowdStatus;
  /** Minutes to `next_stop`. 0 when `next_stop` is empty, which means unknown. */
  eta_next_stop_min: number;
  headway_min: number;
  toward: string;
  /** Id of the next stop in the bus's direction, or "" when unknown. */
  next_stop: string;
  /** Last write by the telemetry worker (UTC). */
  updated: string;
  /**
   * More than 300 m from the line of its direction (depot trip, detour); then `next_stop` is "".
   * Missing from older servers; `markOffRoute` fills it in the app.
   */
  off_route?: boolean;
  expand?: {
    corridor?: Corridor;
    next_stop?: Stop;
  };
}

export interface CrowdReport {
  id: string;
  vehicle: string;
  stop: string;
  reporter_name: string;
  report_type?: ReportType | '';
  reported_status: CrowdStatus | '';
  /** 0 together with longitude 0 means the report has no GPS. */
  latitude?: number;
  longitude?: number;
  note: string;
  /** File name of the optional photo, "" when there is none. */
  photo?: string;
  /** Set by the server from the GPS checks (0 to 100). */
  trust_score?: number;
  created: string;
  expand?: {
    vehicle?: Vehicle;
    stop?: Stop;
  };
}

export interface CreateCrowdReportPayload {
  vehicle?: string;
  stop?: string;
  reporter_name: string;
  report_type: ReportType;
  reported_status: CrowdStatus;
  latitude?: number;
  longitude?: number;
  note: string;
  /** Android reported the position as coming from a mock location app. */
  location_mocked?: boolean;
}

/** One bus coming to a stop, from `GET /stops/{id}/arrivals`. */
export interface StopArrival {
  vehicle_id: string;
  plate_number: string;
  /** Server estimate in minutes (straight line between stops, 20 km/h, no dwell time). */
  eta_min: number;
  stops_away: number;
  estimate: boolean;
  crowd_status: CrowdStatus;
  load_factor: number;
  vehicle_updated: string;
}

export interface StopArrivalsResponse {
  stop: Pick<Stop, 'id' | 'name' | 'toward' | 'sequence' | 'latitude' | 'longitude'>;
  /** Same-direction buses that have not passed the stop, soonest first. Empty = no synced bus coming. */
  items: StopArrival[];
}

export type HealthStatus = 'ok' | 'stale' | 'no_data' | 'down' | 'unknown';

export interface HealthResponse {
  status: HealthStatus;
  vehicles_updated?: string;
  data_age_sec?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  favorite_corridors?: string[];
  verified?: boolean;
  created?: string;
}

export interface LoginPayload {
  identity: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  record: AuthUser;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  passwordConfirm: string;
}
