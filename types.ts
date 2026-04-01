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
  DEAD_MAN_SWITCH = 'Dead Man Switch System',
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
  metadata?: {
    // Insurance
    insuranceType?: string;
    insurer?: string;
    productName?: string;
    policyStatus?: string;
    policyholder?: string;
    insuredPersons?: string[];
    coverageType?: string;
    commencementDate?: string;
    policyType?: string;
    provider?: string;
    brokerOrIntermediary?: string;
    premiumAmount?: string;
    premiumFrequency?: string;
    coverLimit?: string;
    excess?: string;
    renewalDate?: string;
    coverSummary?: string[];
    topExclusions?: string[];
    addOnsOrRiders?: string[];
    // Will
    executor?: string;
    beneficiaries?: string;
    storageLocation?: string;
    [key: string]: any;
  };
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
  NOTIFICATIONS = 'notifications',
  SETTINGS = 'settings'
}

// -- Notification System Types --

export enum NotificationChannel {
  EMAIL = 'Email',
  SMS = 'SMS',
  WHATSAPP = 'WhatsApp',
  PUSH = 'Push Notification',
  WEBHOOK = 'Webhook',
  BOT_CALL = 'Bot Call'
}

export enum NotificationTrigger {
  EXPIRY_1_DAY = '1 Day Before',
  EXPIRY_1_WEEK = '1 Week Before',
  EXPIRY_1_MONTH = '1 Month Before',
  CUSTOM = 'Custom',
  DMS_CHECK_IN = 'DMS Check-In Required'
}

export enum TimeUnit {
  DAYS = 'Days',
  WEEKS = 'Weeks',
  MONTHS = 'Months',
  YEARS = 'Years'
}

// A single preference rule (e.g., "Send SMS 30 days before")
export interface NotificationPreference {
  channels: NotificationChannel[];
  enabled: boolean;
  customAmount?: number;
  customUnit?: TimeUnit;
}

export interface NotificationChannelConfig {
  enabled: boolean;
  value: string; // email, phone number, or webhook URL
}

export interface NotificationSettings {
  // Global channel configuration (e.g. user's phone number)
  channels: Record<NotificationChannel, NotificationChannelConfig>;

  // Default rules per document type (e.g. "All Passports")
  defaults: Partial<Record<DocType, Partial<Record<NotificationTrigger, NotificationPreference>>>>;

  // Specific document overrides (DocID -> Trigger -> Preference)
  overrides: Record<string, Partial<Record<NotificationTrigger, NotificationPreference>>>;
}
