import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { doc, getDoc } from 'firebase/firestore'
import { BrowserRouter, Link, NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { HeartHandshake, Home, LogOut, Package, RotateCcw, ArrowUpRight } from 'lucide-react'
import { auth, db, isFirebaseConfigured } from './firebase'
import './App.css'

const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })))
const ItemsPage = lazy(() => import('./pages/ItemsPage').then((module) => ({ default: module.ItemsPage })))
const LoanPage = lazy(() => import('./pages/LoanPage').then((module) => ({ default: module.LoanPage })))
const ReturnsPage = lazy(() => import('./pages/ReturnsPage').then((module) => ({ default: module.ReturnsPage })))

function ConfigurationNotice() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark"><HeartHandshake size={24} /></div>
        <p className="eyebrow">CONFIGURAÇÃO NECESSÁRIA</p>
        <h1>Conecte o Firebase</h1>
        <p className="auth-copy">
          Crie um arquivo <code>.env.local</code> na pasta do projeto com as variáveis do Firebase.
          Consulte o <code>.env.example</code> como referência e reinicie o servidor de desenvolvimento.
        </p>
      </section>
    </main>
  )
}

function LoadingScreen() {
  return (
    <main className="auth-page">
      <div className="loading-indicator" role="status">
        <span className="spinner" />
        <span>Carregando sistema...</span>
      </div>
    </main>
  )
}

function LoginPage() {
  const [email, setEmail] = useState('teste@teste.com')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth) {
      setError('O Firebase não está configurado.')
      return
    }

    setLoading(true)
    setError('')
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password)
    } catch (caught) {
      const code =
        typeof caught === 'object' && caught !== null && 'code' in caught
          ? String(caught.code)
          : ''
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setError('E-mail ou senha incorretos.')
      } else if (code === 'auth/too-many-requests') {
        setError('Muitas tentativas. Aguarde um pouco e tente novamente.')
      } else if (code === 'auth/operation-not-allowed') {
        setError('Ative o provedor E-mail/senha em Authentication no Console do Firebase.')
      } else {
        setError(caught instanceof Error ? caught.message : 'Não foi possível entrar.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark"><HeartHandshake size={24} /></div>
        <p className="eyebrow">ONG · GESTÃO DE EMPRÉSTIMOS</p>
        <h1>Bem-vindo de volta</h1>
        <p className="auth-copy">Entre com a conta da equipe para continuar.</p>
        {error && <p className="message message--error" role="alert">{error}</p>}
        <form className="form-grid" onSubmit={handleSubmit}>
          <label className="field">
            <span>E-mail</span>
            <input
              autoComplete="username"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="field">
            <span>Senha</span>
            <input
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <button className="button button--primary button--wide" disabled={loading} type="submit">
            {loading ? 'Entrando...' : 'Entrar'}
            {!loading && <ArrowUpRight size={17} />}
          </button>
        </form>
        <p className="auth-footnote">As contas são gerenciadas pela administração da ONG.</p>
      </section>
      <p className="auth-bottom">Cuidado compartilhado, com carinho e responsabilidade.</p>
    </main>
  )
}

