import { useState, useEffect } from 'react';
import { collection, onSnapshot, FirestoreError } from 'firebase/firestore';
import { db } from '../firebase';
import { SemesterSubject } from '../types';

export function useSemesterSubjects(uid: string) {
  const [semesterSubjects, setSemesterSubjects] = useState<SemesterSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  useEffect(() => {
    if (!uid) {
      setSemesterSubjects([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const colRef = collection(db, 'users', uid, 'semesterSubjects');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const items: SemesterSubject[] = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as SemesterSubject));

      setSemesterSubjects(items);
      setLoading(false);
      setError(null);
    }, (err) => {
      console.error('Error in useSemesterSubjects onSnapshot:', err);
      setError(err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [uid]);

  return { semesterSubjects, loading, error };
}
export default useSemesterSubjects;
