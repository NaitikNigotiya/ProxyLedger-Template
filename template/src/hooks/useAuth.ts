import { useState, useEffect } from 'react';
import { 
  User, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged 
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const signIn = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const firebaseUser = result.user;
      
      // Check and bootstrap user profile doc at /users/{uid}/profile/data
      const profileDocRef = doc(db, 'users', firebaseUser.uid, 'profile', 'data');
      const profileDoc = await getDoc(profileDocRef);
      
      if (!profileDoc.exists()) {
        await setDoc(profileDocRef, {
          name: firebaseUser.displayName || 'Proxy Owner',
          email: firebaseUser.email || '',
          photoURL: firebaseUser.photoURL || '',
          darkMode: false,
          notificationsEnabled: true,
          createdAt: serverTimestamp(),
        });
      }
      
      return firebaseUser;
    } catch (error) {
      console.error('Sign in failed:', error);
      throw error;
    }
  };

  const logOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Sign out failed:', error);
      throw error;
    }
  };

  // Provide 'logout' as an alias for 'logOut' to maintain compatibility
  const logout = logOut;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setLoading(false);
    });
    
    return () => unsubscribe();
  }, []);

  return { user, loading, signIn, logOut, logout };
}
