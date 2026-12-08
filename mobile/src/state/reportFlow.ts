import { CrowdReport, CrowdStatus, ReportType } from '../types/transit';

/** Form input kept while the user signs in again after a 401, so nothing has to be typed twice. */
export interface ReportDraft {
  type: ReportType;
  level: CrowdStatus;
  vehicleId: string | null;
  stopId: string | null;
  note: string;
  reporterName: string;
  /** Local file of the prepared photo, if any. */
  photoUri: string | null;
}

let draft: ReportDraft | null = null;
let returnToForm = false;

export const reportDraft = {
  get: () => draft,
  set: (next: ReportDraft | null) => {
    draft = next;
  },
};

/** Set when the form sends the user to sign in; Akun opens the form again after a successful sign-in. */
export const reportReturn = {
  request: () => {
    returnToForm = true;
  },
  consume: () => {
    const value = returnToForm;
    returnToForm = false;
    return value;
  },
};

type Listener = (report: CrowdReport) => void;
const listeners = new Set<Listener>();

/** The list screen highlights the report that was just sent and shows the snackbar. */
export const reportSent = {
  emit: (report: CrowdReport) => listeners.forEach((l) => l(report)),
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