function AccessDenied({ user, error }: { user: User; error: string }) {
  const [signOutError, setSignOutError] = useState('')

  async function handleSignOut() {
    if (!auth) return
    try {
      await signOut(auth)
    } catch (caught) {
      setSignOutError(caught instanceof Error ? caught.message : 'Não foi possível sair da conta.')
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark"><HeartHandshake size={24} /></div>
        <p className="eyebrow">ACESSO RESTRITO</p>
        <h1>Conta não autorizada</h1>
        <p className="auth-copy">
          {error || 'Esta conta ainda não está liberada para acessar o sistema. Peça à administração para autorizá-la.'}
        </p>
        {!error && <p className="auth-copy">UID da conta: <code>{user.uid}</code></p>}
        {signOutError && <p className="message message--error" role="alert">{signOutError}</p>}
        <button className="button button--primary button--wide" onClick={() => void handleSignOut()} type="button">
          Sair da conta
        </button>
      </section>
    </main>
  )
}

function AppLayout({ user }: { user: User }) {
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')

  async function handleSignOut() {
    if (!auth) return
    setSigningOut(true)
    setSignOutError('')
    try {
      await signOut(auth)
    } catch (caught) {
      setSignOutError(caught instanceof Error ? caught.message : 'Não foi possível sair da conta.')
    } finally {
      setSigningOut(false)
    }
  }

  const links = [
    { to: '/', label: 'Início', icon: Home, end: true },
    { to: '/emprestar', label: 'Emprestar', icon: ArrowUpRight, end: false },
    { to: '/devolver', label: 'Devolver', icon: RotateCcw, end: false },
    { to: '/itens', label: 'Itens', icon: Package, end: false },
  ]

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link aria-label="Início" className="brand" to="/">
          <span className="brand-mark brand-mark--small"><HeartHandshake size={20} /></span>
          <span className="brand-name">Projeto <span>Teste</span></span>
        </Link>
        <nav aria-label="Navegação principal" className="main-nav">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
              end={end}
              key={to}
              to={to}
            >
              <Icon size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="account-area">
          <span className="account-avatar" aria-hidden="true">{(user.email ?? 'E').charAt(0).toUpperCase()}</span>
          <span className="account-email">{user.email ?? 'Equipe'}</span>
          <button
            aria-label="Sair do sistema"
            className="icon-button sign-out-button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            title="Sair"
            type="button"
          ><LogOut size={17} /></button>
        </div>
      </header>
      <main className="content">
        {signOutError && <p className="message message--error" role="alert">{signOutError}</p>}
        <Outlet context={{ operatorEmail: user.email ?? user.uid }} />
      </main>
      <footer className="app-footer">
        <span>Projeto Teste</span>
        <span>Gestão simples, cuidado que circula.</span>
      </footer>
    </div>
  )
}

function AuthenticatedApp({ user }: { user: User }) {
  const operatorEmail = user.email ?? user.uid

  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route element={<AppLayout user={user} />}>
            <Route index element={<HomePage />} />
            <Route path="emprestar" element={<LoanPage operatorEmail={operatorEmail} />} />
            <Route path="devolver" element={<ReturnsPage operatorEmail={operatorEmail} />} />
            <Route path="itens" element={<ItemsPage />} />
            <Route path="*" element={<Navigate replace to="/" />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}

function AuthenticationGate() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [accessError, setAccessError] = useState('')

  useEffect(() => {
    const firebaseAuth = auth
    const firestore = db
    if (!firebaseAuth || !firestore) {
      return
    }
    let active = true
    const unsubscribe = onAuthStateChanged(firebaseAuth, (currentUser) => {
      setUser(currentUser)
      setAccessError('')
      if (!currentUser) {
        setAuthorized(false)
        setLoading(false)
        return
      }

      setLoading(true)
      void getDoc(doc(firestore, 'staff', currentUser.uid))
        .then((staffRecord) => {
          if (active) setAuthorized(staffRecord.exists())
        })
        .catch((caught: unknown) => {
          if (active) {
            setAuthorized(false)
            setAccessError(
              caught instanceof Error
                ? `Não foi possível verificar o acesso: ${caught.message}`
                : 'Não foi possível verificar o acesso desta conta.',
            )
          }
        })
        .finally(() => {
          if (active) setLoading(false)
        })
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  if (loading) return <LoadingScreen />
  if (!user) return <LoginPage />
  return authorized ? <AuthenticatedApp user={user} /> : <AccessDenied error={accessError} user={user} />
}

function App() {
  if (!isFirebaseConfigured || !auth) {
    return <ConfigurationNotice />
  }
  return <AuthenticationGate />
}

export default App
