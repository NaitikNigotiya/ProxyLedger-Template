import { useState, useEffect } from 'react';
import { collection, onSnapshot, FirestoreError } from 'firebase/firestore';
import { db } from '../firebase';
import { Semester, SemesterSubject, Transaction } from '../types';
import { useAuth } from './useAuth';
import { getActiveSemester } from '../lib/utils';
import {
  addSemester as fsAddSemester,
  updateSemester as fsUpdateSemester,
  deleteSemester as fsDeleteSemester
} from '../lib/firestore';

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

export function useSemesters(uidParam?: string) {
  const { user } = useAuth();
  const resolvedUid = uidParam || user?.uid || '';

  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [semesterSubjects, setSemesterSubjects] = useState<SemesterSubject[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [loadingSemesters, setLoadingSemesters] = useState(true);
  const [loadingRelations, setLoadingRelations] = useState(true);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  // 1. Listen to Semesters collection
  useEffect(() => {
    if (!resolvedUid) {
      setSemesters([]);
      setLoadingSemesters(false);
      return;
    }

    setLoadingSemesters(true);
    const colRef = collection(db, 'users', resolvedUid, 'semesters');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const semsData: Semester[] = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as Semester));

      setSemesters(semsData);
      setLoadingSemesters(false);
    }, (err) => {
      console.error('Error listening to semesters:', err);
      setError(err);
      setLoadingSemesters(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 2. Listen to Semester-Subject associations
  useEffect(() => {
    if (!resolvedUid) {
      setSemesterSubjects([]);
      setLoadingRelations(false);
      return;
    }

    setLoadingRelations(true);
    const colRef = collection(db, 'users', resolvedUid, 'semesterSubjects');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const relations = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as SemesterSubject));
      setSemesterSubjects(relations);
      setLoadingRelations(false);
    }, (err) => {
      console.error('Error listening to semester-subject relations in useSemesters:', err);
      setLoadingRelations(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 3. Listen to Transactions
  useEffect(() => {
    if (!resolvedUid) {
      setTransactions([]);
      setLoadingTransactions(false);
      return;
    }

    setLoadingTransactions(true);
    const colRef = collection(db, 'users', resolvedUid, 'transactions');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const txs = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as Transaction));
      setTransactions(txs);
      setLoadingTransactions(false);
    }, (err) => {
      console.error('Error listening to transactions in useSemesters:', err);
      setLoadingTransactions(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 4. Compute derived metrics for Semesters on the fly
  const populatedSemesters = semesters.map(sem => {
    const semSubs = semesterSubjects.filter(ss => ss.semesterId === sem.id);
    const semTxs = transactions.filter(t => t.semesterId === sem.id);

    const subjectCount = semSubs.length;
    const transactionCount = semTxs.length;

    const totalGiven = semTxs.filter(t => t.type === 'Given').length;
    const totalReceived = semTxs.filter(t => t.type === 'Received').length;
    const balance = totalGiven - totalReceived;

    return {
      ...sem,
      subjectCount,
      transactionCount,
      balance
    };
  });

  // Sort by order ascending, then createdAt ascending
  populatedSemesters.sort((a, b) => {
    const orderA = a.order ?? 0;
    const orderB = b.order ?? 0;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    
    const timeA = getTimestampMs(a.createdAt);
    const timeB = getTimestampMs(b.createdAt);
    return timeA - timeB;
  });

  // CRUD bound to current user, supporting both string and object signatures
  const addSemester = async (nameOrObj: string | { name: string; order?: number }) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    if (typeof nameOrObj === 'string') {
      return fsAddSemester(resolvedUid, { name: nameOrObj, order: semesters.length + 1 });
    } else {
      return fsAddSemester(resolvedUid, { name: nameOrObj.name, order: nameOrObj.order ?? semesters.length + 1 });
    }
  };

  const updateSemester = async (semesterId: string, semester: Partial<Semester>) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsUpdateSemester(resolvedUid, semesterId, semester);
  };

  const deleteSemester = async (semesterId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsDeleteSemester(resolvedUid, semesterId);
  };

  return {
    semesters: populatedSemesters,
    activeSemester: getActiveSemester(populatedSemesters),
    loading: loadingSemesters || loadingRelations || loadingTransactions,
    error,
    addSemester,
    updateSemester,
    deleteSemester
  };
}
export default useSemesters;
