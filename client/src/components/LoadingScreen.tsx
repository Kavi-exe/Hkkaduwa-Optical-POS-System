import { Store } from 'lucide-react'

export default function LoadingScreen() {
  return (
    <div className="fixed inset-0 bg-white dark:bg-gray-950 flex items-center justify-center z-50">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-[#123456] p-2 shadow-lg shadow-primary-200 dark:bg-[#000435] dark:shadow-primary-900/30 animate-pulse">
          <img src="/logo.png" alt="Hikkaduwa Optical logo" className="h-full w-full object-contain" />
        </div>
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-1">Hikkaduwa Opticals</h2>
        <p className="text-sm text-gray-500">Loading POS System...</p>
        <div className="mt-4 flex justify-center gap-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="w-2 h-2 bg-primary-500 rounded-full animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </div>
      </div>
    </div>
  )
}
