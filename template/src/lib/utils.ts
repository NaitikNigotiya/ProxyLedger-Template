import { Transaction, FriendStats, Semester } from '../types';

export const AVATAR_COLORS = [
  '#6C5CE7', // Primary Violet
  '#10B981', // Emerald Success
  '#F59E0B', // Amber Warning
  '#3B82F6', // Blue Info
  '#EC4899', // Pink
  '#8B5CF6', // Purple
  '#14B8A6', // Teal
  '#F97316'  // Orange
];

/**
 * Converts "YYYY-MM-DD" (e.g., "2026-06-25") to "DD MMM YYYY" (e.g., "25 Jun 2026")
 */
export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '';
  
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const year = parts[0];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    if (monthIndex >= 0 && monthIndex < 12 && !isNaN(day)) {
      return `${day} ${months[monthIndex]} ${year}`;
    }
  }

  // Fallback for full ISO strings or standard date strings
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return dateStr;
  
  return date.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Returns today's local date string formatted as "YYYY-MM-DD"
 */
export function getLocalDateStr(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes statistical standings and reliability metrics for a classmate
 */
export function computeFriendStats(friendId: string, transactions: Transaction[]): FriendStats {
  const friendTxs = transactions.filter(t => t.friendId === friendId);
  
  const given = friendTxs.filter(t => t.type === 'Given').length;
  const received = friendTxs.filter(t => t.type === 'Received').length;
  const balance = given - received;
  
  const total = given + received;
  const reliability = total === 0 ? 50 : Math.round((received / total) * 100);
  
  return { given, received, balance, reliability };
}

/**
 * Resolves a reliability score into visual labels and variants
 */
export function getReliabilityLabel(score: number): { text: string; variant: 'success' | 'warning' | 'danger' } {
  if (score >= 60) {
    return { text: 'Reliable', variant: 'success' };
  } else if (score >= 35) {
    return { text: 'Fair', variant: 'warning' };
  } else {
    return { text: 'Freeloader', variant: 'danger' };
  }
}

/**
 * Returns a random color from the premium brand palette
 */
export function generateAvatarColor(): string {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

/**
 * Helper to safely extract milliseconds from various Timestamp formats
 */
function getTimestampMs(timestamp: any): number {
  if (!timestamp) return 0;
  if (typeof timestamp.toDate === 'function') {
    return timestamp.toDate().getTime();
  }
  if (typeof timestamp.toMillis === 'function') {
    return timestamp.toMillis();
  }
  if (timestamp.seconds !== undefined) {
    return timestamp.seconds * 1000 + (timestamp.nanoseconds || 0) / 1000000;
  }
  if (timestamp instanceof Date) {
    return timestamp.getTime();
  }
  const parsed = Date.parse(timestamp);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Returns the most recently created semester that is neither locked nor archived
 */
export function getActiveSemester(semesters: Semester[]): Semester | null {
  const activeSemesters = semesters.filter(s => !s.isLocked && !s.isArchived);
  if (activeSemesters.length === 0) return null;
  
  return activeSemesters.reduce((latest, current) => {
    if (!latest) return current;
    const latestTime = getTimestampMs(latest.createdAt);
    const currentTime = getTimestampMs(current.createdAt);
    return currentTime > latestTime ? current : latest;
  }, null as Semester | null);
}

// Keep a fallback export for legacy usage of old utility function names if any
export const formatDate = formatDisplayDate;
export const getRandomAvatarColor = generateAvatarColor;
export const getReliabilityDetails = (reliability: number) => {
  const details = getReliabilityLabel(reliability);
  return { label: details.text, status: details.variant };
};
export const getInitials = (name: string): string => {
  if (!name) return '?';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word[0])
    .join('')
    .toUpperCase();
};
