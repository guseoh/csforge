import { Link, Outlet, createRootRouteWithContext, createRoute, createRouter, lazyRouteComponent, useLocation, useNavigate, useParams, type RouterHistory } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { SearchPalette } from './components/SearchPalette'
import { UtilityMenu } from './components/UtilityMenu'
import { AppUpdatePrompt } from './components/AppUpdatePrompt'
import { AuthProvider } from './components/AuthProvider'
import { PageSkeleton } from './components/AsyncStates'
import { useAccess } from './lib/access-context'
import { isPublicPage } from './lib/access'
import { logout } from './lib/auth-api'
import { clearCloudSession } from './lib/auth-session'
import { useAuthSession } from './lib/auth-session-context'
import { clearAuthReturnLocation } from './lib/auth-return'
import { dismissHeaderPopover, toggleHeaderPopover, type HeaderPopoverId } from './lib/header-popovers'
import { defaultLearningSearch, parseLearningSearch } from './lib/learning-search'
import { defaultQuizSearch, parseQuizSearch } from './lib/quiz-search'
import { defaultWrongNoteSearch, parseWrongNoteSearch } from './lib/wrong-note-search'
import { parseReviewSearch } from './lib/review-search'
import { parseSearchSearch } from './lib/search-search'
import { parseUrlSearch, stringifyUrlSearch } from './lib/url-search'
import { parseInsightsSearch } from './lib/insights-search'
import { parseCompareSearch } from './lib/compare-search'
import { parseBookmarksSearch } from './lib/bookmarks-search'
import { guardRouteImporter, isStaleLazyChunkError } from './lib/route-errors'
import { flushPendingQuizSaves, getAppUpdateSafetySnapshot } from './lib/app-update-safety'
import { activateWaitingWorker, applyPwaUpdate } from './lib/pwa-update'
import type { ReaderPilot } from './pilot/contract'

const PublicLearningPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/PublicLearningPages')), 'PublicLearningPage')
const PublicAreaPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/PublicLearningPages')), 'PublicAreaPage')
const PublicConceptPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/PublicLearningPages')), 'PublicConceptPage')

const AreaPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/AreaPage')), 'AreaPage')
const TopicFocusPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/TopicFocusPage')), 'TopicFocusPage')
const ConceptPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/ConceptPage')), 'ConceptPage')
const ConceptComparePage = lazyRouteComponent(guardRouteImporter(() => import('./pages/ConceptComparePage')), 'ConceptComparePage')
const BookmarksPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/BookmarksPage')), 'BookmarksPage')
const LearningPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/LearningPage')), 'LearningPage')
const QuizResultPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/QuizResultPage')), 'QuizResultPage')
const QuizSessionPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/QuizSessionPage')), 'QuizSessionPage')
const QuizSetupPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/QuizSetupPage')), 'QuizSetupPage')
const WrongNotesPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/WrongNotesPage')), 'WrongNotesPage')
const WrongNoteDetailPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/WrongNoteDetailPage')), 'WrongNoteDetailPage')
const ReviewPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/ReviewPage')), 'ReviewPage')
const ImportPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/ImportPage')), 'ImportPage')
const SearchPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/SearchPage')), 'SearchPage')
const DashboardPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/DashboardPage')), 'DashboardPage')
const LoginPage = lazyRouteComponent(guardRouteImporter(() => import('./pages/LoginPage')), 'LoginPage')

const headerNavigation = [
  { to: '/learning', label: '학습', search: defaultLearningSearch },
  { to: '/quiz', label: '문제', search: defaultQuizSearch },
  { to: '/wrong-notes', label: '오답 노트', search: defaultWrongNoteSearch },
  { to: '/review', label: '복습', search: { page: 0, due: 'ALL' } },
] as const

function AppLayout() {
  const { pilot } = rootRoute.useRouteContext()
  return <AuthProvider hydratePublic={pilot?.mode === 'ssr'}><AppShell /></AuthProvider>
}

