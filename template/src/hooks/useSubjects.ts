import { useState, useEffect } from 'react';
import { collection, onSnapshot, FirestoreError } from 'firebase/firestore';
import { db } from '../firebase';
import { Subject, SemesterSubject, Transaction } from '../types';
import { useAuth } from './useAuth';
import {
  addSubject as fsAddSubject,
  updateSubject as fsUpdateSubject,
  deleteSubject as fsDeleteSubject,
  setSemesterSubjects as fsSetSemesterSubjects
} from '../lib/firestore';

export function useSubjects(uidParam?: string) {
  const { user } = useAuth();
  const resolvedUid = uidParam || user?.uid || '';

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [semesterSubjects, setSemesterSubjects] = useState<SemesterSubject[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingRelations, setLoadingRelations] = useState(true);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  // 1. Listen to Subjects collection
  useEffect(() => {
    if (!resolvedUid) {
      setSubjects([]);
      setLoadingSubjects(false);
      return;
    }

    setLoadingSubjects(true);
    const colRef = collection(db, 'users', resolvedUid, 'subjects');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const subsData: Subject[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: data.name || '',
          code: data.code || '',
          createdAt: data.createdAt
        } as Subject;
      });

      setSubjects(subsData);
      setLoadingSubjects(false);
    }, (err) => {
      console.error('Error listening to subjects:', err);
      setError(err);
      setLoadingSubjects(false);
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
      console.error('Error listening to semester-subject relations in useSubjects:', err);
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
      console.error('Error listening to transactions in useSubjects:', err);
      setLoadingTransactions(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 4. Compute derived metrics for Subjects on the fly
  const populatedSubjects = subjects.map(sub => {
    const subSemIds = semesterSubjects
      .filter(ss => ss.subjectId === sub.id)
      .map(ss => ss.semesterId);

    const subTxs = transactions.filter(t => t.subjectId === sub.id);
    
    const givenCount = subTxs.filter(t => t.type === 'Given').length;
    const receivedCount = subTxs.filter(t => t.type === 'Received').length;
    const balance = givenCount - receivedCount;
    const totalTransactions = subTxs.length;

    return {
      ...sub,
      assignedSemesters: subSemIds,
      givenCount,
      receivedCount,
      balance,
      totalTransactions
    };
  });

  // Sort by name ascending
  populatedSubjects.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  // CRUD bound to current user, supporting both overloaded signatures
  const addSubject = async (nameOrObj: string | { name: string; code?: string }, codeParam?: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    if (typeof nameOrObj === 'string') {
      return fsAddSubject(resolvedUid, { name: nameOrObj, code: codeParam || '' });
    } else {
      return fsAddSubject(resolvedUid, { name: nameOrObj.name, code: nameOrObj.code || '' });
    }
  };

  const updateSubject = async (subjectId: string, nameOrObj: string | { name: string; code?: string }, codeParam?: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    if (typeof nameOrObj === 'string') {
      return fsUpdateSubject(resolvedUid, subjectId, { name: nameOrObj, code: codeParam || '' });
    } else {
      return fsUpdateSubject(resolvedUid, subjectId, { name: nameOrObj.name, code: nameOrObj.code || '' });
    }
  };

  const deleteSubject = async (subjectId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsDeleteSubject(resolvedUid, subjectId);
  };

  // Helper to assign a subject to a semester
  const assignSubjectToSemester = async (subjectId: string, semesterId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    const currentSemesters = semesterSubjects
      .filter(ss => ss.subjectId === subjectId)
      .map(ss => ss.semesterId);
      
    if (!currentSemesters.includes(semesterId)) {
      await fsSetSemesterSubjects(resolvedUid, subjectId, [...currentSemesters, semesterId]);
    }
  };

  // Helper to unassign a subject from a semester
  const unassignSubjectFromSemester = async (subjectId: string, semesterId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    const currentSemesters = semesterSubjects
      .filter(ss => ss.subjectId === subjectId)
      .map(ss => ss.semesterId);
      
    const newSemesters = currentSemesters.filter(id => id !== semesterId);
    await fsSetSemesterSubjects(resolvedUid, subjectId, newSemesters);
  };

  return {
    subjects: populatedSubjects,
    loading: loadingSubjects || loadingRelations || loadingTransactions,
    error,
    addSubject,
    updateSubject,
    deleteSubject,
    assignSubjectToSemester,
    unassignSubjectFromSemester
  };
}
export default useSubjects;
