import axios from 'axios';
import {
  CORRIDORS_PAGE_SIZE,
  REPORTS_PAGE_SIZE,
  STOPS_PAGE_SIZE,
  VEHICLES_PAGE_SIZE,
} from '../config/constants';
import { buildReportBody } from '../logic/reports';
import {
  Corridor,
  CreateCrowdReportPayload,
  CrowdReport,
  HealthResponse,
  PocketBaseListResponse,
  Stop,
  StopArrival,
  StopArrivalsResponse,
  Vehicle,
} from '../types/transit';
import { api, API_BASE_URL } from './api';

/** Reads every page, so a list never gets cut at the page size. */
async function getAll<T>(path: string, params: Record<string, string | number>, perPage: number): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  for (;;) {
    const response = await api.get<PocketBaseListResponse<T>>(path, { params: { ...params, perPage, page } });
    items.push(...(response.data.items ?? []));
    if (page >= (response.data.totalPages ?? 1)) return items;
    page += 1;
  }
}

export async function getCorridors(): Promise<Corridor[]> {
  return getAll<Corridor>('/corridors', { sort: 'code' }, CORRIDORS_PAGE_SIZE);
}

export async function getCorridorById(id: string): Promise<Corridor> {
  const response = await api.get<Corridor>(`/corridors/${encodeURIComponent(id)}`);
  return response.data;
}

/** All stops of both directions. Group them with groupStopsByDirection, not by `sequence` alone. */
export async function getStops(): Promise<Stop[]> {
  return getAll<Stop>('/stops', { sort: 'toward,sequence' }, STOPS_PAGE_SIZE);
}

export async function getStopsByCorridor(corridorId: string): Promise<Stop[]> {
  return getAll<Stop>(
    '/stops',
    { filter: `(corridor='${corridorId}')`, sort: 'toward,sequence' },
    STOPS_PAGE_SIZE
  );
}

/**
 * Buses with their corridor and next stop. Not sorted by the server: `eta_next_stop_min` is 0 for
 * buses without a next stop, so sort in the app with sortByEta.
 */
export async function getVehicles(corridorId?: string): Promise<Vehicle[]> {
  const params: Record<string, string> = { expand: 'corridor,next_stop' };
  if (corridorId) params.filter = `(corridor='${corridorId}')`;
  return getAll<Vehicle>('/vehicles', params, VEHICLES_PAGE_SIZE);
}

export async function getCrowdReports(): Promise<CrowdReport[]> {
  const response = await api.get<PocketBaseListResponse<CrowdReport>>('/crowd-reports', {
    params: { sort: '-created', expand: 'vehicle,stop,vehicle.corridor', perPage: REPORTS_PAGE_SIZE },
  });
  return response.data.items ?? [];
}

/** Needs a signed-in user: the server answers 401 without a valid token and 429 over the limit. */
export async function createCrowdReport(payload: CreateCrowdReportPayload): Promise<CrowdReport> {
  const response = await api.post<CrowdReport>('/crowd-reports', buildReportBody(payload));
  return response.data;
}

/** Public health check. A 503 still carries `status: "down"`. */
/** Buses coming to one stop with the server's ETA. 404 when the stop no longer exists. */
export async function getStopArrivals(stopId: string): Promise<StopArrival[]> {
  const response = await api.get<StopArrivalsResponse>(`/stops/${encodeURIComponent(stopId)}/arrivals`);
  return response.data.items ?? [];
}

export async function getHealth(): Promise<HealthResponse> {
  try {
    const response = await axios.get<HealthResponse>(`${API_BASE_URL}/health`, { timeout: 8000 });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 503) return { status: 'down' };
    throw error;
  }
}
