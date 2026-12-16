export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  shelterId?: string;
  shelter?: { id: string; name: string };
  createdAt?: string;
}

export interface Shelter {
  id: string;
  name: string;
  address?: string;
  description?: string;
  phone?: string;
  _count?: { dogs: number };
}

export interface ShelterMedicationItem {
  id: string;
  name: string;
  cycle: 'MONTHLY' | 'YEARLY';
  nextDate: string;
  lastGivenDate?: string;
  dosageNote?: string;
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
  photo?: string;
  photoUrl?: string;
  neutered?: boolean;
  specialCare?: boolean;
  healthStatus?: string;
  vaccineStatus?: string;
  fosterEligible?: boolean;
  arrivalDate?: string;
  notes?: string;
  registrationNumber?: string;
  statusLogs?: StatusLog[];
  hospitalRecords?: HospitalRecord[];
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
  dog?: { id: string; name: string; shelter?: { name: string } };
}

export interface HospitalRecord {
  id: string;
  dogId: string;
  dog?: Dog;
  hospitalDate: string;
  returnDate?: string;
  hospitalName?: string;
  category?: string;
  reason?: string;
  diagnosis?: string;
  treatment?: string;
  notes?: string;
  veterinarian?: string;
  attachments?: string | { url: string; name?: string }[];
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

export interface AdoptApplication {
  id: string;
  animalId?: string | null;
  type: string;
  person: string;
  phone: string;
  time?: string;
  duration?: string;
  reason?: string;
  status: string;
  createdAt: string;
  answers?: { label?: string; value?: string }[];
}

export interface AdoptAnimal {
  id: string;
  name: string;
  species: string;
  sex: string;
  age: string;
  weight: string;
  status: string;
  photos: string[];
}

export interface Permissions {
  dog_view: boolean;
  dog_create: boolean;
  dog_edit: boolean;
  dog_delete: boolean;
  dog_photo: boolean;
  cage_view: boolean;
  cage_status_change: boolean;
  cage_transfer: boolean;
  shelter_medication_manage: boolean;
  hospital_view: boolean;
  hospital_admit: boolean;
  hospital_discharge: boolean;
  hospital_notes: boolean;
  adoption_view: boolean;
  adoption_start: boolean;
  adoption_approve: boolean;
  foster_eligible_toggle: boolean;
  adopt_portal_view: boolean;
  adopt_portal_manage: boolean;
  report_excel: boolean;
  report_system: boolean;
  user_view: boolean;
  user_create: boolean;
  user_delete: boolean;
  [key: string]: boolean;
}

export interface DashboardStats {
  totalShelters: number;
  totalDogs: number;
  inShelterDogs: number;
  hospitalDogs: number;
  fosterDogs: number;
  adoptedDogs: number;
  recentDogs: Dog[];
  recentLogs: StatusLog[];
  shelterSummary: {
    id: string;
    name: string;
    totalDogs: number;
  }[];
  adoptPortal?: {
    activeAnimals: number;
    pendingApplications: number;
    dueTasks: number;
  };
}
