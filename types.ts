export enum DocType {
  PASSPORT = 'Passport',
  ID_CARD = 'ID Card',
  INSURANCE = 'Insurance Policy',
  WILL = 'Will & Testament',
  VEHICLE = 'Vehicle Logbook',
  FINANCIAL = 'Financial',
  OTHER = 'Other'
}

export interface DocumentData {
  id: string;
  title: string;
  type: DocType;
  // Structured Fields
  documentNumber?: string;
  firstName?: string;
  surname?: string;
  dateOfBirth?: string;
  issueDate?: string;
  expiryDate?: string;
  countryOfIssue?: string;
  nationality?: string;
  sex?: string;
  placeOfBirth?: string;
  // Raw Data
  extractedText: string;
  summary: string;
  imageUrl: string;
  createdAt: number;
}

export interface NextOfKin {
  name: string;
  email: string;
  phone: string;
  relationship: string;
}

export interface DeadManSwitchConfig {
  checkInFrequencyDays: number;
  lastCheckIn: number; // Timestamp
  nextOfKin: NextOfKin[];
  isActive: boolean;
  messageToKin: string;
}

export interface WillWizardData {
  fullName: string;
  address: string;
  willDate: string;
  beneficiaries: string;
  executors: string;
  executorAddress: string;
  specificGifts: string;
  funeralWishes: string;
}

export enum AppView {
  DASHBOARD = 'dashboard',
  VAULT = 'vault',
  WILL_WIZARD = 'will_wizard',
  DEAD_MAN_SWITCH = 'dead_man_switch',
  SETTINGS = 'settings'
}