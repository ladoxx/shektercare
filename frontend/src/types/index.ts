export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  SHELTER_ADMIN = 'SHELTER_ADMIN',
  SHELTER_MANAGER = 'SHELTER_MANAGER',
  ADOPTION_TEAM = 'ADOPTION_TEAM',
  READ_ONLY = 'READ_ONLY',
}

export enum CageStatus {
  EMPTY = 'EMPTY',
  OCCUPIED = 'OCCUPIED',
  HOSPITAL = 'HOSPITAL',
  CLEANING = 'CLEANING',
  MAINTENANCE = 'MAINTENANCE',
}

export enum DogStatus {
  IN_SHELTER = 'IN_SHELTER',
  HOSPITAL = 'HOSPITAL',
  TREATMENT = 'TREATMENT',
  RETURNED = 'RETURNED',
  ADOPTED = 'ADOPTED',
  QUARANTINE = 'QUARANTINE',
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  shelterId?: string | null;
  shelter?: Shelter | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Shelter {
  id: string;
  name: string;
  address?: string | null;
  description?: string | null;
  managerId?: string | null;
  manager?: { id: string; name: string; email: string } | null;
  isActive: boolean;
  sections?: ShelterSection[];
  _count?: { dogs: number; sections?: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface ShelterSection {
  id: string;
  shelterId: string;
  shelter?: { id: string; name: string };
  name: string;
  description?: string | null;
  order: number;
  cages?: Cage[];
  _count?: { cages: number; dogs: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface Cage {
  id: string;
  sectionId: string;
  section?: ShelterSection;
  number: number;
  status: CageStatus;
  notes?: string | null;
  lastUpdated: string;
  createdAt: string;
  dog?: Dog | null;
}

export interface Dog {
  id: string;
  name: string;
  photo?: string | null;
  registrationNumber?: string | null;
  breed?: string | null;
  gender: string;
  age?: number | null;
  weight?: number | null;
  color?: string | null;
  character?: string | null;
  healthStatus?: string | null;
  vaccineStatus?: string | null;
  neutered: boolean;
  arrivalDate: string;
  shelterId: string;
  shelter?: { id: string; name: string };
  sectionId?: string | null;
  section?: { id: string; name: string } | null;
  cageId?: string | null;
  cage?: { id: string; number: number } | null;
  status: DogStatus;
  isHospital: boolean;
  hospitalDate?: string | null;
  returnDate?: string | null;
  specialCare: boolean;
  fosterEligible: boolean;
  adopted: boolean;
  adoptionDate?: string | null;
  notes?: string | null;
  statusLogs?: DogStatusLog[];
  hospitalRecords?: HospitalRecord[];
  adoptionRecord?: AdoptionRecord | null;
  createdAt: string;
  updatedAt: string;
}

export interface DogStatusLog {
  id: string;
  dogId: string;
  dog?: { id: string; name: string };
  status: DogStatus;
  notes?: string | null;
  userId?: string | null;
  user?: { id: string; name: string } | null;
  createdAt: string;
}

export interface HospitalRecord {
  id: string;
  dogId: string;
  hospitalDate: string;
  returnDate?: string | null;
  reason?: string | null;
  notes?: string | null;
  createdAt: string;
}

export interface AdoptionRecord {
  id: string;
  dogId: string;
  adopterName: string;
  adopterContact?: string | null;
  adoptionDate: string;
  notes?: string | null;
  createdAt: string;
}

export interface WebsiteContent {
  id: string;
  section: string;
  title?: string | null;
  content?: string | null;
  imageUrl?: string | null;
  order: number;
  isVisible: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GalleryImage {
  id: string;
  url: string;
  caption?: string | null;
  order: number;
  isVisible: boolean;
  createdAt?: string;
}

export interface DashboardStats {
  totalShelters: number;
  totalDogs: number;
  hospitalDogs: number;
  emptyCages: number;
  occupiedCages: number;
  adoptedDogs: number;
  recentDogs: Dog[];
  recentLogs: DogStatusLog[];
  shelterSummary: ShelterSummary[];
}

export interface ShelterSummary {
  id: string;
  name: string;
  totalDogs: number;
  totalSections: number;
  totalCages: number;
  occupiedCages: number;
  emptyCages: number;
  occupancyRate: number;
}

export interface ApiResponse<T> {
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}
