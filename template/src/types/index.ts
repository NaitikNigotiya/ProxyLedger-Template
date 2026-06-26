export interface Friend {
  id: string;
  name: string;
  avatarColor?: string; // made optional for backward compatibility
  colorAvatar?: string; // support legacy naming
  photoURL?: string; // support avatar images
  createdAt?: any;
  nickname?: string;
  totalGiven?: number;
  totalReceived?: number;
  balance?: number;
  lastActivity?: string;
  reliability?: number;
}

export interface Subject {
  id: string;
  name: string;
  code?: string; // made optional for backward compatibility
  createdAt?: any;
  givenCount?: number;
  receivedCount?: number;
  balance?: number;
  totalTransactions?: number;
  assignedSemesters?: string[];
}

export interface Semester {
  id: string;
  name: string;
  isLocked: boolean;
  isArchived: boolean;
  createdAt?: any;
  order: number;
  subjectCount?: number;
  transactionCount?: number;
  balance?: number;
}

export interface SemesterSubject {
  id?: string;
  semesterId: string;
  subjectId: string;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  friendId: string;
  friendName: string;
  subjectId: string;
  subjectName: string;
  semesterId: string;
  semesterName?: string; // made optional for backward compatibility
  type: 'Given' | 'Received';
  notes: string;
  createdAt?: any;
  quantity?: number;
}

export interface Notification {
  id: string;
  text: string;
  time: string;
  read: boolean;
  createdAt?: any;
}

export interface UserProfile {
  name: string;
  email: string;
  photoURL: string;
  darkMode: boolean;
  notificationsEnabled: boolean;
}

export interface FriendStats {
  given: number;
  received: number;
  balance: number;
  reliability: number;
}
