export function SetupNotice() {
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="font-semibold">Supabase isn&apos;t connected yet.</p>
      <p className="mt-1">
        Copy <code>.env.example</code> to <code>.env.local</code>, fill in your project URL and
        publishable key, then restart <code>npm run dev</code>. See the README for the full setup.
      </p>
    </div>
  );
}
