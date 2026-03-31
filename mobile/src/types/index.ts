export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  shelterId?: string;
  shelter?: { id: string; name: string };
  createdAt: string;
}

export interface Shelter {
  id: string;
  name: string;
  address?: string;
  phone?: string;
  _count?: { dogs: number };
  sections?: Section[];
}

export interface Section {
  id: string;
  name: string;
  shelterId: string;
  cages?: Cage[];
}

export interface Cage {
  id: string;
  number: number;
  status: string;
  notes?: string;
  dogId?: string;
  dog?: Dog;
}

export interface Dog {
  id: string;
  name: string;
  breed?: string;
  gender: 'MALE' | 'FEMALE';
  age?: number;
  weight?: number;
  color?: string;
  status: string;
  shelterId: string;
  shelter?: { id: string; name: string };
  sectionId?: string;
  section?: { id: string; name: string };
  cageId?: string;
  cage?: { id: string; number: number };
  photo?: string;      // backend field name
  photoUrl?: string;   // alias used in some places
  neutered?: boolean;
  specialCare?: boolean;
  healthStatus?: string;
  vaccineStatus?: string;
  fosterEligible?: boolean;
  arrivalDate?: string;
  notes?: string;
  registrationNumber?: string;
  statusLogs?: StatusLog[];
}

export interface StatusLog {
  id: string;
  dogId: string;
  fromStatus?: string;
  toStatus: string;
  reason?: string;
  notes?: string;
  createdAt: string;
  user?: { name: string };
}

export interface HospitalRecord {
  id: string;
  dogId: string;
  dog?: Dog;
  hospitalDate: string;
  returnDate?: string;
  reason?: string;
  notes?: string;
  veterinarian?: string;
}

export interface AdoptionRecord {
  id: string;
  dogId: string;
  dog?: Dog;
  adoptionDate: string;
  adopterName?: string;
  adopterContact?: string;
  notes?: string;
}

export interface FosterRecord {
  id: string;
  dogId: string;
  dog?: Dog;
  fosterName: string;
  fosterContact: string;
  startDate: string;
  endDate?: string;
  status: 'ACTIVE' | 'ENDED';
}

export interface Permissions {
  dog_view: boolean;
  dog_create: boolean;
  dog_edit: boolean;
  dog_delete: boolean;
  cage_view: boolean;
  cage_status_change: boolean;
  cage_transfer: boolean;
  hospital_view: boolean;
  hospital_admit: boolean;
  hospital_discharge: boolean;
  adoption_view: boolean;
  adoption_start: boolean;
  adoption_approve: boolean;
  foster_eligible_toggle: boolean;
  report_excel: boolean;
  report_system: boolean;
  [key: string]: boolean;
}

export interface DashboardStats {
  totalDogs: number;
  shelterCount: number;
  hospitalCount: number;
  adoptionReadyCount: number;
  recentDogs: Dog[];
  shelterStats: {
    id: string;
    name: string;
    dogCount: number;
    cageCount: number;
    occupiedCount: number;
  }[];
}
