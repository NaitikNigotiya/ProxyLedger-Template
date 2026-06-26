import { useState, useEffect } from 'react';
import { collection, onSnapshot, FirestoreError } from 'firebase/firestore';
import { db } from '../firebase';
import { Friend, Transaction } from '../types';
import { useAuth } from './useAuth';
import { 
  addFriend as fsAddFriend, 
  updateFriend as fsUpdateFriend, 
  deleteFriend as fsDeleteFriend 
} from '../lib/firestore';
import { generateAvatarColor } from '../lib/utils';

export function useFriends(uidParam?: string) {
  const { user } = useAuth();
  const resolvedUid = uidParam || user?.uid || '';

  const [friends, setFriends] = useState<Friend[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(true);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);

  // 1. Listen to Friends collection
  useEffect(() => {
    if (!resolvedUid) {
      setFriends([]);
      setLoadingFriends(false);
      return;
    }

    setLoadingFriends(true);
    const colRef = collection(db, 'users', resolvedUid, 'friends');

    const unsubscribe = onSnapshot(colRef, (snapshot) => {
      const friendsData: Friend[] = snapshot.docs.map(docSnap => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          name: data.name || '',
          avatarColor: data.avatarColor || data.colorAvatar || '#6C5CE7',
          colorAvatar: data.avatarColor || data.colorAvatar || '#6C5CE7', // support legacy naming
          createdAt: data.createdAt
        } as Friend;
      });

      setFriends(friendsData);
      setLoadingFriends(false);
    }, (err) => {
      console.error('Error listening to friends:', err);
      setError(err);
      setLoadingFriends(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 2. Listen to Transactions collection to calculate derived stats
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
      console.error('Error listening to transactions in useFriends:', err);
      setLoadingTransactions(false);
    });

    return () => unsubscribe();
  }, [resolvedUid]);

  // 3. Compute derived stats for friends
  const populatedFriends = friends.map(friend => {
    const friendTxs = transactions.filter(t => t.friendId === friend.id);
    const totalGiven = friendTxs.filter(t => t.type === 'Given').length;
    const totalReceived = friendTxs.filter(t => t.type === 'Received').length;
    const balance = totalGiven - totalReceived;
    const total = totalGiven + totalReceived;
    const reliability = total === 0 ? 50 : Math.round((totalReceived / total) * 100);

    // Get last activity date
    let lastActivity = '';
    if (friendTxs.length > 0) {
      const sortedTxs = [...friendTxs].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      lastActivity = sortedTxs[0].date;
    }

    return {
      ...friend,
      totalGiven,
      totalReceived,
      balance,
      reliability,
      lastActivity
    };
  });

  // Sort by name ascending
  populatedFriends.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  // 4. CRUD operations wrapped with the current resolved user's uid
  const addFriend = async (name: string, avatarColor?: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsAddFriend(resolvedUid, { 
      name, 
      avatarColor: avatarColor || generateAvatarColor() 
    });
  };

  const updateFriend = async (friendId: string, nameOrObj: any) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    const name = typeof nameOrObj === 'string' ? nameOrObj : nameOrObj.name;
    return fsUpdateFriend(resolvedUid, friendId, { name });
  };

  const deleteFriend = async (friendId: string) => {
    if (!resolvedUid) throw new Error('No authenticated user');
    return fsDeleteFriend(resolvedUid, friendId);
  };

  return {
    friends: populatedFriends,
    loading: loadingFriends || loadingTransactions,
    error,
    addFriend,
    updateFriend,
    deleteFriend
  };
}
export default useFriends;
