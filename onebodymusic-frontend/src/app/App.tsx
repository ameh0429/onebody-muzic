import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthProvider';
import { Busy, Empty } from '../components/ui';
import Shell from './Shell';
import { PlayerProvider } from '../features/player/PlayerProvider';
import { PublicHeader } from '../components/PublicHeader';
const AuthPage = lazy(() => import('../features/auth/AuthPage'));
const Dashboard = lazy(() => import('../features/dashboard/Dashboard'));
const Library = lazy(() => import('../features/library/Library'));
const Details = lazy(() => import('../features/library/Details'));
const Playlists = lazy(() => import('../features/playlists/Playlists'));
const PlaylistDetail = lazy(() => import('../features/playlists/Playlists').then((m) => ({ default: m.PlaylistDetail })));
const Rehearsals = lazy(() => import('../features/rehearsals/Rehearsals'));
const RehearsalDetail = lazy(() => import('../features/rehearsals/Rehearsals').then((m) => ({ default: m.RehearsalDetail })));
const Notifications = lazy(() => import('../features/notifications/NotificationsPage'));
const Profile = lazy(() => import('../features/profile/Profile'));
const Admin = lazy(() => import('../features/admin/Admin'));
const Upload = lazy(() => import('../features/admin/Upload'));
const ChurchDirectory = lazy(() => import('../features/churches/ChurchDirectory'));
const ChurchMusic = lazy(() => import('../features/churches/ChurchMusic'));
function Home() { const { user } = useAuth(); return user ? <Shell><Dashboard/></Shell> : <ChurchDirectory/>; }
function SongLibraryPage() { const { user } = useAuth(); const page = <Library/>; return user ? <Shell>{page}</Shell> : <main className="main-content public-page"><PublicHeader/>{page}</main>; }
function SongDetailPage() { const { user } = useAuth(); const page = <Details/>; return user ? <Shell>{page}</Shell> : <main className="main-content public-page"><PublicHeader/>{page}</main>; }
function Protected({ admin = false }: { admin?: boolean }) { const { user } = useAuth(); if (!user) return <Navigate to="/login" replace/>; if (admin && user.role !== 'SUPER_ADMIN' && !user.isChurchAdmin) return <Navigate to="/" replace/>; return <Outlet/>; }
export default function App() { const { user, loading } = useAuth(); if (loading) return <Busy/>; return <BrowserRouter><PlayerProvider key={user?.id || 'signed-out'}><Suspense fallback={<Busy/>}><Routes><Route index element={<Home/>}/><Route path="/login" element={<AuthPage key="login"/>}/><Route path="/register" element={<AuthPage key="register" register/>}/><Route path="/churches" element={<ChurchDirectory/>}/><Route path="/churches/:slug" element={<ChurchMusic/>}/><Route path="/songs" element={<SongLibraryPage/>}/><Route path="/songs/:id" element={<SongDetailPage/>}/><Route element={<Protected/>}><Route element={<Shell/>}><Route path="artists" element={<Library kind="artists"/>}/><Route path="artists/:id" element={<Details kind="artists"/>}/><Route path="albums" element={<Library kind="albums"/>}/><Route path="albums/:id" element={<Details kind="albums"/>}/><Route path="playlists" element={<Playlists/>}/><Route path="playlists/:id" element={<PlaylistDetail/>}/><Route path="rehearsals" element={<Rehearsals/>}/><Route path="rehearsals/:id" element={<RehearsalDetail/>}/><Route path="notifications" element={<Notifications/>}/><Route path="profile" element={<Profile/>}/><Route element={<Protected admin/>}><Route path="admin" element={<Admin/>}/><Route path="admin/upload" element={<Upload/>}/></Route><Route path="*" element={<Empty title="This page couldn’t be found">Use the navigation to find your way back.</Empty>}/></Route></Route></Routes></Suspense></PlayerProvider></BrowserRouter>; }
