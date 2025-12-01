'use client';

import { useAdminMode } from '@/context/AdminModeContext';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { TranslatedText } from '@/components/TranslatedText';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, isLoading: isUserLoading } = useUser();
  const { isFullyAdmin } = useAdminMode();
  const router = useRouter();

  useEffect(() => {
    if (isUserLoading) return;
    
    if (!user) {
      router.push('/login?redirect=/admin/dashboard');
      return;
    }
    
    // Check for admin profile on the user object from firestore.
    // If not, they are not an admin, send them to the account page.
    if (!profile?.isAdmin) {
        router.push('/account');
        return;
    }

  }, [user, profile, isUserLoading, router]);

  if (isUserLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin" />
      </div>
    );
  }

  // The final check: user is an admin but hasn't entered the secret code.
  if (profile?.isAdmin && !isFullyAdmin) {
     return (
        <div className="container mx-auto flex h-screen flex-col items-center justify-center p-4 text-center">
            <ShieldAlert className="h-16 w-16 text-amber-500" />
            <h2 className="mt-4 text-2xl font-semibold">
                <TranslatedText fr="Mode Administrateur Verrouillé" en="Admin Mode Locked">
                    Admin-Modus gesperrt
                </TranslatedText>
            </h2>
            <p className="mt-2 text-muted-foreground">
                <TranslatedText fr="Veuillez activer le mode administrateur via le pied de page pour accéder à cette section." en="Please activate admin mode via the footer to access this section.">
                    Bitte aktivieren Sie den Admin-Modus über die Fußzeile, um auf diesen Bereich zuzugreifen.
                </TranslatedText>
            </p>
        </div>
     )
  }

  // If we pass all checks, render the admin content.
  if (isFullyAdmin) {
    return <>{children}</>;
  }

  // Fallback loading/redirecting state
  return (
     <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin" />
      </div>
  )
}
