"use client";

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import BrandedAuthCard from "@/components/BrandedAuthCard";

export default function LoginPage() {
  const router = useRouter();

  return (
    <main className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-8">
      <BrandedAuthCard
        appName="Its My Paint"
        brandTag="ITS MY PAINT"
        logoSrc="/its-my-paint.png"
        parentLogoSrc="/itsmyapp_logo.png"
        signInHeadline="Welcome"
        signInAccent="back."
        signInSubtext="Your decorating specs, room colour logs, and client-ready PDF reports are synced and ready."
        signUpHeadline="Log every"
        signUpAccent="paint spec."
        signUpSubtext="Capture surface details, trade colour codes, and site photos on mobile — and generate branded A4 PDFs."
        onSignIn={async ({ email, password }) => {
          if (!auth) {
            throw new Error("Firebase Auth is not initialized. Please check your environment variables.");
          }
          await signInWithEmailAndPassword(auth, email, password);
          router.push("/");
        }}
        onSignUp={async ({ email, password }) => {
          if (!auth) {
            throw new Error("Firebase Auth is not initialized. Please check your environment variables.");
          }
          await createUserWithEmailAndPassword(auth, email, password);
          router.push("/");
        }}
        onForgotPassword={async (email) => {
          if (!auth) {
            throw new Error("Firebase Auth is not initialized. Please check your environment variables.");
          }
          await sendPasswordResetEmail(auth, email);
        }}
      />
    </main>
  );
}
