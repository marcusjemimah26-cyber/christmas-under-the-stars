import { lazy, Suspense } from 'react'
import { Route, Routes, Link } from 'react-router-dom'
import Layout from './components/Layout'
import AdminGuard from './components/AdminGuard'
import Home from './pages/Home'

const PhotoFrame = lazy(() => import('./pages/PhotoFrame'))
const Raffle = lazy(() => import('./pages/Raffle'))
const AdminLogin = lazy(() => import('./pages/AdminLogin'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const RaffleDraw = lazy(() => import('./pages/RaffleDraw'))
const Winners = lazy(() => import('./pages/Winners'))

const Loading = () => <div className="empty-state"><div className="spinner" style={{ margin: '0 auto' }} /></div>

function NotFound() {
  return (
    <section className="page-head narrow">
      <span className="eyebrow both">Lost in the stars</span>
      <h1>Page not found</h1>
      <p className="lead">That page doesn’t exist.</p>
      <Link className="btn btn-primary mt-3" to="/">Back home</Link>
    </section>
  )
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/admin/draw" element={<AdminGuard><RaffleDraw /></AdminGuard>} />
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/ill-be-there" element={<PhotoFrame />} />
          <Route path="/raffle" element={<Raffle />} />
          <Route path="/winners" element={<Winners />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminGuard><AdminDashboard /></AdminGuard>} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
