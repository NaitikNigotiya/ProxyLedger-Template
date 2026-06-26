import { useState, useEffect } from 'react';
import { collection, onSnapshot, FirestoreError } from 'firebase/firestore';
import { db } from '../firebase';
import { Transaction } from '../types';
import { useAuth } from './useAuth';
import {
  addTransaction as fsAddTransaction,
  addTransactionsBatch as fsAddTransactionsBatch,
  updateTransaction as fsUpdateTransaction,
  deleteTransaction as fsDeleteTransaction,
  deleteTransactionsBatch as fsDeleteTransactionsBatch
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

export function useTransactions(uidParam?: string) {
  const { user } = useAuth();
  const resolvedUid = uidParam || user?.uid || '';

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  useEffect(() => {
    if (!resolvedUid) {
      setTransactions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const colRef = collection(db, 'users', resolvedUid, 'transactions');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const txsData: Transaction[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ...data,
          quantity: data.quantity ?? 1 // support legacy/computed quantity if referenced
        } as Transaction;
      });

      // Sort by date descending, then createdAt descending
      txsData.sort((a, b) => {
        const dateCompare = (b.date || '').localeCompare(a.date || '');
        if (dateCompare !== 0) {
          return dateCompare;
        }
        
        const timeA = getTimestampMs(a.createdAt);
        const timeB = getTimestampMs(b.createdAt);
        return timeB - timeA;
      });

      setTransactions(txsData);
      setLoading(false);
      setError(null);
    }, (err) => {
      console.error('Error listening to transactions:', err);
      setError(err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // CRUD bound to current user
  const addTransaction = async (transaction: Omit<Transaction, 'id' | 'createdAt'>) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsAddTransaction(resolvedUid, transaction);
  };

  const addTransactionsBatch = async (txs: Omit<Transaction, 'id' | 'createdAt'>[]) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsAddTransactionsBatch(resolvedUid, txs);
  };

  const updateTransaction = async (txId: string, transaction: Partial<Transaction>) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsUpdateTransaction(resolvedUid, txId, transaction);
  };

  const deleteTransaction = async (txId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsDeleteTransaction(resolvedUid, txId);
  };

  const deleteTransactionsBatch = async (txIds: string[]) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsDeleteTransactionsBatch(resolvedUid, txIds);
  };

  const duplicateTransaction = async (txId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    const original = transactions.find(t => t.id === txId);
    if (!original) throw new Error('Transaction not found');
    
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { id, createdAt, ...rest } = original;
    return fsAddTransaction(resolvedUid, rest);
  };

  return {
    transactions,
    allTransactions: transactions, // support legacy naming
    loading,
    error,
    addTransaction,
    addTransactionsBatch,
    addBulkTransactions: addTransactionsBatch, // support legacy naming
    updateTransaction,
    deleteTransaction,
    deleteTransactionsBatch,
    duplicateTransaction
  };
}
export default useTransactions;
