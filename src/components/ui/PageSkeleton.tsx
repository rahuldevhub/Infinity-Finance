export function PageSkeleton({ form = false }: { form?: boolean }) {
  return (
    <div role="status" aria-label="Loading page" aria-busy="true" className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 md:px-8">
      <span className="sr-only">Loading, please wait.</span>
      <div className="flex items-center justify-between gap-4"><div className="skeleton h-7 w-44 rounded-lg" /><div className="skeleton h-10 w-28 rounded-xl" /></div>
      <div className="rounded-2xl border border-gray-100 bg-white p-5 space-y-4">
        <div className="skeleton h-4 w-32 rounded" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-11 rounded-lg" />)}</div>
      </div>
      {form ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-5 space-y-5"><div className="skeleton h-5 w-28 rounded" /><div className="grid gap-5 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="skeleton h-14 rounded-lg" />)}</div><div className="skeleton h-24 rounded-lg" /></div>
      ) : (
        <><div className="grid gap-4 sm:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div><div className="rounded-2xl border border-gray-100 bg-white p-5 space-y-5">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-7 rounded-lg" />)}</div></>
      )}
    </div>
  );
}
