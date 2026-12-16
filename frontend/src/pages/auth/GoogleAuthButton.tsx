import { useAuthStore } from '../../store/authStore';

export function GoogleAuthButton({ label, disabled }: { label: string; disabled?: boolean }) {
  const loginWithGoogle = useAuthStore(state => state.loginWithGoogle);

  return (
    <button
      type="button"
      className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-base font-bold text-slate-700 shadow-sm"
      onClick={loginWithGoogle}
      disabled={disabled}
    >
      <span
        aria-hidden="true"
        className="bg-[conic-gradient(from_180deg_at_50%_50%,#4285f4_0deg,#34a853_105deg,#fbbc05_205deg,#ea4335_285deg,#4285f4_360deg)] bg-clip-text text-xl font-black text-transparent"
      >
        G
      </span>
      <span>{label}</span>
    </button>
  );
}
