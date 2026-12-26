import { Suspense } from 'react'
import { lazyPage } from './lib/lazy-page'
import { Route, Routes, useLocation } from 'react-router-dom'
import RouteErrorBoundary from './components/RouteErrorBoundary'
import CommandPalette from './components/CommandPalette'
import CourtBackdrop from './components/CourtBackdrop'
import RouteWipe from './components/RouteWipe'
import { PageSkeleton } from './components/skeletons'
import Home from './pages/Home'
import RequireFlag from './components/RequireFlag'

const CreateGame = lazyPage(() => import('./pages/CreateGame'))
const GameBuilder = lazyPage(() => import('./pages/GameBuilder'))
const Presentation = lazyPage(() => import('./pages/Presentation'))
const Callback = lazyPage(() => import('./pages/Callback'))
const ImportGame = lazyPage(() => import('./pages/ImportGame'))
const SharedDraftResults = lazyPage(() => import('./pages/SharedDraftResults'))
const Stats = lazyPage(() => import('./pages/Stats'))
const PlayerProfile = lazyPage(() => import('./pages/PlayerProfile'))
const GameReplay = lazyPage(() => import('./pages/GameReplay'))
const QuickGame = lazyPage(() => import('./pages/QuickGame'))
const Settings = lazyPage(() => import('./pages/Settings'))
const BlindRanking = lazyPage(() => import('./pages/BlindRanking'))
const BlindRankingGroup = lazyPage(() => import('./pages/BlindRankingGroup'))
const WhosePick = lazyPage(() => import('./pages/WhosePick'))
const SongAuction = lazyPage(() => import('./pages/SongAuction'))
const Admin = lazyPage(() => import('./pages/Admin'))
const CreateTierList = lazyPage(() => import('./pages/CreateTierList'))
const TierListBuilder = lazyPage(() => import('./pages/TierListBuilder'))
const TierListPresent = lazyPage(() => import('./pages/TierListPresent'))
const TierListDisplay = lazyPage(() => import('./pages/TierListDisplay'))
const PlayerBuzzer = lazyPage(() => import('./pages/PlayerBuzzer'))
const CreateTournament = lazyPage(() => import('./pages/CreateTournament'))
const TournamentBuilder = lazyPage(() => import('./pages/TournamentBuilder'))
const CreateSeason = lazyPage(() => import('./pages/CreateSeason'))
const SeasonBoard = lazyPage(() => import('./pages/SeasonBoard'))
const CreateDraftBoard = lazyPage(() => import('./pages/CreateDraftBoard'))
const DraftBoardHome = lazyPage(() => import('./pages/DraftBoardHome'))
const DraftSessionRoom = lazyPage(() => import('./pages/DraftSessionRoom'))
const DraftPresentation = lazyPage(() => import('./pages/DraftPresentation'))
const CreatePopularityGame = lazyPage(() => import('./pages/CreatePopularityGame'))
const PopularityPresent = lazyPage(() => import('./pages/PopularityPresent'))
const CreateTimelineGame = lazyPage(() => import('./pages/CreateTimelineGame'))
const TimelinePresent = lazyPage(() => import('./pages/TimelinePresent'))

export default function App() {
  const { pathname } = useLocation()
  return (
    <>
    <CourtBackdrop />
    <RouteWipe />
    <RouteErrorBoundary key={pathname}>
    <CommandPalette />
    <Suspense fallback={<PageSkeleton />}>
    <div key={pathname} className="animate-page-in">
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/new" element={<CreateGame />} />
      <Route path="/quick" element={<QuickGame />} />
      <Route path="/games/:gameId/edit" element={<GameBuilder />} />
      <Route path="/games/:gameId/present" element={<Presentation />} />
      <Route path="/callback" element={<Callback />} />
      <Route path="/import" element={<ImportGame />} />
      <Route path="/share/results" element={<SharedDraftResults />} />
      <Route path="/stats" element={<Stats />} />
      <Route path="/players/:name" element={<PlayerProfile />} />
      <Route path="/games/:gameId/replay" element={<GameReplay />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/settings" element={<Settings />} />
      <Route path="/buzz" element={<PlayerBuzzer />} />
      <Route path="/buzz/:code" element={<PlayerBuzzer />} />
      <Route
        path="/tierlists/new"
        element={
          <RequireFlag flag="tier-lists">
            <CreateTierList />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/edit"
        element={
          <RequireFlag flag="tier-lists">
            <TierListBuilder />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/present"
        element={
          <RequireFlag flag="tier-lists">
            <TierListPresent />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/display"
        element={
          <RequireFlag flag="tier-lists">
            <TierListDisplay />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/rank-together"
        element={
          <RequireFlag flag="tier-lists">
            <BlindRankingGroup />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/whose-pick"
        element={
          <RequireFlag flag="tier-lists">
            <WhosePick />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/auction"
        element={
          <RequireFlag flag="tier-lists">
            <SongAuction />
          </RequireFlag>
        }
      />
      <Route
        path="/tierlists/:tierListId/blind"
        element={
          <RequireFlag flag="tier-lists">
            <BlindRanking />
          </RequireFlag>
        }
      />
      <Route
        path="/tournaments/new"
        element={
          <RequireFlag flag="tournaments">
            <CreateTournament />
          </RequireFlag>
        }
      />
      <Route
        path="/tournaments/:tournamentId"
        element={
          <RequireFlag flag="tournaments">
            <TournamentBuilder />
          </RequireFlag>
        }
      />
      <Route
        path="/seasons/new"
        element={
          <RequireFlag flag="seasons">
            <CreateSeason />
          </RequireFlag>
        }
      />
      <Route
        path="/seasons/:seasonId"
        element={
          <RequireFlag flag="seasons">
            <SeasonBoard />
          </RequireFlag>
        }
      />
      <Route
        path="/drafts/new"
        element={
          <RequireFlag flag="draft">
            <CreateDraftBoard />
          </RequireFlag>
        }
      />
      <Route
        path="/drafts/:boardId"
        element={
          <RequireFlag flag="draft">
            <DraftBoardHome />
          </RequireFlag>
        }
      />
      <Route
        path="/drafts/:boardId/sessions/:sessionId"
        element={
          <RequireFlag flag="draft">
            <DraftSessionRoom />
          </RequireFlag>
        }
      />
      <Route
        path="/drafts/:boardId/sessions/:sessionId/present"
        element={
          <RequireFlag flag="draft">
            <DraftPresentation />
          </RequireFlag>
        }
      />
      <Route
        path="/popularity/new"
        element={
          <RequireFlag flag="popularity">
            <CreatePopularityGame />
          </RequireFlag>
        }
      />
      <Route
        path="/popularity/:gameId/present"
        element={
          <RequireFlag flag="popularity">
            <PopularityPresent />
          </RequireFlag>
        }
      />
      <Route
        path="/timeline/new"
        element={
          <RequireFlag flag="timeline">
            <CreateTimelineGame />
          </RequireFlag>
        }
      />
      <Route
        path="/timeline/:gameId/present"
        element={
          <RequireFlag flag="timeline">
            <TimelinePresent />
          </RequireFlag>
        }
      />
    </Routes>
    </div>
    </Suspense>
    </RouteErrorBoundary>
    </>
  )
}
