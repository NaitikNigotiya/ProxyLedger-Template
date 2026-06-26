import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  getDocs, 
  writeBatch,
  query,
  where,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import { Friend, Subject, Semester, Transaction, Notification, UserProfile } from '../types';

// ============================================================================
// FRIENDS CRUD
// ============================================================================

export async function addFriend(
  uid: string, 
  friend: { name: string; avatarColor?: string }
): Promise<string> {
  const colRef = collection(db, 'users', uid, 'friends');
  const docRef = await addDoc(colRef, {
    name: friend.name,
    avatarColor: friend.avatarColor || '#6C5CE7',
    createdAt: serverTimestamp()
  });
  return docRef.id;
}

export async function updateFriend(
  uid: string, 
  friendId: string, 
  friend: { name: string }
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'friends', friendId);
  await updateDoc(docRef, { name: friend.name });
}

export async function deleteFriend(uid: string, friendId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'friends', friendId);
  await deleteDoc(docRef);
}

// ============================================================================
// SUBJECTS CRUD
// ============================================================================

export async function addSubject(
  uid: string, 
  subject: { name: string; code?: string }
): Promise<string> {
  const colRef = collection(db, 'users', uid, 'subjects');
  const docRef = await addDoc(colRef, {
    name: subject.name,
    code: subject.code || '',
    createdAt: serverTimestamp()
  });
  return docRef.id;
}

export async function updateSubject(
  uid: string, 
  subjectId: string, 
  subject: { name: string; code?: string }
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'subjects', subjectId);
  await updateDoc(docRef, {
    name: subject.name,
    code: subject.code || ''
  });
}

export async function deleteSubject(uid: string, subjectId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'subjects', subjectId);
  await deleteDoc(docRef);
}

// ============================================================================
// SEMESTERS CRUD
// ============================================================================

export async function addSemester(
  uid: string, 
  semester: { name: string; order: number }
): Promise<string> {
  const colRef = collection(db, 'users', uid, 'semesters');
  const docRef = await addDoc(colRef, {
    name: semester.name,
    order: semester.order,
    isLocked: false,
    isArchived: false,
    createdAt: serverTimestamp()
  });
  return docRef.id;
}

export async function updateSemester(
  uid: string, 
  semesterId: string, 
  semester: Partial<Semester>
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'semesters', semesterId);
  const updateData = { ...semester };
  
  // Clean up read-only or metadata keys that shouldn't be written directly
  delete updateData.id;
  delete updateData.createdAt;
  
  await updateDoc(docRef, updateData);
}

export async function deleteSemester(uid: string, semesterId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'semesters', semesterId);
  await deleteDoc(docRef);
}

// ============================================================================
// SEMESTER-SUBJECTS RELATIONSHIP (JOIN TABLE)
// ============================================================================

export async function setSemesterSubjects(
  uid: string, 
  subjectId: string, 
  semesterIds: string[]
): Promise<void> {
  const colRef = collection(db, 'users', uid, 'semesterSubjects');
  
  // Query all existing associations for this subjectId
  const q = query(colRef, where('subjectId', '==', subjectId));
  const snapshot = await getDocs(q);
  
  const batch = writeBatch(db);
  
  // 1. Delete existing associations
  snapshot.docs.forEach((docSnap) => {
    batch.delete(docSnap.ref);
  });
  
  // 2. Add new associations
  semesterIds.forEach((semesterId) => {
    const newDocRef = doc(colRef);
    batch.set(newDocRef, {
      semesterId,
      subjectId
    });
  });
  
  await batch.commit();
}

export async function getSemesterSubjectsForSubject(
  uid: string, 
  subjectId: string
): Promise<string[]> {
  const colRef = collection(db, 'users', uid, 'semesterSubjects');
  const q = query(colRef, where('subjectId', '==', subjectId));
  const snapshot = await getDocs(q);
  
  return snapshot.docs.map(docSnap => docSnap.data().semesterId as string);
}

// ============================================================================
// TRANSACTIONS CRUD
// ============================================================================

export async function addTransaction(
  uid: string, 
  transaction: Omit<Transaction, 'id' | 'createdAt'>
): Promise<string> {
  const colRef = collection(db, 'users', uid, 'transactions');
  const docRef = await addDoc(colRef, {
    ...transaction,
    createdAt: serverTimestamp()
  });
  return docRef.id;
}

export async function addTransactionsBatch(
  uid: string, 
  transactions: Omit<Transaction, 'id' | 'createdAt'>[]
): Promise<string[]> {
  const colRef = collection(db, 'users', uid, 'transactions');
  const batch = writeBatch(db);
  const ids: string[] = [];
  
  transactions.forEach((tx) => {
    const newDocRef = doc(colRef);
    batch.set(newDocRef, {
      ...tx,
      createdAt: serverTimestamp()
    });
    ids.push(newDocRef.id);
  });
  
  await batch.commit();
  return ids;
}

export async function updateTransaction(
  uid: string, 
  txId: string, 
  transaction: Partial<Transaction>
): Promise<void> {
  const docRef = doc(db, 'users', uid, 'transactions', txId);
  const updateData = { ...transaction };
  
  delete updateData.id;
  delete updateData.createdAt;
  
  await updateDoc(docRef, updateData);
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'transactions', txId);
  await deleteDoc(docRef);
}

export async function deleteTransactionsBatch(uid: string, txIds: string[]): Promise<void> {
  const batch = writeBatch(db);
  txIds.forEach((txId) => {
    const docRef = doc(db, 'users', uid, 'transactions', txId);
    batch.delete(docRef);
  });
  await batch.commit();
}

// ============================================================================
// NOTIFICATIONS CRUD
// ============================================================================

export async function addNotification(
  uid: string, 
  notification: { text: string; time: string }
): Promise<string> {
  const colRef = collection(db, 'users', uid, 'notifications');
  const docRef = await addDoc(colRef, {
    text: notification.text,
    time: notification.time,
    read: false,
    createdAt: serverTimestamp()
  });
  return docRef.id;
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  const docRef = doc(db, 'users', uid, 'notifications', notifId);
  await updateDoc(docRef, { read: true });
}

export async function clearAllNotifications(uid: string): Promise<void> {
  const colRef = collection(db, 'users', uid, 'notifications');
  const snapshot = await getDocs(colRef);
  
  const batch = writeBatch(db);
  snapshot.docs.forEach((docSnap) => {
    batch.delete(docSnap.ref);
  });
  
  await batch.commit();
}

// ============================================================================
// USER PROFILE CRUD
// ============================================================================

export async function updateProfile(uid: string, profile: Partial<UserProfile>): Promise<void> {
  const docRef = doc(db, 'users', uid, 'profile', 'data');
  await updateDoc(docRef, profile);
}

// ============================================================================
// MASS DATA MANAGEMENT
// ============================================================================

export async function deleteAllTransactions(uid: string): Promise<void> {
  const colRef = collection(db, 'users', uid, 'transactions');
  
  while (true) {
    // Delete in batches of 500 to avoid Firestore limits
    const q = query(colRef, limit(500));
    const snapshot = await getDocs(q);
    
    if (snapshot.size === 0) {
      break;
    }
    
    const batch = writeBatch(db);
    snapshot.docs.forEach((docSnap) => {
      batch.delete(docSnap.ref);
    });
    
    await batch.commit();
  }
}