function SessionPage({ children, publicPage }: { children: ReactNode; publicPage: ReactNode }) {
  const { status } = useAuthSession()
  if (status === 'checking') {
    return <div className="session-skeleton" role="status" aria-label="로그인 상태 확인 중" aria-busy="true">
      <PageSkeleton rows={2} />
    </div>
  }
  return status === 'authenticated' ? children : publicPage
}

function HomeRoutePage() {
  return <SessionPage publicPage={<PublicLearningPage home />}><DashboardPage /></SessionPage>
}

function LearningRoutePage() {
  return <SessionPage publicPage={<PublicLearningPage />}><LearningPage /></SessionPage>
}

function AreaRoutePage() {
  return <SessionPage publicPage={<PublicAreaPage />}><AreaPage /></SessionPage>
}

function ConceptRoutePage() {
  const { status } = useAuthSession()
  const { conceptId } = useParams({ from: '/concepts/$conceptId' })
  const { pilot } = rootRoute.useRouteContext()
  if (pilot && pilot.id === Number(conceptId) && status !== 'authenticated') {
    return <PublicConceptPage loginAvailable={status === 'anonymous'} preload />
  }
  return <SessionPage publicPage={<PublicConceptPage loginAvailable={status === 'anonymous'} />}><ConceptPage /></SessionPage>
}

function ProtectedPage({ children }: { children: ReactNode }) {
  return <SessionPage publicPage={<PublicLearningPage home />}>{children}</SessionPage>
}

function SessionNotice() {
  const { status, retry, retrying } = useAuthSession()
  if (status !== 'error') return null
  return <div className="route-message error session-notice" role="alert">
    <span>로그인 상태를 확인하지 못했습니다. 공개 콘텐츠는 계속 읽을 수 있습니다.</span>
    <button type="button" className="text-button" disabled={retrying} onClick={retry}>
      {retrying ? '확인 중…' : '다시 확인'}
    </button>
  </div>
}

