import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { UploadCloud, Users, ShieldCheck, Archive, RotateCcw } from 'lucide-react';
import { useApi, refresh } from '../../lib/query';
import { api, message } from '../../lib/api';
import { useAuth } from '../auth/AuthProvider';
import type { Church, Page, User } from '../../lib/types';
import { Busy, Empty, Failure, Heading, Pagination } from '../../components/ui';
export default function Admin() { const { user } = useAuth(); return user?.role === 'SUPER_ADMIN' ? <SuperAdminWorkspace/> : <ChurchAdminDashboard/>; }
function SuperAdminWorkspace() { const { user } = useAuth(); const [status, setStatus] = useState('PENDING'); const [page, setPage] = useState(1); const users = useApi<Page<User>>(`/users?limit=10&page=${page}${status ? `&status=${status}` : ''}`); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function change(id: string, field: 'role' | 'status', value: string) { setBusy(true); setError(''); try { await api.patch(`/users/${id}/${field}`, { [field]: value }); await refresh(); } catch (e: unknown) { setError(message(e)); } finally { setBusy(false); } }
  return <><Heading eyebrow="STEWARD YOUR COMMUNITY" title="Admin workspace">Care for the people. Curate the sound.</Heading><ChurchSetup/><ChurchAdminManagement/><div className="quick-links"><Link to="/admin/upload"><UploadCloud/><div><strong>Add to the library</strong><span>Artists, albums & audio</span></div></Link><Link to="/playlists"><ShieldCheck/><div><strong>Rehearsal sets</strong><span>Create, arrange, publish</span></div></Link><Link to="/rehearsals"><Users/><div><strong>Bring people together</strong><span>Manage the rehearsal schedule</span></div></Link></div><div className="section-heading mt-8"><h2>Community access</h2><label className="text-sm">Account status<select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="PENDING">Pending approval</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="">All accounts</option></select></label></div>{error && <p className="error mb-4" role="alert">{error}</p>}{users.isPending ? <Busy/> : users.error ? <Failure error={users.error} retry={() => void users.refetch()}/> : !users.data.data.length ? <Empty title="You’re all caught up">No accounts match this filter.</Empty> : <><div className="panel">{users.data.data.map((u) => <div className="user-row" key={u.id}><div className="min-w-0 flex-1"><h3>{u.name}</h3><p className="subtle text-sm break-all">{u.email}</p><span className="text-xs subtle">{u.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Member'} · {u.status}</span></div>{u.id !== user?.id ? <div className="flex flex-wrap gap-2"><button className="btn secondary" disabled={busy} onClick={() => { const value = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'; if (confirm(`${value === 'ACTIVE' ? 'Activate' : 'Suspend'} ${u.name}?`)) void change(u.id, 'status', value); }}>{u.status === 'ACTIVE' ? 'Suspend' : u.status === 'PENDING' ? 'Approve' : 'Reactivate'}</button><button className="btn secondary" disabled={busy} onClick={() => { const value = u.role === 'SUPER_ADMIN' ? 'MEMBER' : 'SUPER_ADMIN'; if (confirm(`Change ${u.name}’s role to ${value}?`)) void change(u.id, 'role', value); }}>{u.role === 'SUPER_ADMIN' ? 'Make member' : 'Make Super Admin'}</button></div> : <span className="pill">You</span>}</div>)}</div><Pagination page={page} totalPages={users.data.totalPages} setPage={setPage}/></>}</>;
}

function ChurchAdminDashboard() { const churches = useApi<Church[]>("/churches/managed"); return <><Heading eyebrow="YOUR CHURCH LIBRARY" title="Church admin">Manage music and rehearsals for your church.</Heading><div className="panel p-5"><h2>Your churches</h2>{churches.data?.map(church => <p className="my-3" key={church.id}><strong>{church.name}</strong></p>)}<div className="flex flex-wrap gap-3 mt-4"><Link className="btn" to="/admin/upload"><UploadCloud size={18}/>Add or manage music</Link><Link className="btn secondary" to="/playlists"><ShieldCheck size={18}/>Rehearsal sets</Link><Link className="btn secondary" to="/rehearsals"><Users size={18}/>Schedule rehearsals</Link></div></div></>; }

function ChurchAdminManagement() {
  const churches = useApi<Church[]>('/churches/admin'); const [churchId, setChurchId] = useState('');
  return <section className="panel p-5 mt-6"><h2>Church administrators</h2><p className="subtle my-2">Assign catalog management to active members of a church.</p><label>Church<select value={churchId} onChange={event => setChurchId(event.target.value)}><option value="">Choose a church</option>{churches.data?.filter(church => !church.isArchived).map(church => <option key={church.id} value={church.id}>{church.name}</option>)}</select></label>{churchId && <ChurchMemberRoles churchId={churchId}/>}</section>;
}

