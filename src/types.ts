export type Role = "ADMIN" | "GUARD";
export type GuestStatus = "PENDING" | "ARRIVED";

export interface UserRecord {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  username: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  role: Role;
  createdAt?: string;
  updatedAt?: string;
}

export interface GuestRecord {
  id: string;
  uid: string;
  firstName: string;
  lastName: string;
  fullName: string;
  department: string;
  roleTitle: string;
  mobileNumber: string | null;
  status: GuestStatus;
  checkedInAt: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EventRecord {
  id: string;
  name: string;
  startsAt: string;
  createdAt?: string;
  updatedAt?: string;
  createdById: string;
  createdBy?: UserRecord;
  guests: GuestRecord[];
}

export interface StoredAuthSession {
  token: string;
  currentUser: UserRecord;
}

export interface NewAccountInput {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  role: Role;
}

export interface UpdateAccountInput extends NewAccountInput {
  password?: string;
}

export interface NewEventInput {
  name: string;
  date: string;
  time: string;
}

export interface NewGuestInput {
  firstName: string;
  lastName: string;
  department: string;
  roleTitle: string;
  mobileNumber: string;
}

export interface GuestImportInput {
  firstName: string;
  lastName: string;
  department: string;
  roleTitle: string;
  mobileNumber: string;
}

export interface LoginResult {
  token: string;
  user: UserRecord;
}

export interface CreateAccountResult {
  user: UserRecord;
  temporaryPassword: string;
}