function AppShell() {
  const { authenticated, requestLogin } = useAccess()
  const { status } = useAuthSession()
  const [activePopover, setActivePopover] = useState<HeaderPopoverId | null>(null)
  const location = useLocation()

  useEffect(() => {
    setActivePopover(null)
  }, [location.pathname, location.searchStr, location.hash])

  useEffect(() => {
    if (activePopover === null) return

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target
      const targetPopover = target instanceof Element
        ? target.closest<HTMLElement>('[data-header-popover]')?.dataset.headerPopover
        : undefined
      const selectedPopover = targetPopover === 'utility' || targetPopover === 'account' ? targetPopover : null
      setActivePopover((current) => dismissHeaderPopover(current, { type: 'pointerdown', targetPopover: selectedPopover }))
    }

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      document.getElementById(`${activePopover}-menu-trigger`)?.focus()
      setActivePopover(null)
    }

    document.addEventListener('pointerdown', closeOnOutsidePointer)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [activePopover])

  const togglePopover = (popover: HeaderPopoverId) => {
    setActivePopover((current) => toggleHeaderPopover(current, popover))
  }
  const closePopover = () => setActivePopover(null)

  if (location.pathname === '/login') {
    return <main className="main-content"><Outlet /></main>
  }

  return (
    <div className="app-shell" onClickCapture={(event) => {
      if (status !== 'anonymous' || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const anchor = event.target instanceof Element ? event.target.closest('a') : null
      if (!anchor || anchor.target === '_blank') return
      const url = new URL(anchor.href, window.location.origin)
      if (url.origin === window.location.origin && !isPublicPage(url.pathname)) {
        event.preventDefault()
        event.stopPropagation()
        requestLogin(`${url.pathname}${url.search}${url.hash}`)
      }
    }}>
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" to="/"><span className="brand-mark" aria-hidden="true">CF</span><span>CSForge</span></Link>
          <nav className="topbar-nav" id="primary-navigation" aria-label="주요 학습 메뉴">
            {headerNavigation.map((item) => (
              <Link
                key={item.to}
                className="topbar-nav-link"
                activeProps={{ className: 'topbar-nav-link active' }}
                to={item.to}
                search={item.search}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="topbar-actions">
            <SearchPalette key={authenticated ? 'private' : 'public'} />
            <UtilityMenu open={activePopover === 'utility'} onToggle={() => togglePopover('utility')} onClose={closePopover}>
              <AuthActions onClose={closePopover} />
            </UtilityMenu>
          </div>
        </div>
      </header>
      <AppUpdatePrompt />
      <div className="content-layout">
        <SessionNotice />
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  )
}

function AuthActions({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const { requestLogin } = useAccess()
  const queryClient = useQueryClient()
  const { session } = useAuthSession()
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      onClose()
      clearCloudSession(queryClient)
      void navigate({ to: '/', replace: true })
    },
  })

  if (!session) return null
  if (session.mode !== 'CLOUD') return <span className="environment-badge environment-badge-subtle">LOCAL</span>

  if (!session.authenticated) return <button className="secondary-button" type="button" onClick={() => { onClose(); requestLogin() }}>로그인</button>

  const email = session.email ?? '로그인한 계정'

  return (
    <div className="utility-account" aria-label="계정">
      <div className="account-menu-copy">
        <strong>{email}</strong>
        <span>CSForge 소유자 계정</span>
      </div>
      <button
        className="text-button"
        type="button"
        disabled={logoutMutation.isPending}
        onClick={() => {
          clearAuthReturnLocation()
          logoutMutation.mutate()
        }}
      >
        {logoutMutation.isPending ? '로그아웃 중…' : '로그아웃'}
      </button>
      {logoutMutation.isError && <span className="error-text" role="alert">로그아웃하지 못했습니다.</span>}
    </div>
  )
}

function LoadingPage() {
  return <div className="route-state" role="status"><span className="route-state-mark" aria-hidden="true" />페이지를 불러오는 중입니다…</div>
}

function RouteErrorPage({ error }: { error: unknown }) {
  const staleChunk = isStaleLazyChunkError(error)
  const [recovering, setRecovering] = useState(false)
  const [recoveryError, setRecoveryError] = useState<string | null>(null)

  const recover = async () => {
    if (recovering) return
    setRecovering(true)
    setRecoveryError(null)
    try {
      const result = await applyPwaUpdate({
        getSafety: getAppUpdateSafetySnapshot,
        flushQuizSaves: flushPendingQuizSaves,
        activateUpdate: async () => {
          const registration = await navigator.serviceWorker?.getRegistration()
          const waiting = registration?.waiting
          if (waiting) {
            await activateWaitingWorker(waiting, async () => { waiting.postMessage({ type: 'SKIP_WAITING' }) })
          }
        },
        reload: () => window.location.reload(),
      })
      if (result.status === 'blocked' || result.status === 'save-failed') {
        setRecoveryError('저장 또는 제출 중인 작업을 마친 뒤 다시 시도해 주세요.')
      } else if (result.status === 'activation-failed') {
        setRecoveryError('업데이트를 완료하지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.')
      }
    } catch {
      setRecoveryError('복구하지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.')
    } finally {
      setRecovering(false)
    }
  }

  return (
    <div className="route-state route-state-error" role="alert">
      <strong>{staleChunk ? '페이지 파일을 불러오지 못했습니다. 연결을 확인한 뒤 앱을 새로고침하세요.' : '페이지를 불러오지 못했습니다.'}</strong>
      <button className="secondary-button" type="button" disabled={recovering} onClick={() => void recover()}>
        {recovering ? '복구 중…' : staleChunk ? '앱 새로고침' : '다시 시도'}
      </button>
      {recoveryError && <span className="error-text">{recoveryError}</span>}
    </div>
  )
}

function NotFoundPage() {
  return <div className="route-state"><strong>요청한 페이지를 찾을 수 없습니다.</strong><Link className="secondary-button" to="/">대시보드로 이동</Link></div>
}

const rootRoute = createRootRouteWithContext<{ pilot?: ReaderPilot }>()({
  component: AppLayout,
  pendingComponent: LoadingPage,
  errorComponent: RouteErrorPage,
  notFoundComponent: NotFoundPage,
})

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', validateSearch: (search) => parseInsightsSearch(search), component: HomeRoutePage })
const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login', component: LoginPage })

const learningRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/learning',
  validateSearch: (search) => parseLearningSearch(search),
  component: LearningRoutePage,
})

const areaRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/learning/$areaSlug',
  validateSearch: (search) => parseLearningSearch(search),
  component: AreaRoutePage,
})

const topicFocusRoute = createRoute({ getParentRoute: () => rootRoute, path: '/learning/$areaSlug/topics/$topicId/focus', component: () => <ProtectedPage><TopicFocusPage /></ProtectedPage> })

const conceptRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/concepts/$conceptId',
  component: ConceptRoutePage,
})

const bookmarksRoute = createRoute({ getParentRoute: () => rootRoute, path: '/bookmarks', validateSearch: parseBookmarksSearch, component: () => <ProtectedPage><BookmarksPage /></ProtectedPage> })
const compareRoute = createRoute({ getParentRoute: () => rootRoute, path: '/compare', validateSearch: parseCompareSearch, component: () => <SessionPage publicPage={<ConceptComparePage />}><ConceptComparePage /></SessionPage> })

const quizRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/quiz',
  validateSearch: (search) => parseQuizSearch(search),
  component: () => <ProtectedPage><QuizSetupPage /></ProtectedPage>,
})
const quizSessionRoute = createRoute({ getParentRoute: () => rootRoute, path: '/quiz/$quizId', component: () => <ProtectedPage><QuizSessionPage /></ProtectedPage> })
const quizResultRoute = createRoute({ getParentRoute: () => rootRoute, path: '/quiz/$quizId/result', component: () => <ProtectedPage><QuizResultPage /></ProtectedPage> })
const wrongNotesRoute = createRoute({ getParentRoute: () => rootRoute, path: '/wrong-notes', validateSearch: (search) => parseWrongNoteSearch(search), component: () => <ProtectedPage><WrongNotesPage /></ProtectedPage> })
const wrongNoteDetailRoute = createRoute({ getParentRoute: () => rootRoute, path: '/wrong-notes/$questionId', component: () => <ProtectedPage><WrongNoteDetailPage /></ProtectedPage> })
const reviewRoute = createRoute({ getParentRoute: () => rootRoute, path: '/review', validateSearch: (search) => parseReviewSearch(search), component: () => <ProtectedPage><ReviewPage /></ProtectedPage> })
const searchRoute = createRoute({ getParentRoute: () => rootRoute, path: '/search', validateSearch: (search) => parseSearchSearch(search), component: () => <SessionPage publicPage={<SearchPage />}><SearchPage /></SessionPage> })
const importRoute = createRoute({ getParentRoute: () => rootRoute, path: '/settings/import', component: () => <ProtectedPage><ImportPage /></ProtectedPage> })

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  learningRoute,
  areaRoute,
  topicFocusRoute,
  conceptRoute,
  compareRoute,
  bookmarksRoute,
  quizRoute,
  quizSessionRoute,
  quizResultRoute,
  wrongNotesRoute,
  wrongNoteDetailRoute,
  reviewRoute,
  searchRoute,
  importRoute,
])

export function createAppRouter(pilot?: ReaderPilot, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { pilot },
    history,
    defaultPendingComponent: LoadingPage,
    // Keep the client scroll lifecycle; pinned Router's server script needs its own inline bootstrap.
    scrollRestoration: history && pilot?.mode === 'ssr' ? () => false : true,
    parseSearch: parseUrlSearch,
    stringifySearch: stringifyUrlSearch,
  })
}

export const preloadPublicReader = () => PublicConceptPage.preload?.()

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
