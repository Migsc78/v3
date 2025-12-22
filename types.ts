export enum DocType {
  PASSPORT = 'Passport',
  ID_CARD = 'ID Card',
  INSURANCE = 'Insurance Policy',
  WILL = 'Will & Testament',
  LPA = 'Power of Attorney (LPA)',
  ADVANCE_DIRECTIVE = 'Advance Directive',
  PENSION = 'Pension Statement',
  PROPERTY_DEED = 'Title Deed',
  VITAL_CERT = 'Vital Certificate',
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
  isSigned?: boolean;
  metadata?: any;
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


export enum AppView {
  DASHBOARD = 'dashboard',
  VAULT = 'vault',
  WILL_WIZARD = 'will_wizard',
  DEAD_MAN_SWITCH = 'dead_man_switch',
  SETTINGS = 'settings'
}