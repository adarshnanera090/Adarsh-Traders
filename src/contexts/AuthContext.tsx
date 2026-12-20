import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BUSINESS } from '../constants/business';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { CustomerRole, UserProfile } from '../types/domain';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isStaff: boolean;
  isOperator: boolean;
  needsOnboarding: boolean;
  authModalOpen: boolean;
  authError: string | null;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  completeOnboarding: (payload: {
    displayName: string;
    phone: string;
    role: CustomerRole;
    village: string;
    district: string;
    address: string;
    companyName?: string;
    gstNumber?: string;
  }) => Promise<void>;
  updateProfile: (payload: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'village' | 'district' | 'address' | 'companyName' | 'gstNumber'>>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminFlag, setIsAdminFlag] = useState(false);
  const [isStaffFlag, setIsStaffFlag] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserMetadata = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setIsAdminFlag(false);
      setIsStaffFlag(false);
      setNeedsOnboarding(false);
      return;
    }

    const emailMatchesAdmin =
      firebaseUser.emailVerified &&
      (firebaseUser.email || '').toLowerCase() === BUSINESS.adminEmail.toLowerCase();

    let adminDocExists = false;
    let staffDocExists = false;

    try {
      const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
      adminDocExists = adminSnap.exists();
    } catch {
      adminDocExists = false;
    }

    try {
      const staffSnap = await getDoc(doc(db, 'staff', firebaseUser.uid));
      staffDocExists = staffSnap.exists() && Boolean(staffSnap.data()?.isActive);
    } catch {
      staffDocExists = false;
    }

    setIsAdminFlag(emailMatchesAdmin || adminDocExists);
    setIsStaffFlag(staffDocExists);

    const profileRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(profileRef);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
        setNeedsOnboarding(false);
      } else if (emailMatchesAdmin || adminDocExists) {
        const adminProfile: UserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || BUSINESS.adminEmail,
          displayName: firebaseUser.displayName || 'Adarsh Traders Admin',
          phone: BUSINESS.contacts[0].phone,
          role: 'admin',
          village: 'Jam Rozivada',
          district: 'Devbhumi Dwarka',
          address: BUSINESS.locationFull,
          companyName: BUSINESS.name,
          isActive: true,
        };
        await setDoc(profileRef, {
          ...adminProfile,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setProfile(adminProfile);
        setNeedsOnboarding(false);
      } else {
        setProfile(null);
        setNeedsOnboarding(true);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      try {
        await loadUserMetadata(firebaseUser);
      } catch (err) {
        console.error('Failed loading user metadata:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [loadUserMetadata]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await loadUserMetadata(result.user);
      setAuthModalOpen(false);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unable to sign in with Google right now.';
      setAuthError(message);
    }
  }, [loadUserMetadata]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdminFlag(false);
    setIsStaffFlag(false);
    setNeedsOnboarding(false);
  }, []);

  const completeOnboarding = useCallback(
    async (payload: {
      displayName: string;
      phone: string;
      role: CustomerRole;
      village: string;
      district: string;
      address: string;
      companyName?: string;
      gstNumber?: string;
    }) => {
      if (!user) throw new Error('Not signed in.');
      const path = `users/${user.uid}`;
      try {
        const cleanData: Record<string, unknown> = {
          uid: user.uid,
          email: (user.email || '').slice(0, 200),
          displayName: payload.displayName.trim().slice(0, 120),
          phone: payload.phone.trim().slice(0, 25),
          role: payload.role,
          village: payload.village.trim().slice(0, 120),
          district: payload.district.trim().slice(0, 120),
          address: payload.address.trim().slice(0, 400),
          companyName: (payload.companyName || '').trim().slice(0, 160),
          gstNumber: (payload.gstNumber || '').trim().slice(0, 30),
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'users', user.uid), cleanData);
        setProfile(cleanData as unknown as UserProfile);
        setNeedsOnboarding(false);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    [user]
  );

  const updateProfile = useCallback(
    async (
      payload: Partial<
        Pick<
          UserProfile,
          'displayName' | 'phone' | 'village' | 'district' | 'address' | 'companyName' | 'gstNumber'
        >
      >
    ) => {
      if (!user) throw new Error('Not signed in.');
      const path = `users/${user.uid}`;
      try {
        const updates: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (payload.displayName !== undefined) updates.displayName = payload.displayName.trim().slice(0, 120);
        if (payload.phone !== undefined) updates.phone = payload.phone.trim().slice(0, 25);
        if (payload.village !== undefined) updates.village = payload.village.trim().slice(0, 120);
        if (payload.district !== undefined) updates.district = payload.district.trim().slice(0, 120);
        if (payload.address !== undefined) updates.address = payload.address.trim().slice(0, 400);
        if (payload.companyName !== undefined) updates.companyName = payload.companyName.trim().slice(0, 160);
        if (payload.gstNumber !== undefined) updates.gstNumber = payload.gstNumber.trim().slice(0, 30);

        await updateDoc(doc(db, 'users', user.uid), updates);
        setProfile((prev) => (prev ? { ...prev, ...updates } as UserProfile : prev));
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const refreshProfile = useCallback(async () => {
    if (user) {
      await loadUserMetadata(user);
    }
  }, [user, loadUserMetadata]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        isAdmin: isAdminFlag,
        isStaff: isStaffFlag,
        isOperator: isAdminFlag || isStaffFlag,
        needsOnboarding,
        authModalOpen,
        authError,
        openAuthModal: () => {
          setAuthError(null);
          setAuthModalOpen(true);
        },
        closeAuthModal: () => setAuthModalOpen(false),
        signInWithGoogle,
        signOut,
        completeOnboarding,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
