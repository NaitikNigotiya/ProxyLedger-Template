import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { Notification } from '../types';

/**
 * Safely extracts milliseconds from various Firestore/local Timestamp formats for sorting.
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

export function useNotifications(uid: string) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) {
      setNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    const colRef = collection(db, 'users', uid, 'notifications');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const items: Notification[] = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as Notification));

      // Sort by createdAt descending
      items.sort((a, b) => {
        const timeA = getTimestampMs(a.createdAt);
        const timeB = getTimestampMs(b.createdAt);
        return timeB - timeA;
      });

      const unread = items.filter(n => !n.read).length;

      setNotifications(items);
      setUnreadCount(unread);
      setLoading(false);
    }, (err) => {
      console.error('Error in useNotifications onSnapshot:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [uid]);

  return { notifications, unreadCount, loading };
}
export default useNotifications;
