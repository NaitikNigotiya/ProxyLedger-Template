import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { 
  signInWithPopup, 
  signOut as firebaseSignOut, 
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { 
  collection, 
  doc, 
  onSnapshot, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  getDoc,
  writeBatch,
  DocumentData
} from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../firebase';
import { Friend, Subject, Semester, SemesterSubject, Transaction, UserProfile } from '../types';
import { getRandomAvatarColor } from '../lib/utils';

interface ProxyContextType {
  // Auth
  user: User | null;
  loading: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  localLogin: (name: string, email: string) => void;
  
  // Mode
  isFirebaseMode: boolean;
  
  // Data State
  friends: Friend[];
  subjects: Subject[];
  semesters: Semester[];
  transactions: Transaction[];
  allTransactions: Transaction[];
  semesterSubjects: SemesterSubject[];
  
  // App Settings
  appSettings: UserProfile;
  updateAppSettings: (updates: Partial<UserProfile>) => Promise<void>;
  
  // Selected Semester filter
  selectedSemesterId: string | 'all';
  setSelectedSemesterId: (id: string | 'all') => void;

  // CRUD Actions
  addFriend: (name: string, colorAvatar: string) => Promise<string>;
  updateFriend: (id: string, updates: Partial<Friend>) => Promise<void>;
  deleteFriend: (id: string) => Promise<void>;
  
  addSubject: (name: string, code?: string) => Promise<string>;
  updateSubject: (id: string, updates: { name: string; code?: string }) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  
  addSemester: (name: string) => Promise<string>;
  updateSemester: (id: string, updates: Partial<Semester>) => Promise<void>;
  deleteSemester: (id: string) => Promise<void>;
  
  addTransaction: (tx: Omit<Transaction, 'id'>) => Promise<string>;
  addBulkTransactions: (txs: Omit<Transaction, 'id'>[]) => Promise<string[]>;
  updateTransaction: (id: string, updates: Partial<Transaction>) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  duplicateTransaction: (id: string) => Promise<void>;
  
  assignSubjectToSemester: (semesterId: string, subjectId: string) => Promise<void>;
  unassignSubjectFromSemester: (semesterId: string, subjectId: string) => Promise<void>;
  
  // Data Portability
  exportData: () => string;
  importData: (jsonData: string) => Promise<boolean>;
  clearAllData: () => Promise<void>;
  seedMockDatabase: () => Promise<void>;
}

const ProxyContext = createContext<ProxyContextType | undefined>(undefined);

const DEFAULT_SETTINGS: UserProfile = {
  name: '',
  email: '',
  photoURL: '',
  darkMode: false,
  notificationsEnabled: true
};

export const ProxyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string | 'all'>('all');
  
  // Local state fallbacks (Offline / Local Mode cache)
  const [localFriends, setLocalFriends] = useState<Friend[]>([]);
  const [localSubjects, setLocalSubjects] = useState<Subject[]>([]);
  const [localSemesters, setLocalSemesters] = useState<Semester[]>([]);
  const [localTransactions, setLocalTransactions] = useState<Transaction[]>([]);
  const [localSemesterSubjects, setLocalSemesterSubjects] = useState<SemesterSubject[]>([]);
  const [appSettings, setAppSettings] = useState<UserProfile>(DEFAULT_SETTINGS);

  const isFirebaseMode = useMemo(() => {
    return !!(isFirebaseConfigured && db && auth);
  }, []);

  // Sync theme with DOM helper
  const applyTheme = (darkMode: boolean) => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else {
      root.classList.remove('dark');
      root.removeAttribute('data-theme');
    }
  };

  // --- LOCAL STORAGE SYNCRONIZERS (For Offline Fallbacks) ---
  useEffect(() => {
    if (!isFirebaseMode) {
      const storedFriends = localStorage.getItem('pl_friends');
      const storedSubjects = localStorage.getItem('pl_subjects');
      const storedSemesters = localStorage.getItem('pl_semesters');
      const storedTransactions = localStorage.getItem('pl_transactions');
      const storedSemesterSubjects = localStorage.getItem('pl_semester_subjects');
      const storedSettings = localStorage.getItem('pl_settings');
      const storedUser = localStorage.getItem('pl_user');

      if (storedFriends) setLocalFriends(JSON.parse(storedFriends));
      if (storedSubjects) setLocalSubjects(JSON.parse(storedSubjects));
      if (storedSemesters) setLocalSemesters(JSON.parse(storedSemesters));
      if (storedTransactions) setLocalTransactions(JSON.parse(storedTransactions));
      if (storedSemesterSubjects) setLocalSemesterSubjects(JSON.parse(storedSemesterSubjects));
      
      if (storedSettings) {
        const settings = JSON.parse(storedSettings);
        setAppSettings(settings);
        applyTheme(settings.darkMode);
      }
      
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
      setLoading(false);
    }
  }, [isFirebaseMode]);

  const saveToLocal = (key: string, data: any) => {
    localStorage.setItem(`pl_${key}`, JSON.stringify(data));
  };

  // --- FIREBASE AUTHENTICATION ---
  useEffect(() => {
    if (!isFirebaseMode || !auth) return;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setUser(firebaseUser);
      } else {
        setUser(null);
        setAppSettings(DEFAULT_SETTINGS);
      }
      setLoading(false);
    });

    return () => unsubscribeAuth();
  }, [isFirebaseMode]);

  // --- FIREBASE REALTIME SUBSCRIPTIONS & DATA SYNC ---
  useEffect(() => {
    if (!isFirebaseMode || !db || !user) return;

    const uid = user.uid;

    // 1. Sync User settings
    const userDocRef = doc(db, 'users', uid);
    const unsubscribeSettings = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const profile = data.profile || {};
        const mergedSettings = {
          name: profile.name || user.displayName || '',
          email: profile.email || user.email || '',
          photoURL: profile.photoURL || user.photoURL || '',
          darkMode: !!profile.darkMode,
          notificationsEnabled: profile.notificationsEnabled !== false
        };
        setAppSettings(mergedSettings);
        applyTheme(mergedSettings.darkMode);
      } else {
        // Init profile document on first login
        const initialProfile = {
          profile: {
            name: user.displayName || '',
            email: user.email || '',
            photoURL: user.photoURL || '',
            darkMode: false,
            notificationsEnabled: true
          }
        };
        setDoc(userDocRef, initialProfile);
        setAppSettings(initialProfile.profile);
        applyTheme(false);
      }
    });

    // 2. Sync Friends Subcollection
    const friendsRef = collection(db, 'users', uid, 'friends');
    const unsubscribeFriends = onSnapshot(friendsRef, (snapshot) => {
      const list: Friend[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Friend);
      });
      setLocalFriends(list);
    });

    // 3. Sync Subjects Subcollection
    const subjectsRef = collection(db, 'users', uid, 'subjects');
    const unsubscribeSubjects = onSnapshot(subjectsRef, (snapshot) => {
      const list: Subject[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Subject);
      });
      setLocalSubjects(list);
    });

    // 4. Sync Semesters Subcollection
    const semestersRef = collection(db, 'users', uid, 'semesters');
    const unsubscribeSemesters = onSnapshot(semestersRef, (snapshot) => {
      const list: Semester[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Semester);
      });
      setLocalSemesters(list);
    });

    // 5. Sync SemesterSubjects Subcollection
    const semesterSubjectsRef = collection(db, 'users', uid, 'semesterSubjects');
    const unsubscribeSemesterSubjects = onSnapshot(semesterSubjectsRef, (snapshot) => {
      const list: SemesterSubject[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as SemesterSubject);
      });
      setLocalSemesterSubjects(list);
    });

    // 6. Sync Transactions Subcollection
    const transactionsRef = collection(db, 'users', uid, 'transactions');
    const unsubscribeTransactions = onSnapshot(transactionsRef, (snapshot) => {
      const list: Transaction[] = [];
      snapshot.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Transaction);
      });
      // Sort by date descending
      list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setLocalTransactions(list);
    });

    return () => {
      unsubscribeSettings();
      unsubscribeFriends();
      unsubscribeSubjects();
      unsubscribeSemesters();
      unsubscribeSemesterSubjects();
      unsubscribeTransactions();
    };
  }, [isFirebaseMode, user]);

  // --- CLIENT-SIDE DERIVED COMPUTATIONS ---
  const allTransactions = localTransactions;

  const transactions = useMemo(() => {
    if (selectedSemesterId === 'all') return localTransactions;
    return localTransactions.filter(t => t.semesterId === selectedSemesterId);
  }, [localTransactions, selectedSemesterId]);

  const friends = useMemo(() => {
    return localFriends.map(friend => {
      const friendTxs = transactions.filter(t => t.friendId === friend.id);
      const totalGiven = friendTxs.filter(t => t.type === 'Given').reduce((sum, t) => sum + (t.quantity || 1), 0);
      const totalReceived = friendTxs.filter(t => t.type === 'Received').reduce((sum, t) => sum + (t.quantity || 1), 0);
      const balance = totalGiven - totalReceived;
      
      const lastTx = friendTxs[0];
      const lastActivity = lastTx ? lastTx.date : friend.lastActivity || new Date().toISOString().split('T')[0];
      const total = totalGiven + totalReceived;
      const reliability = total === 0 ? 50 : Math.round((totalReceived / total) * 100);

      return {
        ...friend,
        totalGiven,
        totalReceived,
        balance,
        lastActivity,
        reliability
      };
    });
  }, [localFriends, transactions]);

  const subjects = useMemo(() => {
    return localSubjects.map(subject => {
      const subjectTxs = transactions.filter(t => t.subjectId === subject.id);
      const givenCount = subjectTxs.filter(t => t.type === 'Given').reduce((sum, t) => sum + (t.quantity || 1), 0);
      const receivedCount = subjectTxs.filter(t => t.type === 'Received').reduce((sum, t) => sum + (t.quantity || 1), 0);
      const balance = givenCount - receivedCount;

      const assignedSemesters = localSemesterSubjects
        .filter(ss => ss.subjectId === subject.id)
        .map(ss => ss.semesterId);

      return {
        ...subject,
        givenCount,
        receivedCount,
        balance,
        totalTransactions: subjectTxs.length,
        assignedSemesters
      };
    });
  }, [localSubjects, localSemesterSubjects, transactions]);

  const semesters = useMemo(() => {
    return localSemesters.map(semester => {
      const semesterTxs = localTransactions.filter(t => t.semesterId === semester.id);
      const balance = semesterTxs.reduce((sum, t) => {
        const factor = t.type === 'Given' ? 1 : -1;
        return sum + (t.quantity || 1) * factor;
      }, 0);

      const subjectCount = localSemesterSubjects.filter(ss => ss.semesterId === semester.id).length;

      return {
        ...semester,
        balance,
        subjectCount,
        transactionCount: semesterTxs.length
      };
    });
  }, [localSemesters, localSemesterSubjects, localTransactions]);

  // --- AUTH ACTIONS ---
  const loginWithGoogle = async () => {
    if (isFirebaseMode && auth) {
      setLoading(true);
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (error) {
        console.error("Google Auth failed: ", error);
        alert("Authentication failed. Running in offline/local fallback.");
        setLoading(false);
      }
    } else {
      localLogin("Demo Owner", "owner@proxyledger.app");
    }
  };

  const localLogin = (name: string, email: string) => {
    const mockUser = {
      uid: 'local-owner-id',
      displayName: name,
      email: email,
      photoURL: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(email)}`,
    } as unknown as User;

    setUser(mockUser);
    const initialSettings: UserProfile = {
      name,
      email,
      photoURL: mockUser.photoURL || '',
      darkMode: false,
      notificationsEnabled: true
    };
    setAppSettings(initialSettings);
    applyTheme(false);
    
    localStorage.setItem('pl_user', JSON.stringify(mockUser));
    localStorage.setItem('pl_settings', JSON.stringify(initialSettings));
  };

  const logout = async () => {
    if (isFirebaseMode && auth) {
      await firebaseSignOut(auth);
    } else {
      setUser(null);
      setAppSettings(DEFAULT_SETTINGS);
      localStorage.removeItem('pl_user');
      localStorage.removeItem('pl_settings');
    }
  };

  // --- APP SETTINGS ACTIONS ---
  const updateAppSettings = async (updates: Partial<UserProfile>) => {
    const merged = { ...appSettings, ...updates };
    setAppSettings(merged);
    applyTheme(merged.darkMode);

    if (isFirebaseMode && db && user) {
      await updateDoc(doc(db, 'users', user.uid), {
        profile: merged
      });
    } else {
      saveToLocal('settings', merged);
    }
  };

  // --- CRUD FUNCTIONS ---
  const generateId = () => Math.random().toString(36).substring(2, 15);

  const addFriend = async (name: string, colorAvatar: string) => {
    const randomColor = colorAvatar || getRandomAvatarColor();
    const newFriend = {
      name,
      colorAvatar: randomColor,
      createdAt: new Date().toISOString()
    };

    if (isFirebaseMode && db && user) {
      const ref = collection(db, 'users', user.uid, 'friends');
      const docRef = doc(ref);
      await setDoc(docRef, newFriend);
      return docRef.id;
    } else {
      const id = generateId();
      const updated = [...localFriends, { id, ...newFriend }];
      setLocalFriends(updated);
      saveToLocal('friends', updated);
      return id;
    }
  };

  const updateFriend = async (id: string, updates: Partial<Friend>) => {
    // Exclude computed values
    const { totalGiven, totalReceived, balance, lastActivity, reliability, ...data } = updates;
    if (isFirebaseMode && db && user) {
      await updateDoc(doc(db, 'users', user.uid, 'friends', id), data);
    } else {
      const updated = localFriends.map(f => f.id === id ? { ...f, ...data } : f);
      setLocalFriends(updated);
      saveToLocal('friends', updated);
    }
  };

  const deleteFriend = async (id: string) => {
    if (isFirebaseMode && db && user) {
      await deleteDoc(doc(db, 'users', user.uid, 'friends', id));
      // Delete associated transactions
      const batch = writeBatch(db!);
      localTransactions.filter(t => t.friendId === id).forEach(t => {
        batch.delete(doc(db!, 'users', user.uid, 'transactions', t.id));
      });
      await batch.commit();
    } else {
      const updatedFriends = localFriends.filter(f => f.id !== id);
      const updatedTxs = localTransactions.filter(t => t.friendId !== id);
      setLocalFriends(updatedFriends);
      setLocalTransactions(updatedTxs);
      saveToLocal('friends', updatedFriends);
      saveToLocal('transactions', updatedTxs);
    }
  };

  const addSubject = async (name: string, code = '') => {
    const newSubject = {
      name,
      code,
      createdAt: new Date().toISOString()
    };

    if (isFirebaseMode && db && user) {
      const ref = collection(db, 'users', user.uid, 'subjects');
      const docRef = doc(ref);
      await setDoc(docRef, newSubject);
      return docRef.id;
    } else {
      const id = generateId();
      const updated = [...localSubjects, { id, ...newSubject }];
      setLocalSubjects(updated);
      saveToLocal('subjects', updated);
      return id;
    }
  };

  const updateSubject = async (id: string, updates: { name: string; code?: string }) => {
    if (isFirebaseMode && db && user) {
      await updateDoc(doc(db, 'users', user.uid, 'subjects', id), updates);
    } else {
      const updated = localSubjects.map(s => s.id === id ? { ...s, ...updates } : s);
      setLocalSubjects(updated);
      saveToLocal('subjects', updated);
    }
  };

  const deleteSubject = async (id: string) => {
    if (isFirebaseMode && db && user) {
      await deleteDoc(doc(db, 'users', user.uid, 'subjects', id));
      
      const batch = writeBatch(db!);
      // Delete associated assignments
      localSemesterSubjects.filter(ss => ss.subjectId === id).forEach(ss => {
        if (ss.id) batch.delete(doc(db!, 'users', user.uid, 'semesterSubjects', ss.id));
      });
      // Delete associated transactions
      localTransactions.filter(t => t.subjectId === id).forEach(t => {
        batch.delete(doc(db!, 'users', user.uid, 'transactions', t.id));
      });
      await batch.commit();
    } else {
      const updatedSubjects = localSubjects.filter(s => s.id !== id);
      const updatedAssignments = localSemesterSubjects.filter(ss => ss.subjectId !== id);
      const updatedTxs = localTransactions.filter(t => t.subjectId !== id);
      
      setLocalSubjects(updatedSubjects);
      setLocalSemesterSubjects(updatedAssignments);
      setLocalTransactions(updatedTxs);
      
      saveToLocal('subjects', updatedSubjects);
      saveToLocal('semester_subjects', updatedAssignments);
      saveToLocal('transactions', updatedTxs);
    }
  };

  const addSemester = async (name: string) => {
    const newSemester = {
      name,
      isLocked: false,
      isArchived: false,
      createdAt: new Date().toISOString(),
      order: localSemesters.length
    };

    if (isFirebaseMode && db && user) {
      const ref = collection(db, 'users', user.uid, 'semesters');
      const docRef = doc(ref);
      await setDoc(docRef, newSemester);
      return docRef.id;
    } else {
      const id = generateId();
      const updated = [...localSemesters, { id, ...newSemester }];
      setLocalSemesters(updated);
      saveToLocal('semesters', updated);
      return id;
    }
  };

  const updateSemester = async (id: string, updates: Partial<Semester>) => {
    const { subjectCount, transactionCount, balance, ...data } = updates;
    if (isFirebaseMode && db && user) {
      await updateDoc(doc(db, 'users', user.uid, 'semesters', id), data);
    } else {
      const updated = localSemesters.map(s => s.id === id ? { ...s, ...data } : s);
      setLocalSemesters(updated);
      saveToLocal('semesters', updated);
    }
  };

  const deleteSemester = async (id: string) => {
    if (isFirebaseMode && db && user) {
      await deleteDoc(doc(db, 'users', user.uid, 'semesters', id));
      
      const batch = writeBatch(db!);
      // Delete assignments
      localSemesterSubjects.filter(ss => ss.semesterId === id).forEach(ss => {
        if (ss.id) batch.delete(doc(db!, 'users', user.uid, 'semesterSubjects', ss.id));
      });
      // Delete transactions
      localTransactions.filter(t => t.semesterId === id).forEach(t => {
        batch.delete(doc(db!, 'users', user.uid, 'transactions', t.id));
      });
      await batch.commit();
    } else {
      const updatedSemesters = localSemesters.filter(s => s.id !== id);
      const updatedAssignments = localSemesterSubjects.filter(ss => ss.semesterId !== id);
      const updatedTxs = localTransactions.filter(t => t.semesterId !== id);

      setLocalSemesters(updatedSemesters);
      setLocalSemesterSubjects(updatedAssignments);
      setLocalTransactions(updatedTxs);

      saveToLocal('semesters', updatedSemesters);
      saveToLocal('semester_subjects', updatedAssignments);
      saveToLocal('transactions', updatedTxs);
    }
  };

  const addTransaction = async (tx: Omit<Transaction, 'id'>) => {
    const newTx = {
      ...tx,
      createdAt: new Date().toISOString()
    };

    if (isFirebaseMode && db && user) {
      const ref = collection(db, 'users', user.uid, 'transactions');
      const docRef = doc(ref);
      await setDoc(docRef, newTx);
      return docRef.id;
    } else {
      const id = generateId();
      const updated = [{ id, ...newTx }, ...localTransactions];
      setLocalTransactions(updated);
      saveToLocal('transactions', updated);
      return id;
    }
  };

  const addBulkTransactions = async (txs: Omit<Transaction, 'id'>[]) => {
    const timestamp = new Date().toISOString();
    const generatedIds: string[] = [];
    
    if (isFirebaseMode && db && user) {
      const batch = writeBatch(db);
      const ref = collection(db, 'users', user.uid, 'transactions');
      txs.forEach(tx => {
        const docRef = doc(ref);
        generatedIds.push(docRef.id);
        batch.set(docRef, { ...tx, createdAt: timestamp });
      });
      await batch.commit();
    } else {
      const newTxs: Transaction[] = txs.map(tx => {
        const id = generateId();
        generatedIds.push(id);
        return {
          id,
          ...tx,
          createdAt: timestamp
        };
      });
      const updated = [...newTxs, ...localTransactions];
      setLocalTransactions(updated);
      saveToLocal('transactions', updated);
    }
    return generatedIds;
  };

  const updateTransaction = async (id: string, updates: Partial<Transaction>) => {
    if (isFirebaseMode && db && user) {
      await updateDoc(doc(db, 'users', user.uid, 'transactions', id), updates);
    } else {
      const updated = localTransactions.map(t => t.id === id ? { ...t, ...updates } : t);
      setLocalTransactions(updated);
      saveToLocal('transactions', updated);
    }
  };

  const deleteTransaction = async (id: string) => {
    if (isFirebaseMode && db && user) {
      await deleteDoc(doc(db, 'users', user.uid, 'transactions', id));
    } else {
      const updated = localTransactions.filter(t => t.id !== id);
      setLocalTransactions(updated);
      saveToLocal('transactions', updated);
    }
  };

  const duplicateTransaction = async (id: string) => {
    const origin = localTransactions.find(t => t.id === id);
    if (!origin) return;

    const { id: _, createdAt: __, ...clone } = origin;
    await addTransaction(clone);
  };

  // --- SUBJECT-SEMESTER RELATIONSHIPS ---
  const assignSubjectToSemester = async (semesterId: string, subjectId: string) => {
    const exists = localSemesterSubjects.some(ss => ss.semesterId === semesterId && ss.subjectId === subjectId);
    if (exists) return;

    const newAssignment = { semesterId, subjectId };

    if (isFirebaseMode && db && user) {
      const ref = collection(db, 'users', user.uid, 'semesterSubjects');
      const docRef = doc(ref);
      await setDoc(docRef, newAssignment);
    } else {
      const id = generateId();
      const updated = [...localSemesterSubjects, { id, ...newAssignment }];
      setLocalSemesterSubjects(updated);
      saveToLocal('semester_subjects', updated);
    }
  };

  const unassignSubjectFromSemester = async (semesterId: string, subjectId: string) => {
    const assignment = localSemesterSubjects.find(ss => ss.semesterId === semesterId && ss.subjectId === subjectId);
    if (!assignment) return;

    // Guard: Prevent unassigning if active transactions exist for this subject in this term
    const hasActiveTransactions = localTransactions.some(
      t => t.semesterId === semesterId && t.subjectId === subjectId
    );

    if (hasActiveTransactions) {
      throw new Error("Cannot remove subject: it has active proxy transactions in this semester.");
    }

    if (isFirebaseMode && db && user && assignment.id) {
      await deleteDoc(doc(db, 'users', user.uid, 'semesterSubjects', assignment.id));
    } else {
      const updated = localSemesterSubjects.filter(ss => !(ss.semesterId === semesterId && ss.subjectId === subjectId));
      setLocalSemesterSubjects(updated);
      saveToLocal('semester_subjects', updated);
    }
  };

  // --- DATA PORTABILITY & SEEDING ---
  const exportData = () => {
    const exportObject = {
      friends: localFriends,
      subjects: localSubjects,
      semesters: localSemesters,
      transactions: localTransactions,
      semesterSubjects: localSemesterSubjects,
      version: '2.0.0'
    };
    return JSON.stringify(exportObject, null, 2);
  };

  const importData = async (jsonData: string) => {
    try {
      const imported = JSON.parse(jsonData);
      if (!imported.friends || !imported.subjects || !imported.transactions || !imported.semesters) {
        return false;
      }

      if (isFirebaseMode && db && user) {
        const uid = user.uid;
        const batch = writeBatch(db!);
        
        imported.friends.forEach((f: any) => {
          const { id, ...data } = f;
          batch.set(doc(db!, 'users', uid, 'friends', id || generateId()), data, { merge: true });
        });

        imported.subjects.forEach((s: any) => {
          const { id, ...data } = s;
          batch.set(doc(db!, 'users', uid, 'subjects', id || generateId()), data, { merge: true });
        });

        imported.semesters.forEach((sem: any) => {
          const { id, ...data } = sem;
          batch.set(doc(db!, 'users', uid, 'semesters', id || generateId()), data, { merge: true });
        });

        imported.transactions.forEach((t: any) => {
          const { id, ...data } = t;
          batch.set(doc(db!, 'users', uid, 'transactions', id || generateId()), data, { merge: true });
        });

        if (imported.semesterSubjects) {
          imported.semesterSubjects.forEach((ss: any) => {
            const { id, ...data } = ss;
            batch.set(doc(db!, 'users', uid, 'semesterSubjects', id || generateId()), data, { merge: true });
          });
        }

        await batch.commit();
      } else {
        // Local Cache
        setLocalFriends(imported.friends);
        setLocalSubjects(imported.subjects);
        setLocalSemesters(imported.semesters);
        setLocalTransactions(imported.transactions);
        setLocalSemesterSubjects(imported.semesterSubjects || []);
        
        saveToLocal('friends', imported.friends);
        saveToLocal('subjects', imported.subjects);
        saveToLocal('semesters', imported.semesters);
        saveToLocal('transactions', imported.transactions);
        saveToLocal('semester_subjects', imported.semesterSubjects || []);
      }
      return true;
    } catch (error) {
      console.error("JSON import error: ", error);
      return false;
    }
  };

  const clearAllData = async () => {
    if (isFirebaseMode && db && user) {
      const uid = user.uid;
      const batch = writeBatch(db!);
      
      localTransactions.forEach(t => batch.delete(doc(db!, 'users', uid, 'transactions', t.id)));
      localFriends.forEach(f => batch.delete(doc(db!, 'users', uid, 'friends', f.id)));
      localSubjects.forEach(s => batch.delete(doc(db!, 'users', uid, 'subjects', s.id)));
      localSemesters.forEach(sem => batch.delete(doc(db!, 'users', uid, 'semesters', sem.id)));
      localSemesterSubjects.forEach(ss => {
        if (ss.id) batch.delete(doc(db!, 'users', uid, 'semesterSubjects', ss.id));
      });

      await batch.commit();
    } else {
      setLocalFriends([]);
      setLocalSubjects([]);
      setLocalSemesters([]);
      setLocalTransactions([]);
      setLocalSemesterSubjects([]);
      
      localStorage.removeItem('pl_friends');
      localStorage.removeItem('pl_subjects');
      localStorage.removeItem('pl_semesters');
      localStorage.removeItem('pl_transactions');
      localStorage.removeItem('pl_semester_subjects');
    }
  };

  const seedMockDatabase = async () => {
    await clearAllData();

    const s1Id = generateId();
    const s2Id = generateId();
    const s3Id = generateId();
    const s4Id = generateId();

    const sem5Id = generateId();
    const sem4Id = generateId();

    const mockSemesters = [
      { id: sem5Id, name: 'Semester 5 (Autumn 2026)', isLocked: false, isArchived: false, createdAt: new Date().toISOString(), order: 0 },
      { id: sem4Id, name: 'Semester 4 (Spring 2026)', isLocked: true, isArchived: true, createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 60).toISOString(), order: 1 }
    ];

    const f1Id = generateId();
    const f2Id = generateId();
    const f3Id = generateId();
    const f4Id = generateId();
    const f5Id = generateId();

    const mockFriends = [
      { id: f1Id, name: 'Rahul Sharma', colorAvatar: '#6C5CE7', createdAt: new Date().toISOString() },
      { id: f2Id, name: 'Priya Patel', colorAvatar: '#10B981', createdAt: new Date().toISOString() },
      { id: f3Id, name: 'Aman Gupta', colorAvatar: '#3B82F6', createdAt: new Date().toISOString() },
      { id: f4Id, name: 'Sneha Reddy', colorAvatar: '#EC4899', createdAt: new Date().toISOString() },
      { id: f5Id, name: 'Vikram Singh', colorAvatar: '#EF4444', createdAt: new Date().toISOString() }
    ];

    const mockSubjects = [
      { id: s1Id, name: 'DBMS (Database Management)', code: 'CS301', createdAt: new Date().toISOString() },
      { id: s2Id, name: 'Computer Networks (CN)', code: 'CS302', createdAt: new Date().toISOString() },
      { id: s3Id, name: 'Operating Systems (OS)', code: 'CS303', createdAt: new Date().toISOString() },
      { id: s4Id, name: 'Theory of Computation (TOC)', code: 'CS304', createdAt: new Date().toISOString() }
    ];

    const mockAssignments = [
      { id: generateId(), semesterId: sem5Id, subjectId: s1Id },
      { id: generateId(), semesterId: sem5Id, subjectId: s2Id },
      { id: generateId(), semesterId: sem5Id, subjectId: s3Id },
      { id: generateId(), semesterId: sem5Id, subjectId: s4Id },
      { id: generateId(), semesterId: sem4Id, subjectId: s1Id },
      { id: generateId(), semesterId: sem4Id, subjectId: s2Id },
      { id: generateId(), semesterId: sem4Id, subjectId: s3Id }
    ];

    const daysAgo = (num: number) => {
      const d = new Date();
      d.setDate(d.getDate() - num);
      return d.toISOString().split('T')[0];
    };

    const mockTxs: Omit<Transaction, 'id'>[] = [
      // Semester 5 (Active)
      { date: daysAgo(1), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem5Id, type: 'Given', notes: 'Took morning lecture for Rahul', quantity: 1 },
      { date: daysAgo(2), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem5Id, type: 'Given', notes: 'Covered DBMS lab session', quantity: 1 },
      { date: daysAgo(2), friendId: f3Id, friendName: 'Aman Gupta', subjectId: s2Id, subjectName: 'Computer Networks (CN)', semesterId: sem5Id, type: 'Given', notes: 'Attended CN class (Aman went out)', quantity: 1 },
      { date: daysAgo(3), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem5Id, type: 'Given', notes: 'OS Lecture proxy exchange', quantity: 1 },
      { date: daysAgo(4), friendId: f5Id, friendName: 'Vikram Singh', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem5Id, type: 'Received', notes: 'Vikram attended OS morning class for me', quantity: 1 },
      { date: daysAgo(5), friendId: f2Id, friendName: 'Priya Patel', subjectId: s2Id, subjectName: 'Computer Networks (CN)', semesterId: sem5Id, type: 'Received', notes: 'Priya marked CN lab proxy', quantity: 1 },
      { date: daysAgo(6), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem5Id, type: 'Given', notes: 'Rahul DBMS class', quantity: 1 },
      { date: daysAgo(7), friendId: f3Id, friendName: 'Aman Gupta', subjectId: s4Id, subjectName: 'Theory of Computation (TOC)', semesterId: sem5Id, type: 'Given', notes: 'Aman TOC class proxy', quantity: 1 },
      { date: daysAgo(8), friendId: f5Id, friendName: 'Vikram Singh', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem5Id, type: 'Received', notes: 'Vikram DBMS proxy', quantity: 1 },
      { date: daysAgo(9), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s2Id, subjectName: 'Computer Networks (CN)', semesterId: sem5Id, type: 'Given', notes: 'Rahul CN proxy', quantity: 1 },
      { date: daysAgo(10), friendId: f4Id, friendName: 'Sneha Reddy', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem5Id, type: 'Given', notes: 'Sneha DBMS proxy (exchange)', quantity: 1 },
      { date: daysAgo(11), friendId: f4Id, friendName: 'Sneha Reddy', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem5Id, type: 'Received', notes: 'Sneha marked DBMS class for me', quantity: 1 },
      { date: daysAgo(12), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem5Id, type: 'Given', notes: 'Rahul OS proxy', quantity: 1 },
      { date: daysAgo(14), friendId: f3Id, friendName: 'Aman Gupta', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem5Id, type: 'Given', notes: 'Aman OS lecture', quantity: 1 },
      { date: daysAgo(15), friendId: f5Id, friendName: 'Vikram Singh', subjectId: s4Id, subjectName: 'Theory of Computation (TOC)', semesterId: sem5Id, type: 'Received', notes: 'Vikram marked TOC proxy', quantity: 1 },
      
      // Semester 4 (Archived)
      { date: daysAgo(40), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem4Id, type: 'Given', notes: 'Semester 4 DBMS Rahul proxy', quantity: 1 },
      { date: daysAgo(41), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem4Id, type: 'Given', notes: 'Rahul DBMS proxy', quantity: 1 },
      { date: daysAgo(42), friendId: f2Id, friendName: 'Priya Patel', subjectId: s2Id, subjectName: 'Computer Networks (CN)', semesterId: sem4Id, type: 'Received', notes: 'Priya CN class proxy', quantity: 1 },
      { date: daysAgo(44), friendId: f3Id, friendName: 'Aman Gupta', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem4Id, type: 'Given', notes: 'Aman OS proxy', quantity: 1 },
      { date: daysAgo(45), friendId: f5Id, friendName: 'Vikram Singh', subjectId: s2Id, subjectName: 'Computer Networks (CN)', semesterId: sem4Id, type: 'Received', notes: 'Vikram CN class', quantity: 1 },
      { date: daysAgo(46), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem4Id, type: 'Received', notes: 'Rahul OS proxy for me', quantity: 1 },
      { date: daysAgo(48), friendId: f1Id, friendName: 'Rahul Sharma', subjectId: s1Id, subjectName: 'DBMS (Database Management)', semesterId: sem4Id, type: 'Given', notes: 'Rahul DBMS proxy exchange', quantity: 1 },
      { date: daysAgo(50), friendId: f5Id, friendName: 'Vikram Singh', subjectId: s3Id, subjectName: 'Operating Systems (OS)', semesterId: sem4Id, type: 'Received', notes: 'Vikram OS proxy for me', quantity: 1 }
    ];

    if (isFirebaseMode && db && user) {
      const uid = user.uid;
      const batch = writeBatch(db!);
      
      mockSemesters.forEach(sem => {
        batch.set(doc(db!, 'users', uid, 'semesters', sem.id), {
          name: sem.name,
          isLocked: sem.isLocked,
          isArchived: sem.isArchived,
          order: sem.order
        });
      });

      mockFriends.forEach(f => {
        batch.set(doc(db!, 'users', uid, 'friends', f.id), {
          name: f.name,
          colorAvatar: f.colorAvatar
        });
      });

      mockSubjects.forEach(s => {
        batch.set(doc(db!, 'users', uid, 'subjects', s.id), {
          name: s.name,
          code: s.code
        });
      });

      mockAssignments.forEach(ss => {
        batch.set(doc(db!, 'users', uid, 'semesterSubjects', ss.id), {
          semesterId: ss.semesterId,
          subjectId: ss.subjectId
        });
      });

      mockTxs.forEach(tx => {
        const ref = collection(db!, 'users', uid, 'transactions');
        batch.set(doc(ref), tx);
      });

      await batch.commit();
    } else {
      // Local
      const sTxs = mockTxs.map(tx => ({ id: generateId(), ...tx }));
      setLocalSemesters(mockSemesters);
      setLocalFriends(mockFriends);
      setLocalSubjects(mockSubjects);
      setLocalSemesterSubjects(mockAssignments);
      setLocalTransactions(sTxs);

      saveToLocal('semesters', mockSemesters);
      saveToLocal('friends', mockFriends);
      saveToLocal('subjects', mockSubjects);
      saveToLocal('semester_subjects', mockAssignments);
      saveToLocal('transactions', sTxs);
    }
  };

  return (
    <ProxyContext.Provider value={{
      user,
      loading,
      loginWithGoogle,
      logout,
      localLogin,
      isFirebaseMode,
      friends,
      subjects,
      semesters,
      transactions,
      allTransactions,
      semesterSubjects: localSemesterSubjects,
      appSettings,
      updateAppSettings,
      selectedSemesterId,
      setSelectedSemesterId,
      addFriend,
      updateFriend,
      deleteFriend,
      addSubject,
      updateSubject,
      deleteSubject,
      addSemester,
      updateSemester,
      deleteSemester,
      addTransaction,
      addBulkTransactions,
      updateTransaction,
      deleteTransaction,
      duplicateTransaction,
      assignSubjectToSemester,
      unassignSubjectFromSemester,
      exportData,
      importData,
      clearAllData,
      seedMockDatabase
    }}>
      {children}
    </ProxyContext.Provider>
  );
};

export const useProxy = () => {
  const context = useContext(ProxyContext);
  if (context === undefined) {
    throw new Error('useProxy must be used within a ProxyProvider');
  }
  return context;
};
