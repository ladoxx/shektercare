import { Request } from 'express';

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  SHELTER_ADMIN = 'SHELTER_ADMIN',
  SHELTER_MANAGER = 'SHELTER_MANAGER',
  ADOPTION_TEAM = 'ADOPTION_TEAM',
  READ_ONLY = 'READ_ONLY',
  STAFF = 'STAFF',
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
  FOSTER = 'FOSTER',
  DECEASED = 'DECEASED',
}

export interface JWTPayload {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  shelterId?: string | null;
}

export interface AuthRequest extends Request {
  user?: JWTPayload;
}

export interface UserModel {
  id: string;
  name: string;
  email: string;
  password: string;
  phone?: string | null;
  role: UserRole;
  shelterId?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ShelterModel {
  id: string;
  name: string;
  address?: string | null;
  description?: string | null;
  managerId?: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ShelterSectionModel {
  id: string;
  shelterId: string;
  name: string;
  description?: string | null;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CageModel {
  id: string;
  sectionId: string;
  number: number;
  status: CageStatus;
  notes?: string | null;
  lastUpdated: Date;
  createdAt: Date;
}

export interface DogModel {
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
  arrivalDate: Date;
  shelterId: string;
  sectionId?: string | null;
  cageId?: string | null;
  status: DogStatus;
  isHospital: boolean;
  hospitalDate?: Date | null;
  returnDate?: Date | null;
  specialCare: boolean;
  adopted: boolean;
  adoptionDate?: Date | null;
  notes?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DogStatusLogModel {
  id: string;
  dogId: string;
  status: DogStatus;
  notes?: string | null;
  userId?: string | null;
  createdAt: Date;
}

export interface HospitalRecordModel {
  id: string;
  dogId: string;
  hospitalDate: Date;
  returnDate?: Date | null;
  reason?: string | null;
  notes?: string | null;
  createdAt: Date;
}

export interface AdoptionRecordModel {
  id: string;
  dogId: string;
  adopterName: string;
  adopterContact?: string | null;
  adoptionDate: Date;
  notes?: string | null;
  createdAt: Date;
}

export interface WebsiteContentModel {
  id: string;
  section: string;
  title?: string | null;
  content?: string | null;
  imageUrl?: string | null;
  order: number;
  isVisible: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface GalleryImageModel {
  id: string;
  url: string;
  caption?: string | null;
  order: number;
  isVisible: boolean;
  createdAt: Date;
}
