import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AlertTriangle, BarChart3, Loader2 } from 'lucide-react'
import { Layout } from './components/Layout'
import { loadAppData, type AppData } from './lib/data'
import { AppProvider } from './state/app'
import { Overview } from './pages/Overview'
import { Temporal } from './pages/Temporal'
import { Issues } from './pages/Issues'
import { Contributors } from './pages/Contributors'
import { Complexity } from './pages/Complexity'
import { Domains } from './pages/Domains'
import { SubIssues } from './pages/SubIssues'
import { Advanced } from './pages/Advanced'
import { InsightsPage } from './pages/Insights'
import { Explorer } from './pages/Explorer'
import { Quality } from './pages/Quality'

function LoadingScreen() {
  const [stage, setStage] = useState(0)
  const messages = ['Fetching compressed dataset…', 'Decoding 46,127 issue records…', 'Building analytical indexes…', 'Preparing visualizations…']
  useEffect(() => {
    const timer = window.setInterval(() => setStage((value) => Math.min(messages.length - 1, value + 1)), 900)
    return () => window.clearInterval(timer)
  }, [messages.length])
  return (
    <div className="flex min-h-screen items-center justify-center p-6" style={{ background: 'var(--bg)' }}>
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-teal-500 text-white shadow-lift">
            <BarChart3 size={22} />
          </div>
          <div>
            <div className="text-sm font-bold">Grafana Issue Intelligence</div>
            <div className="text-[11px] text-[var(--text-muted)]">Professional analytics workspace</div>
          </div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Loader2 size={14} className="animate-spin text-indigo-600" />
            {messages[stage]}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-full rounded-full bg-indigo-600 transition-all duration-700" style={{ width: `${25 + stage * 25}%` }} />
          </div>
          <div className="mt-3 text-[10px] leading-relaxed text-[var(--text-muted)]">
            The app loads a compact, reproducible extract of the two source Excel workbooks. No mock data is used.
          </div>
        </div>
      </div>
    </div>
  )
}

function ErrorScreen({ message }: { message: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6" style={{ background: 'var(--bg)' }}>
      <div className="card max-w-lg p-6">
        <div className="flex items-center gap-2 text-sm font-semibold text-rose-600">
          <AlertTriangle size={17} /> Dataset could not be loaded
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">{message}</p>
        <p className="mt-3 text-[11px] text-[var(--text-muted)]">
          Run <code className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">npm run prepare-data</code> to regenerate
          <code className="ml-1 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">public/data/*.json</code> from the source workbooks.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  const [data, setData] = useState<AppData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadAppData()
      .then(setData)
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : String(loadError)))
  }, [])

  if (error) return <ErrorScreen message={error} />
  if (!data) return <LoadingScreen />

  return (
    <AppProvider data={data}>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/temporal" element={<Temporal />} />
            <Route path="/issues" element={<Issues />} />
            <Route path="/contributors" element={<Contributors />} />
            <Route path="/complexity" element={<Complexity />} />
            <Route path="/domains" element={<Domains />} />
            <Route path="/sub-issues" element={<SubIssues />} />
            <Route path="/advanced" element={<Advanced />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/explorer" element={<Explorer />} />
            <Route path="/quality" element={<Quality />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AppProvider>
  )
}
