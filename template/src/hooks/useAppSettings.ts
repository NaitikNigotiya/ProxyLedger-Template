import { useState, useEffect } from 'react';
import { 
  doc, 
  onSnapshot, 
  collection, 
  getDocs, 
  writeBatch,
  setDoc,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';
import { useAuth } from './useAuth';
import { updateProfile as fsUpdateProfile } from '../lib/firestore';

const defaultProfile: UserProfile = {
  name: 'Proxy Owner',
  email: '',
  photoURL: '',
  darkMode: false,
  notificationsEnabled: true
};

export function useAppSettings(uidParam?: string) {
  const { user } = useAuth();
  const resolvedUid = uidParam || user?.uid || '';

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // States to cache data for synchronous export
  const [friends, setFriends] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [semesters, setSemesters] = useState<any[]>([]);
  const [semesterSubjects, setSemesterSubjects] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);

  // 1. Listen to Profile document
  useEffect(() => {
    if (!resolvedUid) {
      setProfile(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const docRef = doc(db, 'users', resolvedUid, 'profile', 'data');

    const unsubscribe = onSnapshot(docRef, (snapshot) => {
      if (snapshot.exists()) {
        setProfile(snapshot.data() as UserProfile);
      } else {
        setProfile(null);
      }
      setLoading(false);
    }, (err) => {
      console.error('Error listening to app settings:', err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 2. Listen to all other collections for synchronous export
  useEffect(() => {
    if (!resolvedUid) {
      setFriends([]);
      setSubjects([]);
      setSemesters([]);
      setSemesterSubjects([]);
      setTransactions([]);
      setNotifications([]);
      return;
    }

    const unsubscribes = [
      onSnapshot(collection(db, 'users', resolvedUid, 'friends'), (snap) => {
        setFriends(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }),
      onSnapshot(collection(db, 'users', resolvedUid, 'subjects'), (snap) => {
        setSubjects(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }),
      onSnapshot(collection(db, 'users', resolvedUid, 'semesters'), (snap) => {
        setSemesters(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }),
      onSnapshot(collection(db, 'users', resolvedUid, 'semesterSubjects'), (snap) => {
        setSemesterSubjects(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }),
      onSnapshot(collection(db, 'users', resolvedUid, 'transactions'), (snap) => {
        setTransactions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      }),
      onSnapshot(collection(db, 'users', resolvedUid, 'notifications'), (snap) => {
        setNotifications(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      })
    ];

    return () => {
      unsubscribes.forEach(unsub => unsub());
    };
  }, [resolvedUid]);

  // 3. Synchronize dark mode class on document element
  useEffect(() => {
    const isDark = profile ? profile.darkMode : false;
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.removeAttribute('data-theme');
    }
  }, [profile?.darkMode]);

  // CRUD bound to current user
  const updateAppSettings = async (updates: Partial<UserProfile>) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsUpdateProfile(resolvedUid, updates);
  };

  // Seed the Firestore database with realistic mock data
  const seedMockDatabase = async () => {
    if (!resolvedUid) throw new Error('No authenticated user');

    const batch = writeBatch(db);

    // a. Create Semesters
    const sem5Ref = doc(collection(db, 'users', resolvedUid, 'semesters'));
    const sem6Ref = doc(collection(db, 'users', resolvedUid, 'semesters'));
    batch.set(sem5Ref, { name: 'Semester 5', order: 1, isLocked: true, isArchived: false, createdAt: serverTimestamp() });
    batch.set(sem6Ref, { name: 'Semester 6', order: 2, isLocked: false, isArchived: false, createdAt: serverTimestamp() });

    // b. Create Subjects
    const subDbRef = doc(collection(db, 'users', resolvedUid, 'subjects'));
    const subTocRef = doc(collection(db, 'users', resolvedUid, 'subjects'));
    const subSeRef = doc(collection(db, 'users', resolvedUid, 'subjects'));
    const subCnRef = doc(collection(db, 'users', resolvedUid, 'subjects'));

    batch.set(subDbRef, { name: 'Database Management Systems', code: 'CS-501', createdAt: serverTimestamp() });
    batch.set(subTocRef, { name: 'Theory of Computation', code: 'CS-502', createdAt: serverTimestamp() });
    batch.set(subSeRef, { name: 'Software Engineering', code: 'CS-503', createdAt: serverTimestamp() });
    batch.set(subCnRef, { name: 'Computer Networks', code: 'CS-601', createdAt: serverTimestamp() });

    // c. Link Semester and Subjects
    const rel1 = doc(collection(db, 'users', resolvedUid, 'semesterSubjects'));
    const rel2 = doc(collection(db, 'users', resolvedUid, 'semesterSubjects'));
    const rel3 = doc(collection(db, 'users', resolvedUid, 'semesterSubjects'));
    const rel4 = doc(collection(db, 'users', resolvedUid, 'semesterSubjects'));

    batch.set(rel1, { semesterId: sem5Ref.id, subjectId: subDbRef.id });
    batch.set(rel2, { semesterId: sem5Ref.id, subjectId: subTocRef.id });
    batch.set(rel3, { semesterId: sem5Ref.id, subjectId: subSeRef.id });
    batch.set(rel4, { semesterId: sem6Ref.id, subjectId: subCnRef.id });

    // d. Create Friends
    const friendNaitik = doc(collection(db, 'users', resolvedUid, 'friends'));
    const friendRohan = doc(collection(db, 'users', resolvedUid, 'friends'));
    const friendPriya = doc(collection(db, 'users', resolvedUid, 'friends'));
    const friendKaran = doc(collection(db, 'users', resolvedUid, 'friends'));

    batch.set(friendNaitik, { name: 'Naitik Nigotiya', avatarColor: '#6C5CE7', createdAt: serverTimestamp() });
    batch.set(friendRohan, { name: 'Rohan Sharma', avatarColor: '#10B981', createdAt: serverTimestamp() });
    batch.set(friendPriya, { name: 'Priya Patel', avatarColor: '#F59E0B', createdAt: serverTimestamp() });
    batch.set(friendKaran, { name: 'Karan Malhotra', avatarColor: '#3B82F6', createdAt: serverTimestamp() });

    // e. Create Transactions
    const tx1 = doc(collection(db, 'users', resolvedUid, 'transactions'));
    const tx2 = doc(collection(db, 'users', resolvedUid, 'transactions'));
    const tx3 = doc(collection(db, 'users', resolvedUid, 'transactions'));
    const tx4 = doc(collection(db, 'users', resolvedUid, 'transactions'));
    const tx5 = doc(collection(db, 'users', resolvedUid, 'transactions'));
    const tx6 = doc(collection(db, 'users', resolvedUid, 'transactions'));

    batch.set(tx1, {
      date: '2026-05-12',
      friendId: friendRohan.id,
      friendName: 'Rohan Sharma',
      subjectId: subDbRef.id,
      subjectName: 'Database Management Systems',
      semesterId: sem5Ref.id,
      semesterName: 'Semester 5',
      type: 'Given',
      notes: 'Lec 1 proxy',
      createdAt: serverTimestamp()
    });

    batch.set(tx2, {
      date: '2026-05-14',
      friendId: friendRohan.id,
      friendName: 'Rohan Sharma',
      subjectId: subDbRef.id,
      subjectName: 'Database Management Systems',
      semesterId: sem5Ref.id,
      semesterName: 'Semester 5',
      type: 'Received',
      notes: 'Returned proxy',
      createdAt: serverTimestamp()
    });

    batch.set(tx3, {
      date: '2026-05-20',
      friendId: friendPriya.id,
      friendName: 'Priya Patel',
      subjectId: subTocRef.id,
      subjectName: 'Theory of Computation',
      semesterId: sem5Ref.id,
      semesterName: 'Semester 5',
      type: 'Given',
      notes: 'Helped her in class',
      createdAt: serverTimestamp()
    });

    batch.set(tx4, {
      date: '2026-05-22',
      friendId: friendPriya.id,
      friendName: 'Priya Patel',
      subjectId: subSeRef.id,
      subjectName: 'Software Engineering',
      semesterId: sem5Ref.id,
      semesterName: 'Semester 5',
      type: 'Given',
      notes: 'Proxy marked',
      createdAt: serverTimestamp()
    });

    batch.set(tx5, {
      date: '2026-06-10',
      friendId: friendNaitik.id,
      friendName: 'Naitik Nigotiya',
      subjectId: subCnRef.id,
      subjectName: 'Computer Networks',
      semesterId: sem6Ref.id,
      semesterName: 'Semester 6',
      type: 'Given',
      notes: 'Morning lecture proxy',
      createdAt: serverTimestamp()
    });

    batch.set(tx6, {
      date: '2026-06-15',
      friendId: friendKaran.id,
      friendName: 'Karan Malhotra',
      subjectId: subCnRef.id,
      subjectName: 'Computer Networks',
      semesterId: sem6Ref.id,
      semesterName: 'Semester 6',
      type: 'Received',
      notes: 'I was sick',
      createdAt: serverTimestamp()
    });

    // f. Create Notifications
    const notif = doc(collection(db, 'users', resolvedUid, 'notifications'));
    batch.set(notif, {
      text: 'Welcome to ProxyLedger V2! Your accountability ledger is active.',
      time: 'Just now',
      read: false,
      createdAt: serverTimestamp()
    });

    await batch.commit();
  };

  // Delete all data for this user
  const clearAllData = async () => {
    if (!resolvedUid) throw new Error('No authenticated user');

    const collectionsToClear = [
      'transactions',
      'friends',
      'subjects',
      'semesters',
      'semesterSubjects',
      'notifications'
    ];

    for (const colName of collectionsToClear) {
      const colRef = collection(db, 'users', resolvedUid, colName);
      const snapshot = await getDocs(colRef);
      
      const batch = writeBatch(db);
      snapshot.docs.forEach((docSnap) => {
        batch.delete(docSnap.ref);
      });
      await batch.commit();
    }

    // Reset profile doc to default values
    const profileDocRef = doc(db, 'users', resolvedUid, 'profile', 'data');
    await setDoc(profileDocRef, {
      name: user?.displayName || 'Proxy Owner',
      email: user?.email || '',
      photoURL: user?.photoURL || '',
      darkMode: false,
      notificationsEnabled: true,
      createdAt: serverTimestamp()
    });
  };

  // Synchronous JSON export string builder
  const exportData = (): string => {
    return JSON.stringify({
      transactions,
      friends,
      subjects,
      semesters,
      semesterSubjects,
      notifications
    }, null, 2);
  };

  // JSON import utility from string backup
  const importData = async (jsonString: string): Promise<boolean> => {
    if (!resolvedUid) throw new Error('No authenticated user');
    if (!jsonString || typeof jsonString !== 'string') return false;

    try {
      const jsonData = JSON.parse(jsonString);
      if (!jsonData || typeof jsonData !== 'object') return false;

      const collectionsToImport = [
        'transactions',
        'friends',
        'subjects',
        'semesters',
        'semesterSubjects',
        'notifications'
      ];

      // Perform a validation check
      const hasValidKeys = collectionsToImport.some(k => Array.isArray(jsonData[k]));
      if (!hasValidKeys) return false;

      for (const colName of collectionsToImport) {
        if (Array.isArray(jsonData[colName])) {
          const colRef = collection(db, 'users', resolvedUid, colName);
          const batch = writeBatch(db);
          
          jsonData[colName].forEach((item: any) => {
            const { id, ...rest } = item;
            const docRef = id ? doc(colRef, id) : doc(colRef);
            batch.set(docRef, {
              ...rest,
              createdAt: item.createdAt || serverTimestamp()
            });
          });
          
          await batch.commit();
        }
      }

      return true;
    } catch (e) {
      console.error('Failed to import backup data:', e);
      return false;
    }
  };

  return {
    appSettings: profile || defaultProfile,
    profile: profile || defaultProfile,
    loading,
    updateAppSettings,
    seedMockDatabase,
    clearAllData,
    exportData,
    importData
  };
}
export default useAppSettings;
