import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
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
import {
  auth,
  db,
  firebaseAuthConfigMeta,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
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
  signingIn: boolean;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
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

function resolveUserEmail(firebaseUser: User): string {
  const direct = (firebaseUser.email || '').trim();
  if (direct.length >= 3) return direct.slice(0, 200);
  const fromProvider = (firebaseUser.providerData || [])
    .map((p) => (p?.email || '').trim())
    .find((e) => e.length >= 3);
  return (fromProvider || '').slice(0, 200);
}

function getFirebaseErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return '';
}

function getFriendlyAuthError(error: unknown): string | null {
  const code = getFirebaseErrorCode(error);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'unknown';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'unknown';
  const rawMessage = error instanceof Error ? error.message : String(error);

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    console.info(`[Adarsh Traders Auth] Sign-in popup closed/cancelled (${code}).`);
    return null;
  }

  if (code === 'auth/unauthorized-domain' || /origin_mismatch/i.test(rawMessage)) {
    console.warn(
      `[Adarsh Traders Auth] ${code || 'origin_mismatch'} on origin "${origin}" (hostname: "${hostname}").\n` +
        `Project: ${firebaseAuthConfigMeta.projectId}\n` +
        `Auth Domain: ${firebaseAuthConfigMeta.authDomain}\n` +
        `Redirect Handler URL: ${firebaseAuthConfigMeta.redirectHandlerUrl}\n` +
        `Fix: Add "${hostname}" (no http:// or port) in Firebase Console → Authentication → Settings → Authorized domains, ` +
        `and add "${origin}" under Google Cloud Console → OAuth 2.0 Client ID → Authorized JavaScript origins.`
    );
    return 'Google sign-in is not yet enabled for this website address. Please try again from an authorized Adarsh Traders link or contact support.';
  }

  console.warn(
    `[Adarsh Traders Auth] Sign-in failed with code "${code || 'unknown'}" on "${origin}".`,
    rawMessage
  );

  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Please allow popups for this site and try again.';
    case 'auth/network-request-failed':
      return 'Unable to reach Google sign-in. Please check your internet connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact Adarsh Traders support.';
    case 'auth/operation-not-allowed':
      return 'Google sign-in is currently unavailable. Please contact the administrator.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Please wait a moment and try again.';
    case 'auth/web-storage-unsupported':
      return 'Your browser storage is disabled. Please enable cookies/storage and try again.';
    default:
      return 'Unable to complete Google sign-in right now. Please try again in a moment.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminFlag, setIsAdminFlag] = useState(false);
  const [isStaffFlag, setIsStaffFlag] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const loadUserMetadata = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setIsAdminFlag(false);
      setIsStaffFlag(false);
      setNeedsOnboarding(false);
      return;
    }

    const resolvedEmail = resolveUserEmail(firebaseUser);
    const emailMatchesAdmin =
      firebaseUser.emailVerified &&
      resolvedEmail.toLowerCase() === BUSINESS.adminEmail.toLowerCase();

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
          email: resolvedEmail || BUSINESS.adminEmail,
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
    let active = true;

    getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user) return;
        setAuthError(null);
        setAuthModalOpen(false);
      })
      .catch((error) => {
        if (!active) return;
        const friendly = getFriendlyAuthError(error);
        if (friendly) {
          setAuthError(friendly);
          setAuthModalOpen(true);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!active) return;
      setUser(firebaseUser);
      try {
        await loadUserMetadata(firebaseUser);
      } catch (err) {
        console.error('Failed loading user metadata:', err);
      } finally {
        if (active) setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadUserMetadata]);

  const signInWithGoogle = useCallback(async () => {
    if (signingIn) return;
    setAuthError(null);
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await loadUserMetadata(result.user);
      setAuthModalOpen(false);
    } catch (error) {
      const code = getFirebaseErrorCode(error);
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          const friendly = getFriendlyAuthError(redirectError);
          if (friendly) setAuthError(friendly);
          return;
        }
      }
      const friendly = getFriendlyAuthError(error);
      if (friendly) setAuthError(friendly);
    } finally {
      setSigningIn(false);
    }
  }, [loadUserMetadata, signingIn]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdminFlag(false);
    setIsStaffFlag(false);
    setNeedsOnboarding(false);
  }, []);

  const getFriendlyFirestoreError = (error: unknown): { code: string; message: string } => {
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';

    switch (code) {
      case 'permission-denied':
        return {
          code,
          message:
            'Permission denied saving your profile. Please confirm Firestore Security Rules are published and your Google email is verified.',
        };
      case 'not-found':
        return {
          code,
          message:
            'Firestore database was not found for this project. Please create the Firestore database in Firebase Console and try again.',
        };
      case 'unavailable':
        return {
          code,
          message:
            'Unable to reach Firestore right now (you may be offline). Please check your internet connection and try again.',
        };
      case 'unauthenticated':
        return {
          code,
          message: 'Your Google sign-in session is no longer active. Please sign in again.',
        };
      case 'invalid-argument':
        return {
          code,
          message: 'Some profile details were invalid. Please check your name and 10-digit mobile number.',
        };
      default:
        return {
          code: code || 'unknown',
          message: 'Unable to save your profile right now. Please try again.',
        };
    }
  };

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
      if (!authReady) {
        throw new Error('Authentication is still loading. Please wait a moment and try again.');
      }

      const activeUser = auth.currentUser || user;
      if (!activeUser) {
        throw new Error('You are not signed in. Please sign in with Google first.');
      }

      // Strictly allow ONLY customer roles from the onboarding form (never admin/staff).
      const ALLOWED_CUSTOMER_ROLES: readonly CustomerRole[] = ['farmer', 'mill_owner', 'buyer'];
      if (!ALLOWED_CUSTOMER_ROLES.includes(payload.role)) {
        throw new Error('Invalid account role selected. Choose Farmer, Mill Owner, or Buyer.');
      }

      const cleanName = payload.displayName.trim().slice(0, 120);
      const mobileDigits = payload.phone.replace(/\D/g, '');
      if (!cleanName) {
        throw new Error('Please enter your full name.');
      }
      if (!/^\d{10}$/.test(mobileDigits)) {
        throw new Error('Please enter a valid 10-digit mobile number.');
      }

      const safeEmail = resolveUserEmail(activeUser);
      if (safeEmail.length < 3) {
        console.warn('[Adarsh Traders Auth] Signed-in user missing email:', {
          uid: activeUser.uid,
          email: activeUser.email,
          emailVerified: activeUser.emailVerified,
          providerIds: activeUser.providerData.map((p) => p?.providerId),
          providerEmailsPresent: activeUser.providerData.map((p) => Boolean(p?.email)),
        });
        throw new Error(
          'Your Google sign-in did not include an email address. Please sign out, sign in with Google again, or check Firebase Authentication → Settings → User account linking.'
        );
      }

      const path = `users/${activeUser.uid}`;
      const userDocRef = doc(db, 'users', activeUser.uid);

      try {
        const existingSnap = await getDoc(userDocRef);

        const rawData: Record<string, unknown> = {
          uid: activeUser.uid,
          email: safeEmail,
          displayName: cleanName,
          fullName: cleanName,
          phone: mobileDigits,
          mobile: mobileDigits,
          role: existingSnap.exists()
            ? (existingSnap.data()?.role as UserProfile['role']) || payload.role
            : payload.role,
          village: payload.village.trim().slice(0, 120),
          district: payload.district.trim().slice(0, 120),
          address: payload.address.trim().slice(0, 400),
          companyName: (payload.companyName || '').trim().slice(0, 160),
          gstNumber: (payload.gstNumber || '').trim().slice(0, 30),
          isActive: existingSnap.exists()
            ? Boolean(existingSnap.data()?.isActive ?? true)
            : true,
          updatedAt: serverTimestamp(),
        };

        // Include createdAt ONLY when creating a brand-new user profile so Firestore
        // update rules never fail on immutable createdAt checks.
        if (!existingSnap.exists()) {
          rawData.createdAt = serverTimestamp();
        }

        // Remove any undefined keys defensively before writing to Firestore.
        const cleanData: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawData)) {
          if (v !== undefined) {
            cleanData[k] = v;
          }
        }

        await setDoc(userDocRef, cleanData, { merge: true });
        setProfile((prev) => ({
          ...(prev || {}),
          ...cleanData,
          role: cleanData.role as UserProfile['role'],
        } as UserProfile));
        setNeedsOnboarding(false);
      } catch (error) {
        const friendly = getFriendlyFirestoreError(error);
        console.error('[Adarsh Traders Firestore] Profile save failed:', {
          code: friendly.code,
          path,
          projectId: firebaseAuthConfigMeta.projectId,
          authCurrentUserUid: auth.currentUser?.uid ?? null,
          emailVerified: auth.currentUser?.emailVerified ?? null,
          message: error instanceof Error ? error.message : String(error),
        });
        throw new Error(friendly.message);
      }
    },
    [authReady, user]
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
        signingIn,
        openAuthModal: () => {
          setAuthError(null);
          setAuthModalOpen(true);
        },
        closeAuthModal: () => {
          setAuthError(null);
          setAuthModalOpen(false);
        },
        clearAuthError: () => setAuthError(null),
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