function ChurchMemberRoles({ churchId }: { churchId: string }) {
  const members = useApi<Array<{ id: string; name: string; email: string; role: 'MEMBER' | 'CHURCH_ADMIN' }>>(`/churches/${churchId}/members`); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function toggle(userId: string, role: 'MEMBER' | 'CHURCH_ADMIN') { setBusy(true); setError(''); try { await api.patch(`/churches/${churchId}/members/${userId}/role`, { role }); await refresh(); } catch (cause: unknown) { setError(message(cause)); } finally { setBusy(false); } }
  return <div className="mt-4">{error && <p className="error" role="alert">{error}</p>}{members.data?.map(member => <div className="user-row" key={member.id}><div className="flex-1 min-w-0"><strong>{member.name}</strong><p className="subtle text-sm break-all">{member.email}</p></div><span className="pill">{member.role === 'CHURCH_ADMIN' ? 'Church Admin' : 'Member'}</span><button className="btn secondary" disabled={busy} onClick={() => void toggle(member.id, member.role === 'CHURCH_ADMIN' ? 'MEMBER' : 'CHURCH_ADMIN')}>{member.role === 'CHURCH_ADMIN' ? 'Remove admin' : 'Make Church Admin'}</button></div>)}</div>;
}

function ChurchSetup() {
  const churches = useApi<Church[]>('/churches/admin'); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [saved, setSaved] = useState('');
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const logo = data.get('logo'); setBusy(true); setError(''); setSaved('');
    try {
      let logoAssetId: string | null = null;
      if (logo instanceof File && logo.size) {
        if (!/\.(jpe?g|png|webp)$/iu.test(logo.name) || !['image/jpeg', 'image/png', 'image/webp'].includes(logo.type) || logo.size > Number(import.meta.env.VITE_IMAGE_MAX_BYTES || 5242880)) throw new Error('Choose a JPEG, PNG or WebP logo within the configured image size limit.');
        const body = new FormData(); body.append('folder', 'churches'); body.append('file', logo);
        const uploaded = await api.post<{ id: string }>('/media/images', body, { timeout: Number(import.meta.env.VITE_MEDIA_UPLOAD_TIMEOUT_SECONDS || 120) * 1000 }); logoAssetId = uploaded.data.id;
      }
      try { await api.post('/churches', { name: String(data.get('name')).trim(), description: data.get('description') || null, logoAssetId }); }
      catch (createError) { if (logoAssetId) { try { await api.delete(`/media/${logoAssetId}`); } catch { /* The tracked media cleanup worker will remove an unused upload. */ } } throw createError; }
      form.reset(); setSaved('Church library created.'); await refresh();
    }
    catch (cause: unknown) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  async function toggleChurch(church: Church) {
    if (!church.isArchived && !confirm(`Archive “${church.name}”? Its public page and songs will no longer be browsable. Songs and membership records will be kept, and members will lose access until the church is restored.`)) return;
    setBusy(true); setError(''); setSaved('');
    try {
      if (church.isArchived) { await api.post(`/churches/${church.id}/restore`); setSaved(`${church.name} restored. Its members can access the church again.`); }
      else { await api.delete(`/churches/${church.id}`); setSaved(`${church.name} archived. Its songs and membership records were kept.`); }
      await refresh();
    }
    catch (cause: unknown) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <section className="panel p-5 mt-6"><h2>Church libraries</h2><p className="subtle my-2">Create a church for public browsing and its own public or members-only songs.</p>{churches.data?.length ? <ul className="flex flex-col gap-3 my-4">{churches.data.map(church => <li className="church-admin-row flex items-center gap-3" key={church.id}>{church.logoImageUrl ? <img className="church-admin-logo" src={church.logoImageUrl} alt=""/> : null}<strong className="min-w-0 flex-1">{church.name}</strong>{church.isArchived && <span className="pill">Archived</span>}<button type="button" className="btn secondary" disabled={busy} onClick={() => void toggleChurch(church)} aria-label={`${church.isArchived ? 'Restore' : 'Archive'} ${church.name}`}>{church.isArchived ? <RotateCcw size={16}/> : <Archive size={16} />}{church.isArchived ? 'Restore' : 'Archive'}</button></li>)}</ul> : null}<form className="form-stack mt-4" onSubmit={event => void create(event)}><label>Church name<input name="name" required minLength={2} maxLength={160} placeholder="e.g. Onebody Community Church"/></label><label>Description (optional)<textarea name="description" maxLength={2000}/></label><label>Church logo (optional)<input name="logo" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"/><span className="subtle text-xs">JPEG, PNG or WebP · up to {Math.round(Number(import.meta.env.VITE_IMAGE_MAX_BYTES || 5242880) / 1048576)} MB</span></label><button className="btn secondary" disabled={busy}>{busy ? 'Creating…' : 'Create church'}</button></form>{error && <p className="error mt-3" role="alert">{error}</p>}{saved && <p className="notice mt-3" role="status">{saved}</p>}</section>;
}
