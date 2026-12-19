import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  LayoutDashboard, Users, GraduationCap, CalendarDays, ClipboardCheck, TrendingUp,
  Award, Settings as SettingsIcon, LogOut, Menu, Search, Plus, ChevronRight, X,
  Eye, Pencil, Download, RotateCcw, Save, FileText, Trash2
} from 'lucide-react'
import './App.css'

const API = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')
const empty = (value) => value ?? '—'
const certificatePdfUrl = (certificate) =>
  certificate?.history?.find(item => item.version === certificate.currentVersion)?.pdfUrl || certificate?.pdfUrl

async function api(path, options = {}) {
  const token = localStorage.getItem('fuglide_token')
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
  })
  if (response.status === 401 && !path.startsWith('/auth/')) {
    localStorage.removeItem('fuglide_token')
    localStorage.removeItem('fuglide_admin')
    if (window.location.pathname !== '/login') window.location.replace('/login')
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase()
  const body = await response.text()
  let data = {}
  if (body.trim()) {
    if (contentType.includes('application/json') || contentType.includes('+json')) {
      try {
        data = JSON.parse(body)
      } catch {
        throw new Error(`API returned invalid JSON (HTTP ${response.status}).`)
      }
    } else {
      throw new Error(`API returned a non-JSON response (HTTP ${response.status}). Check that the backend API is deployed and configured.`)
    }
  }
  if (!response.ok) throw new Error(data.error || `Request failed (HTTP ${response.status})`)
  return data
}

function Login() {
  const navigate = useNavigate()
  const [setup, setSetup] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const handleSubmit = async (event) => {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (setup) {
        await api('/auth/bootstrap', { method: 'POST', body: JSON.stringify(form) })
        setSetup(false); setForm({ ...form, password: '' })
      } else {
        const result = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: form.email, password: form.password }) })
        localStorage.setItem('fuglide_token', result.token)
        localStorage.setItem('fuglide_admin', JSON.stringify(result.admin))
        navigate('/admin')
      }
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return (
    <main className="login-shell">
      <section className="login-brand">
        <div className="brand-mark large"><span>FG</span></div>
        <p>ADMINISTRATION</p>
      </section>
      <section className="login-card">
        <div className="login-heading"><div><span className="eyebrow">FU-GLIDE</span><h1>{setup ? 'Create administrator' : 'Welcome back'}</h1></div></div>
        <p className="muted">{setup ? 'Set up the first secure administrator account.' : 'Sign in to manage student records and training operations.'}</p>
        {error && <div className="alert error">{error}</div>}
        <form onSubmit={handleSubmit} className="form-grid">
          {setup && <label>Full name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label>}
          <label>Email address<input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></label>
          <label>Password<input required type="password" minLength={setup ? 8 : 1} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} /></label>
          <button className="button primary full" disabled={busy}>{busy ? 'Please wait…' : setup ? 'Create account' : 'Sign in'}</button>
        </form>
        <button className="text-button" onClick={() => { setSetup(!setup); setError('') }}>{setup ? 'Back to sign in' : 'Set up first administrator'}</button>
      </section>
    </main>
  )
}

function Modal({ title, onClose, children }) {
  return <div className="modal-backdrop"><div className="modal"><div className="modal-header"><h2>{title}</h2><button className="icon-button" onClick={onClose}><X size={18} /></button></div>{children}</div></div>
}

function Layout() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const admin = JSON.parse(localStorage.getItem('fuglide_admin') || '{}')
  const logout = () => { localStorage.removeItem('fuglide_token'); localStorage.removeItem('fuglide_admin'); navigate('/login') }
  const sections = [
    { label: 'DASHBOARD', items: [['/admin', 'Overview', LayoutDashboard]] },
    { label: 'STUDENTS', items: [['/admin/students', 'All Students', Users], ['/admin/students/add', 'Register Student', Plus]] },
    { label: 'ACADEMICS', items: [['/admin/courses', 'Courses', GraduationCap], ['/admin/batches', 'Batches', CalendarDays], ['/admin/attendance', 'Attendance', ClipboardCheck], ['/admin/progress', 'Course Progress', TrendingUp], ['/admin/completed-students', 'Completed Students', Award]] },
    { label: 'CERTIFICATES', items: [['/admin/certificates', 'All Certificates', FileText], ['/admin/certificate-templates', 'Certificate Templates', Award]] },
    { label: 'SYSTEM', items: [['/admin/settings', 'Settings', SettingsIcon]] },
  ]
  return <div className={`app-shell ${open ? 'nav-open' : ''}`}>
    <aside className="sidebar">
      <div className="sidebar-brand"><div className="brand-mark"><span>FG</span></div><div><strong>FU-GLIDE</strong><small>Innovation Network</small></div></div>
      <nav>{sections.map(section => <div className="nav-section" key={section.label}><span>{section.label}</span>{section.items.map(([path, label, Icon]) => <NavLink key={path} to={path} end={path === '/admin'} onClick={() => setOpen(false)}><Icon size={18} /><b>{label}</b></NavLink>)}</div>)}</nav>
      <button className="logout" onClick={logout}><LogOut size={18} />Sign out</button>
    </aside>
    <div className="main-area">
      <header className="topbar"><button className="menu-button" onClick={() => setOpen(!open)}><Menu size={21} /></button><div className="topbar-title">Student Administration</div><div className="admin-chip"><span>{admin.name?.[0] || 'A'}</span><div><strong>{admin.name || 'Administrator'}</strong><small>{admin.role || 'Administrator'}</small></div></div></header>
      <div className="content"><Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/add" element={<AddStudent />} />
        <Route path="/students/:id" element={<StudentProfile />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/batches" element={<Batches />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/completed" element={<Completed />} />
        <Route path="/completed-students" element={<Completed />} />
        <Route path="/certificates" element={<Certificates />} />
        <Route path="/certificates/:enrollmentId/edit" element={<CertificateEditor />} />
        <Route path="/certificate-templates" element={<CertificateTemplates />} />
        <Route path="/settings" element={<Settings />} />
      </Routes></div>
    </div>
  </div>
}

function PageHeader({ title, description, action }) {
  return <div className="page-header"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>
}

function StatCard({ label, value, icon: Icon, tone }) {
  return <article className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={20} /></div><div><span>{label}</span><strong>{value ?? 0}</strong></div></article>
}

function Dashboard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api('/dashboard').then(setData).catch(err => setError(err.message)) }, [])
  if (error) return <div className="alert error">{error}</div>
  if (!data) return <div className="loading">Loading dashboard…</div>
  const s = data.stats
  return <>
    <PageHeader title="Overview" description="Training and student activity at a glance" />
    <div className="stats-grid">
      <StatCard label="Total Students" value={s.students} icon={Users} tone="purple" />
      <StatCard label="Active Students" value={s.active} icon={TrendingUp} tone="green" />
      <StatCard label="Available Courses" value={s.courses} icon={GraduationCap} tone="gold" />
      <StatCard label="Batches" value={s.batches} icon={CalendarDays} tone="blue" />
      <StatCard label="Completed Students" value={s.completed} icon={Award} tone="purple" />
      <StatCard label="Certificates" value={s.certificates} icon={ClipboardCheck} tone="gold" />
    </div>
    <div className="dashboard-grid">
      <article className="panel"><div className="panel-header"><h2>Recent Registrations</h2><NavLink to="/admin/students">View all <ChevronRight size={15} /></NavLink></div>
        <div className="table-wrap"><table><thead><tr><th>Student</th><th>ID</th><th>College</th><th>Registered</th></tr></thead><tbody>{data.recentStudents.map(s => <tr key={s._id}><td><strong>{s.fullName}</strong></td><td>{s.studentId}</td><td>{empty(s.college)}</td><td>{new Date(s.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>
      </article>
      <article className="panel"><div className="panel-header"><h2>Upcoming Batches</h2></div>
        {data.upcomingBatches.length ? data.upcomingBatches.map(b => <div className="list-row" key={b._id}><div className="date-tile"><span>{new Date(b.startDate).toLocaleString('en', { month: 'short' })}</span><strong>{new Date(b.startDate).getDate()}</strong></div><div><strong>{b.name}</strong><p>{b.course?.name} · {b.startTime}–{b.endTime}</p></div></div>) : <div className="empty">No upcoming batches</div>}
      </article>
    </div>
  </>
}

function Courses() {
  const [courses, setCourses] = useState([])
  const [modal, setModal] = useState(false)
  const [form, setForm] = useState({ name: '', category: '', description: '', duration: '', totalHours: '', mode: 'Online', fee: '', syllabus: '', status: 'Active' })
  const load = () => api('/courses').then(setCourses)
  useEffect(() => { load() }, [])
  const submit = async e => { e.preventDefault(); await api('/courses', { method: 'POST', body: JSON.stringify({ ...form, totalHours: Number(form.totalHours), fee: Number(form.fee) }) }); setModal(false); setForm({ name: '', category: '', description: '', duration: '', totalHours: '', mode: 'Online', fee: '', syllabus: '', status: 'Active' }); load() }
  const toggle = async c => { await api(`/courses/${c._id}`, { method: 'PUT', body: JSON.stringify({ status: c.status === 'Active' ? 'Inactive' : 'Active' }) }); load() }
  return <>
    <PageHeader title="Courses" description="Create and manage training programs" action={<button className="button primary" onClick={() => setModal(true)}><Plus size={17} />Add course</button>} />
    <div className="card-grid">{courses.map(c => <article className="course-card" key={c._id}><div className="course-card-top"><span className={`status ${c.status.toLowerCase()}`}>{c.status}</span><span className="course-id">{c.courseId}</span></div><h2>{c.name}</h2><p>{c.description || 'No description provided.'}</p><div className="course-meta"><span>{c.category || 'General'}</span><span>{c.duration || 'Flexible'}</span><span>{c.mode}</span></div><div className="card-actions"><button className="button secondary" onClick={() => toggle(c)}>{c.status === 'Active' ? 'Deactivate' : 'Activate'}</button></div></article>)}</div>
    {!courses.length && <div className="empty panel">No courses have been created.</div>}
    {modal && <Modal title="Add new course" onClose={() => setModal(false)}><form onSubmit={submit} className="form-grid two"><label>Course name<input required value={form.name} onChange={e => setForm({...form,name:e.target.value})}/></label><label>Category<input value={form.category} onChange={e => setForm({...form,category:e.target.value})}/></label><label>Duration<input value={form.duration} onChange={e => setForm({...form,duration:e.target.value})} placeholder="e.g. 4 weeks"/></label><label>Total hours<input type="number" value={form.totalHours} onChange={e => setForm({...form,totalHours:e.target.value})}/></label><label>Mode<select value={form.mode} onChange={e => setForm({...form,mode:e.target.value})}><option>Online</option><option>Offline</option><option>Hybrid</option></select></label><label>Fee (optional)<input type="number" value={form.fee} onChange={e => setForm({...form,fee:e.target.value})}/></label><label className="span-2">Description<textarea value={form.description} onChange={e => setForm({...form,description:e.target.value})}/></label><label className="span-2">Syllabus<textarea value={form.syllabus} onChange={e => setForm({...form,syllabus:e.target.value})}/></label><div className="form-actions span-2"><button type="button" className="button secondary" onClick={() => setModal(false)}>Cancel</button><button className="button primary">Create course</button></div></form></Modal>}
  </>
}

function Batches() {
  const [batches,setBatches]=useState([]), [courses,setCourses]=useState([]), [modal,setModal]=useState(false), [editingId,setEditingId]=useState('')
  const [error,setError]=useState('')
  const [form,setForm]=useState({ course:'',name:'',startDate:'',endDate:'',days:['Monday','Tuesday','Wednesday','Thursday','Friday'],startTime:'09:00',endTime:'10:30',instructor:'',capacity:30,status:'Upcoming',timezone:'Asia/Kolkata'})
  const load=()=>Promise.all([api('/batches'),api('/courses')]).then(([b,c])=>{setBatches(b);setCourses(c)})
  useEffect(() => { load() }, [])
  const openCreate=()=>{setEditingId('');setError('');setForm({ course:'',name:'',startDate:'',endDate:'',days:['Monday','Tuesday','Wednesday','Thursday','Friday'],startTime:'09:00',endTime:'10:30',instructor:'',capacity:30,status:'Upcoming',timezone:'Asia/Kolkata'});setModal(true)}
  const openEdit=b=>{
    setEditingId(b._id);setError('')
    setForm({
      course:b.course?._id||b.course||'',name:b.name||'',startDate:b.startDate||'',endDate:b.endDate||'',
      days:b.days?.length?b.days:['Monday','Tuesday','Wednesday','Thursday','Friday'],startTime:b.startTime||'09:00',
      endTime:b.endTime||'10:30',instructor:b.instructor||'',capacity:b.capacity||30,status:b.status||'Upcoming',timezone:b.timezone||'Asia/Kolkata'
    })
    setModal(true)
  }
  const submit=async e=>{
    e.preventDefault();setError('')
    if(form.endDate&&form.startDate&&form.endDate<form.startDate){setError('Expected end date cannot be before the start date');return}
    if(form.endTime&&form.startTime&&form.endTime<=form.startTime){setError('Class end time must be later than class start time');return}
    try{
      await api(editingId?`/batches/${editingId}`:'/batches',{
        method:editingId?'PUT':'POST',body:JSON.stringify({...form,capacity:Number(form.capacity)})
      })
      setModal(false);setEditingId('');load()
    }catch(err){setError(err.message)}
  }
  return <>
    <PageHeader title="Batches" description="Manage course schedules and capacity" action={<button className="button primary" onClick={openCreate}><Plus size={17}/>Create batch</button>} />
    <div className="panel table-wrap"><table><thead><tr><th>Batch</th><th>Course</th><th>Schedule</th><th>Timing</th><th>Instructor</th><th>Status</th><th>Actions</th></tr></thead><tbody>{batches.map(b=><tr key={b._id}><td><strong>{b.name}</strong><small className="cell-id">{b.batchId}</small></td><td>{b.course?.name}</td><td>{b.startDate} – {b.endDate}<small className="cell-id">{b.days?.join(', ')}</small></td><td>{b.startTime}–{b.endTime}</td><td>{b.instructor || '—'}</td><td><span className={`status ${b.status.toLowerCase()}`}>{b.status}</span></td><td><button className="certificate-action" onClick={()=>openEdit(b)}><Pencil size={14}/>Edit</button></td></tr>)}</tbody></table></div>
    {modal&&<Modal title={editingId?'Edit batch':'Create batch'} onClose={()=>{setModal(false);setEditingId('')}}><form onSubmit={submit} className="form-grid two">
      {error&&<div className="alert error span-2">{error}</div>}
      <label>Course<select required value={form.course} onChange={e=>setForm({...form,course:e.target.value})}><option value="">Select course</option>{courses.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
      <label>Batch name<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      <label>Start date<input required type="date" value={form.startDate} onChange={e=>setForm({...form,startDate:e.target.value})}/></label>
      <label>Expected end date<input required type="date" value={form.endDate} onChange={e=>setForm({...form,endDate:e.target.value})}/></label>
      <label>Start time<input required type="time" value={form.startTime} onChange={e=>setForm({...form,startTime:e.target.value})}/></label>
      <label>End time<input required type="time" value={form.endTime} onChange={e=>setForm({...form,endTime:e.target.value})}/></label>
      <label>Instructor<input value={form.instructor} onChange={e=>setForm({...form,instructor:e.target.value})}/></label>
      <label>Capacity<input required type="number" min="1" value={form.capacity} onChange={e=>setForm({...form,capacity:e.target.value})}/></label>
      <label>Status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}><option>Upcoming</option><option>Ongoing</option><option>Completed</option><option>Cancelled</option></select></label>
      <label>Class days<input value={form.days.join(', ')} onChange={e=>setForm({...form,days:e.target.value.split(',').map(x=>x.trim()).filter(Boolean)})}/></label>
      <div className="form-actions span-2"><button type="button" className="button secondary" onClick={()=>{setModal(false);setEditingId('')}}>Cancel</button><button className="button primary">{editingId?'Save changes':'Create batch'}</button></div>
    </form></Modal>}
  </>
}

function Students() {
  const navigate = useNavigate()
  const [students,setStudents]=useState([]), [search,setSearch]=useState('')
  const [studentToDelete,setStudentToDelete]=useState(null), [deletePassword,setDeletePassword]=useState('')
  const [deleteError,setDeleteError]=useState(''), [deletingStudentId,setDeletingStudentId]=useState('')
  const [success,setSuccess]=useState('')
  const deleteRequestInProgress=useRef(false)
  const load=()=>api('/students').then(setStudents)
  useEffect(() => { load() }, [])
  const submitSearch=async e=>{e.preventDefault();api(`/students?search=${encodeURIComponent(search)}`).then(setStudents)}
  const openDelete=student=>{
    setStudentToDelete(student);setDeletePassword('');setDeleteError('');setSuccess('')
  }
  const closeDelete=()=>{
    if(deleteRequestInProgress.current)return
    setStudentToDelete(null);setDeletePassword('');setDeleteError('')
  }
  const confirmDelete=async e=>{
    e.preventDefault()
    if(!studentToDelete||deleteRequestInProgress.current)return
    deleteRequestInProgress.current=true
    setDeleteError('');setDeletingStudentId(studentToDelete._id)
    try{
      await api(`/students/${studentToDelete._id}`,{method:'DELETE',body:JSON.stringify({password:deletePassword})})
      setStudents(current=>current.filter(student=>student._id!==studentToDelete._id))
      setSuccess(`${studentToDelete.fullName} (${studentToDelete.studentId}) was deleted successfully.`)
      setStudentToDelete(null);setDeletePassword('')
    }catch(err){setDeletePassword('');setDeleteError(err.message)}
    finally{deleteRequestInProgress.current=false;setDeletingStudentId('')}
  }
  return <>
    <PageHeader title="All Students" description="Search, review and manage student records" action={<NavLink className="button primary" to="/admin/students/add"><Plus size={17}/>Register student</NavLink>} />
    {success&&<div className="alert" role="status">{success}</div>}
    <div className="panel">
      <form className="table-toolbar" onSubmit={submitSearch}><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, ID, email or college"/></div><button className="button secondary">Search</button></form>
      <div className="table-wrap"><table><thead><tr><th>Student</th><th>ID</th><th>College</th><th>Department</th><th>Contact</th><th>Enrollments</th><th>Actions</th></tr></thead><tbody>{students.map(s=><tr key={s._id}><td><strong>{s.fullName}</strong><small className="cell-id">{s.email}</small></td><td>{s.studentId}</td><td>{empty(s.college)}</td><td>{empty(s.department)}</td><td>{s.mobile}</td><td><span className="count-chip">{s.enrollments?.length||0}</span></td><td><div className="row-actions"><button className="icon-button" aria-label={`View ${s.fullName}`} onClick={()=>navigate(`/admin/students/${s._id}`)}><ChevronRight size={17}/></button><button className="button danger" disabled={Boolean(deletingStudentId)} onClick={()=>openDelete(s)}><Trash2 size={14}/>Delete</button></div></td></tr>)}</tbody></table></div>
    </div>
    {studentToDelete&&<Modal title="Confirm Student Deletion" onClose={closeDelete}>
      <form className="form-grid" onSubmit={confirmDelete}>
        <p>Delete <strong>{studentToDelete.fullName}</strong> (Student ID: <strong>{studentToDelete.studentId}</strong>)? Only this student record will be deleted; enrollment and certificate history will remain.</p>
        {deleteError&&<div className="alert error" role="alert">{deleteError}</div>}
        <label>Re-enter your admin login password<input type="password" required value={deletePassword} autoComplete="off" onChange={e=>setDeletePassword(e.target.value)}/></label>
        <div className="form-actions"><button type="button" className="button secondary" disabled={Boolean(deletingStudentId)} onClick={closeDelete}>Cancel</button><button className="button danger" disabled={Boolean(deletingStudentId)||!deletePassword}>{deletingStudentId?'Deleting…':'Confirm Delete'}</button></div>
      </form>
    </Modal>}
  </>
}

function AddStudent() {
  const navigate=useNavigate()
  const [courses,setCourses]=useState([]),[batches,setBatches]=useState([]),[error,setError]=useState('')
  const [form,setForm]=useState({
    fullName:'',dob:'',gender:'',email:'',mobile:'',whatsapp:'',address:'',city:'',state:'',pinCode:'',country:'India',
    college:'',department:'',degree:'',academicYear:'',registerNumber:'',
    course:'',batch:'',enrollmentDate:new Date().toISOString().slice(0,10),startDate:'',expectedEndDate:''
  })
  useEffect(()=>{ api('/courses').then(items => {
    const unique = []
    for (const course of items) {
      const name = course.name.trim().toLowerCase()
      const existing = unique.find(item => item.name.trim().toLowerCase() === name)
      if (!existing) unique.push(course)
      else if (existing.status !== 'Active' && course.status === 'Active') {
        unique[unique.indexOf(existing)] = course
      }
    }
    setCourses(unique)
  }) },[])
  useEffect(()=>{if(form.course)api(`/batches?course=${form.course}`).then(setBatches);else setBatches([])},[form.course])
  const update=e=>setForm({...form,[e.target.name]:e.target.value})
  const submit=async e=>{
    e.preventDefault();setError('')
    try{
      const {course,batch,enrollmentDate,startDate,expectedEndDate,...student}=form
      const created=await api('/students',{method:'POST',body:JSON.stringify(student)})
      await api('/enrollments',{method:'POST',body:JSON.stringify({student:created._id,course,batch,enrollmentDate,startDate,expectedEndDate,status:'Upcoming'})})
      navigate(`/admin/students/${created._id}`)
    }catch(err){setError(err.message)}
  }
  const selectedBatch=batches.find(b=>b._id===form.batch)
  return <>
    <PageHeader title="Register Student" description="Create a permanent student profile and first enrollment" />
    {error&&<div className="alert error">{error}</div>}
    <form onSubmit={submit} className="form-layout">
      <section className="form-section"><h2>Personal details</h2><div className="form-grid two"><label>Full name<input name="fullName" required value={form.fullName} onChange={update}/></label><label>Date of birth<input name="dob" type="date" value={form.dob} onChange={update}/></label><label>Gender<select name="gender" value={form.gender} onChange={update}><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option></select></label><label>Email address<input name="email" required type="email" value={form.email} onChange={update}/></label><label>Mobile number<input name="mobile" required value={form.mobile} onChange={update}/></label><label>WhatsApp number<input name="whatsapp" value={form.whatsapp} onChange={update}/></label></div></section>
      <section className="form-section"><h2>Address</h2><div className="form-grid two"><label className="span-2">Address<textarea name="address" value={form.address} onChange={update}/></label><label>City<input name="city" value={form.city} onChange={update}/></label><label>State<input name="state" value={form.state} onChange={update}/></label><label>PIN code<input name="pinCode" value={form.pinCode} onChange={update}/></label><label>Country<input name="country" value={form.country} onChange={update}/></label></div></section>
      <section className="form-section"><h2>Education</h2><div className="form-grid two"><label>College / Institution<input name="college" value={form.college} onChange={update}/></label><label>Department<input name="department" value={form.department} onChange={update}/></label><label>Degree / Course<input name="degree" value={form.degree} onChange={update}/></label><label>Academic year<input name="academicYear" value={form.academicYear} onChange={update}/></label><label>Register number<input name="registerNumber" value={form.registerNumber} onChange={update}/></label></div></section>
      <section className="form-section"><h2>Course enrollment</h2><div className="form-grid two"><label>Course<select name="course" required value={form.course} onChange={update}><option value="">Select course</option>{courses.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select></label><label>Batch<select name="batch" required value={form.batch} onChange={update}><option value="">Select batch</option>{batches.map(b=><option key={b._id} value={b._id}>{b.name}</option>)}</select></label><label>Enrollment date<input name="enrollmentDate" type="date" value={form.enrollmentDate} onChange={update}/></label><label>Course start date<input name="startDate" type="date" value={form.startDate} onChange={update}/></label><label>Expected completion date<input name="expectedEndDate" type="date" value={form.expectedEndDate} onChange={update}/></label></div>{selectedBatch&&<div className="batch-summary"><strong>{selectedBatch.name}</strong><span>{selectedBatch.days?.join(', ')}</span><span>{selectedBatch.startTime}–{selectedBatch.endTime}</span><span>Capacity: {selectedBatch.capacity}</span></div>}</section>
      <div className="form-actions"><button type="button" className="button secondary" onClick={()=>navigate('/admin/students')}>Cancel</button><button className="button primary">Register student</button></div>
    </form>
  </>
}

function StudentProfile() {
  const {id}=useParams(),navigate=useNavigate()
  const [student,setStudent]=useState(null),[tab,setTab]=useState('personal'),[error,setError]=useState('')
  const load=()=>api(`/students/${id}`).then(setStudent).catch(e=>setError(e.message))
  useEffect(() => { load() }, [id])
  if(error)return<div className="alert error">{error}</div>
  if(!student)return<div className="loading">Loading student…</div>
  return <>
    <button className="back-button" onClick={()=>navigate('/admin/students')}>← All students</button>
    <section className="profile-header"><div className="avatar">{student.photoUrl?<img src={student.photoUrl} alt={`${student.fullName} profile`}/>:student.fullName?.split(' ').map(x=>x[0]).slice(0,2).join('')}</div><div><h1>{student.fullName}</h1><p>{student.studentId} · {student.email}</p></div><button className="button secondary" onClick={()=>setTab('certificates')}><Award size={15}/>Certificates</button><button className="button secondary download-record" onClick={()=>window.print()}>Download record</button></section>
    <div className="tabs">{['personal','enrollments','attendance','progress','certificates'].map(t=><button key={t} className={tab===t?'active':''} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==='personal'&&<section className="profile-grid"><Info title="Contact" items={[['Email',student.email],['Mobile',student.mobile],['WhatsApp',student.whatsapp],['Address',[student.address,student.city,student.state,student.pinCode].filter(Boolean).join(', ')]]}/><Info title="Education" items={[['College',student.college],['Department',student.department],['Degree',student.degree],['Academic year',student.academicYear],['Register number',student.registerNumber]]}/></section>}
    {tab==='enrollments'&&<div className="panel table-wrap"><table><thead><tr><th>Course</th><th>Batch</th><th>Dates</th><th>Attendance</th><th>Progress</th><th>Status</th></tr></thead><tbody>{student.enrollments.map(e=><tr key={e._id}><td><strong>{e.course?.name}</strong></td><td>{e.batch?.name}</td><td>{e.startDate} – {e.expectedEndDate}</td><td>{e.attendancePercentage}%</td><td>{e.progressPercentage}%</td><td><span className={`status ${e.status.toLowerCase()}`}>{e.status}</span></td></tr>)}</tbody></table></div>}
    {tab==='attendance'&&<Attendance studentId={student._id}/>}
    {tab==='progress'&&<Progress studentId={student._id} enrollments={student.enrollments}/>}
    {tab==='certificates'&&<Certificates studentId={student._id}/>}
  </>
}

function Info({title,items}){return <article className="panel info-card"><h2>{title}</h2>{items.map(([k,v])=><div className="info-row" key={k}><span>{k}</span><strong>{empty(v)}</strong></div>)}</article>}

function Attendance({studentId}) {
  const [batches,setBatches]=useState([]),[batch,setBatch]=useState(''),[date,setDate]=useState(new Date().toISOString().slice(0,10)),[enrollments,setEnrollments]=useState([]),[attendance,setAttendance]=useState({}),[error,setError]=useState('')
  useEffect(()=>{if(!studentId)api('/batches').then(setBatches)},[studentId])
  useEffect(()=>{if(batch)api('/enrollments').then(e=>setEnrollments(e.filter(x=>x.batch?._id===batch||x.batch===batch)))},[batch])
  useEffect(()=>{if(studentId)api('/enrollments').then(e=>setEnrollments(e.filter(x=>x.student?._id===studentId)))},[studentId])
  const save=async enrollment=>{
    try{const result=await api('/attendance',{method:'POST',body:JSON.stringify({enrollment:enrollment._id,student:enrollment.student?._id||studentId,batch:enrollment.batch?._id||batch,sessionDate:date,status:attendance[enrollment._id]?.status||'Present',remarks:attendance[enrollment._id]?.remarks||''})});setError('Attendance saved. '+result.percentage+'% attendance.')}catch(e){setError(e.message)}
  }
  return <section><div className="filter-bar">{!studentId&&<><select value={batch} onChange={e=>setBatch(e.target.value)}><option value="">Select batch</option>{batches.map(b=><option key={b._id} value={b._id}>{b.name}</option>)}</select><input type="date" value={date} onChange={e=>setDate(e.target.value)}/></>}</div>{error&&<div className="alert">{error}</div>}<div className="panel table-wrap"><table><thead><tr><th>Student</th><th>Status</th><th>Remarks</th><th></th></tr></thead><tbody>{enrollments.map(e=><tr key={e._id}><td><strong>{e.student?.fullName||'Selected student'}</strong></td><td><select value={attendance[e._id]?.status||'Present'} onChange={ev=>setAttendance({...attendance,[e._id]:{...attendance[e._id],status:ev.target.value}})}><option>Present</option><option>Absent</option><option>Late</option></select></td><td><input value={attendance[e._id]?.remarks||''} onChange={ev=>setAttendance({...attendance,[e._id]:{...attendance[e._id],remarks:ev.target.value}})} placeholder="Optional remark"/></td><td><button className="button secondary" onClick={()=>save(e)}>Save</button></td></tr>)}</tbody></table></div></section>
}

function Progress({studentId,enrollments=[]}) {
  const [items,setItems]=useState(enrollments),[selected,setSelected]=useState(enrollments[0]?._id||''),[form,setForm]=useState({totalTopics:0,completedTopics:0,assignmentsGiven:0,assignmentsCompleted:0,practicalSessions:0,practicalCompletion:0,assessmentStatus:'Not Started',finalEvaluation:'',instructorRemarks:''}),[error,setError]=useState('')
  useEffect(()=>{if(studentId&&!enrollments.length)api(`/enrollments?student=${studentId}`).then(setItems)},[studentId,enrollments])
  useEffect(()=>{if(selected)api(`/progress/${selected}`).then(p=>p&&setForm({...form,...p}))},[selected])
  const save=async()=>{
    setError('')
    try{
      await api(`/progress/${selected}`,{method:'PUT',body:JSON.stringify(form)})
      setError('Progress saved successfully.')
    }catch(e){setError(e.message)}
  }
  const selectedEnrollment=items.find(e=>e._id===selected)
  const percentage=form.totalTopics?Math.round(Number(form.completedTopics)/Number(form.totalTopics)*100):0
  return <section>
    {items.length>1&&<div className="filter-bar"><select value={selected} onChange={e=>setSelected(e.target.value)}>{items.map(e=><option key={e._id} value={e._id}>{e.course?.name} · {e.batch?.name}</option>)}</select></div>}
    {items.length===0&&<div className="empty panel">No enrollments found.</div>}
    {selected&&<div className="progress-layout"><div className="panel progress-form"><h2>{selectedEnrollment?.course?.name||'Course progress'}</h2>{error&&<div className="alert">{error}</div>}<div className="form-grid two">{[['totalTopics','Total topics','number'],['completedTopics','Completed topics','number'],['assignmentsGiven','Assignments given','number'],['assignmentsCompleted','Assignments completed','number'],['practicalSessions','Practical sessions','number'],['practicalCompletion','Practical completion','number']].map(([key,label,type])=><label key={key}>{label}<input type={type} min="0" value={form[key]||0} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}<label>Assessment status<select value={form.assessmentStatus} onChange={e=>setForm({...form,assessmentStatus:e.target.value})}><option>Not Started</option><option>In Progress</option><option>Almost Completed</option><option>Completed</option></select></label><label>Final evaluation<input value={form.finalEvaluation||''} onChange={e=>setForm({...form,finalEvaluation:e.target.value})}/></label><label className="span-2">Instructor remarks<textarea value={form.instructorRemarks||''} onChange={e=>setForm({...form,instructorRemarks:e.target.value})}/></label></div><div className="form-actions"><button className="button primary" onClick={save}>Save progress</button></div></div><aside className="panel progress-summary"><div className="progress-ring" style={{'--progress':`${percentage}%`}}><span>{percentage}%</span></div><h3>{percentage===100?'Completed':percentage>=75?'Almost Completed':percentage>0?'In Progress':'Not Started'}</h3><p>{form.completedTopics||0} of {form.totalTopics||0} topics completed</p>{percentage===100&&<CompleteEnrollment enrollment={selected} refresh={()=>window.location.reload()}/>}</aside></div>}
  </section>
}

function CompleteEnrollment({enrollment,refresh}) {
  const [confirming,setConfirming]=useState(false),[date,setDate]=useState(new Date().toISOString().slice(0,10)),[error,setError]=useState('')
  const complete=async()=>{setError('');try{await api(`/enrollments/${enrollment}/complete`,{method:'POST',body:JSON.stringify({actualCompletionDate:date})});setConfirming(false);refresh()}catch(e){setError(e.message)}}
  return <>{error&&<div className="alert error">{error}</div>}<button className="button primary full" onClick={()=>setConfirming(true)}>Mark as completed</button>{confirming&&<Modal title="Confirm course completion" onClose={()=>setConfirming(false)}><div className="confirm-copy"><p>Completion is an authorized change and will make this enrollment eligible for certificate generation.</p><label>Actual completion date<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div><div className="form-actions"><button className="button secondary" onClick={()=>setConfirming(false)}>Cancel</button><button className="button primary" onClick={complete}>Confirm completion</button></div></Modal>}</>
}

function Completed() {
  const navigate=useNavigate()
  const [enrollments,setEnrollments]=useState([]),[courses,setCourses]=useState([]),[batches,setBatches]=useState([])
  const [search,setSearch]=useState(''),[course,setCourse]=useState(''),[batch,setBatch]=useState(''),[date,setDate]=useState(''),[certificateStatus,setCertificateStatus]=useState('')
  const [sort,setSort]=useState('date'),[page,setPage]=useState(1),[error,setError]=useState('')
  const load=async()=>{
    try {
      const params=new URLSearchParams()
      if(search)params.set('search',search)
      if(course)params.set('course',course)
      if(batch)params.set('batch',batch)
      if(date)params.set('completionDate',date)
      if(certificateStatus)params.set('certificateStatus',certificateStatus)
      const list=await api(`/completed?${params}`)
      setEnrollments(list);setPage(1);setError('')
    } catch(e){setError(e.message)}
  }
  useEffect(()=>{api('/courses').then(setCourses);api('/batches').then(setBatches)},[])
  useEffect(()=>{load()},[course,batch,date,certificateStatus])
  const sorted=[...enrollments].sort((a,b)=>sort==='name'?a.student?.fullName.localeCompare(b.student?.fullName):String(b.actualCompletionDate||'').localeCompare(String(a.actualCompletionDate||'')))
  const pageSize=10,totalPages=Math.max(1,Math.ceil(sorted.length/pageSize))
  const visible=sorted.slice((page-1)*pageSize,page*pageSize)
  const exportCsv=()=>{
    const rows=[['Student ID','Student Name','College','Department','Course','Batch','Start Date','Completion Date','Certificate Status'],
      ...sorted.map(e=>[e.student?.studentId,e.student?.fullName,e.student?.college,e.student?.department,e.course?.name,e.batch?.name,e.startDate,e.actualCompletionDate,e.certificate?.status||'Not Generated'])]
    const csv=rows.map(row=>row.map(value=>`"${String(value||'').replace(/"/g,'""')}"`).join(',')).join('\r\n')
    const blob=new Blob([csv],{type:'text/csv;charset=utf-8'})
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='fuglide-completed-students.csv';link.click();URL.revokeObjectURL(link.href)
  }
  const download=async certificate=>{
  const url=certificatePdfUrl(certificate)
  if(!url)return
  try{await downloadPdf(url,`${certificate.certificateNumber}.pdf`)}catch(e){setError(e.message)}
  }
  return <>
    <PageHeader title="Completed Students" description="Completed course enrollments and their individual certificate records" action={<button className="button secondary" onClick={exportCsv}><Download size={16}/>Export CSV</button>}/>
    {error&&<div className="alert error">{error}</div>}
    <div className="panel completed-panel">
      <div className="completed-filters">
        <div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==='Enter'&&load()} placeholder="Student name, ID, college"/></div>
        <select value={course} onChange={e=>setCourse(e.target.value)}><option value="">All courses</option>{courses.map(c=><option key={c._id} value={c._id}>{c.name}</option>)}</select>
        <select value={batch} onChange={e=>setBatch(e.target.value)}><option value="">All batches</option>{batches.map(b=><option key={b._id} value={b._id}>{b.name}</option>)}</select>
        <input aria-label="Completion date" type="date" value={date} onChange={e=>setDate(e.target.value)}/>
        <select value={certificateStatus} onChange={e=>setCertificateStatus(e.target.value)}><option value="">All certificate statuses</option><option>Not Generated</option><option>Generated</option><option>Issued</option></select>
        <select aria-label="Sort completed students" value={sort} onChange={e=>setSort(e.target.value)}><option value="date">Latest completion</option><option value="name">Student name</option></select>
        <button className="button secondary" onClick={load}>Filter</button>
      </div>
      <div className="table-wrap"><table><thead><tr><th>Student</th><th>College / Department</th><th>Course / Batch</th><th>Dates</th><th>Certificate</th><th>Actions</th></tr></thead><tbody>{visible.map(e=>{
        const cert=e.certificate
        const status=cert?.status||'Not Generated'
        return <tr key={e._id}>
          <td><div className="student-cell"><div className="avatar small">{e.student?.photoUrl?<img src={e.student.photoUrl} alt={`${e.student.fullName} profile`}/>:e.student?.fullName?.split(' ').map(x=>x[0]).slice(0,2).join('')}</div><div><strong>{e.student?.fullName}</strong><small className="cell-id">{e.student?.studentId}</small></div></div></td>
          <td>{empty(e.student?.college)}<small className="cell-id">{empty(e.student?.department)}</small></td>
          <td><strong>{e.course?.name}</strong><small className="cell-id">{e.batch?.name}</small></td>
          <td>Start: {e.startDate||'—'}<small className="cell-id">Completed: {e.actualCompletionDate||'—'}</small></td>
          <td><span className={`status ${status==='Issued'||status==='Generated'?'active':'upcoming'}`}>{status}</span></td>
          <td><div className="row-actions">
            <button title="View student" className="icon-button" onClick={()=>navigate(`/admin/students/${e.student?._id}`)}><Eye size={16}/></button>
            <button className="certificate-action" onClick={()=>navigate(`/admin/certificates/${e._id}/edit?view=1`)}><Eye size={14}/>View</button>
            <button className="certificate-action" onClick={()=>navigate(`/admin/certificates/${e._id}/edit`)}><Pencil size={14}/>Edit</button>
            <button className="certificate-action" onClick={()=>navigate(`/admin/certificates/${e._id}/edit`)}><FileText size={14}/>Generate</button>
            {certificatePdfUrl(cert)&&<button className="certificate-action" onClick={()=>download(cert)}><Download size={14}/>Download</button>}
          </div></td>
        </tr>
      })}</tbody></table></div>
      {!visible.length&&<div className="empty">No completed enrollments match these filters.</div>}
      <div className="pagination"><span>{sorted.length} completed enrollment{sorted.length===1?'':'s'}</span><div><button className="button secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><span>Page {page} of {totalPages}</span><button className="button secondary" disabled={page>=totalPages} onClick={()=>setPage(page+1)}>Next</button></div></div>
    </div>
  </>
}

function Certificates({studentId}) {
  const navigate=useNavigate()
  const [completed,setCompleted]=useState([]),[certificates,setCertificates]=useState([]),[error,setError]=useState('')
  const load=async()=>{try{const [e,c]=await Promise.all([api('/completed'),api('/certificates')]);setCompleted(studentId?e.filter(x=>x.student?._id===studentId):e);setCertificates(studentId?c.filter(x=>x.student?._id===studentId):c)}catch(x){setError(x.message)}}
  useEffect(()=>{load()},[studentId])
  const download=async cert=>{try{await downloadPdf(certificatePdfUrl(cert),`${cert.certificateNumber}.pdf`)}catch(e){setError(e.message)}}
  return <>
    {!studentId&&<PageHeader title="All Certificates" description="Certificate drafts, generated files and issue history"/>}
    {error&&<div className="alert error">{error}</div>}
    <div className="panel table-wrap"><table><thead><tr><th>Certificate number</th><th>Student</th><th>Course</th><th>Completion date</th><th>Status</th><th>Actions</th></tr></thead><tbody>{completed.map(e=>{
      const cert=certificates.find(item=>item.enrollment?._id===e._id)
      const status=cert?.status||'Not Generated'
      return <tr key={e._id}><td><strong>{cert?.certificateNumber||'Assigned on edit'}</strong></td><td>{e.student?.fullName}<small className="cell-id">{e.student?.studentId}</small></td><td>{e.course?.name}</td><td>{e.actualCompletionDate}</td><td><span className={`status ${status==='Generated'||status==='Issued'?'active':'upcoming'}`}>{status}</span></td><td><div className="certificate-row-actions"><button className="certificate-action" onClick={()=>navigate(`/admin/certificates/${e._id}/edit?view=1`)}><Eye size={14}/>View</button><button className="certificate-action" onClick={()=>navigate(`/admin/certificates/${e._id}/edit`)}><Pencil size={14}/>Edit</button><button className="certificate-action" onClick={()=>navigate(`/admin/certificates/${e._id}/edit`)}><FileText size={14}/>Generate</button>{certificatePdfUrl(cert)&&<button className="certificate-action" onClick={()=>download(cert)}><Download size={14}/>Download</button>}</div></td></tr>
    })}</tbody></table></div>
    {!completed.length&&<div className="empty panel">No completed enrollments are eligible for certificates.</div>}
    {!studentId&&certificates.length>0&&<div className="panel table-wrap" style={{marginTop:20}}><table><thead><tr><th>Certificate</th><th>Student</th><th>Course</th><th>Template version</th><th>Version history</th><th>Status</th><th>Download</th></tr></thead><tbody>{certificates.map(c=><tr key={c._id}><td><strong>{c.certificateNumber}</strong></td><td>{c.student?.fullName}</td><td>{c.course?.name}</td><td>{c.templateVersion}</td><td>{c.history?.length||0}</td><td><span className="status active">{c.status}</span></td><td>{certificatePdfUrl(c)&&<button className="certificate-action" onClick={()=>downloadPdf(certificatePdfUrl(c),`${c.certificateNumber}.pdf`)}><Download size={14}/>Download</button>}</td></tr>)}</tbody></table></div>}
  </>
}

async function downloadPdf(url, filename) {
  const response=await fetch(url,{headers:{Authorization:`Bearer ${localStorage.getItem('fuglide_token')}`}})
  if(!response.ok){
    const contentType=(response.headers.get('content-type')||'').toLowerCase()
    const result=contentType.includes('application/json')||contentType.includes('+json')?await response.json():null
    throw new Error(result?.error||`Unable to download certificate (HTTP ${response.status})`)
  }
  const blob=await response.blob()
  const objectUrl=URL.createObjectURL(blob)
  const link=document.createElement('a');link.href=objectUrl;link.download=filename;link.click()
  URL.revokeObjectURL(objectUrl)
}

async function createCertificatePdf(data) {
  const { jsPDF } = await import('jspdf')
  const pdf=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true})
  const width=297,height=210,align=data.textAlignment||'center'
  pdf.setFillColor(255,255,255);pdf.rect(0,0,width,height,'F')
  pdf.setDrawColor(101,51,166);pdf.setLineWidth(1.1);pdf.rect(8,8,width-16,height-16)
  pdf.setDrawColor(212,167,44);pdf.setLineWidth(.45);pdf.rect(11,11,width-22,height-22)
  pdf.setFillColor(101,51,166);pdf.rect(11,11,5,4,'F');pdf.rect(width-16,height-15,5,4,'F')
  const x=align==='left'?34:align==='right'?width-34:width/2
  const textOptions={align}
  const draw=(text,y,size,color=[38,35,45],font='normal',maxWidth=220,maxLines=2)=>{
    if(!text)return y
    pdf.setFont('helvetica',font);pdf.setFontSize(size);pdf.setTextColor(...color)
    let lines=pdf.splitTextToSize(String(text),maxWidth)
    if(lines.length>maxLines){
      lines=lines.slice(0,maxLines)
      lines[maxLines-1]=`${lines[maxLines-1].slice(0,Math.max(1,lines[maxLines-1].length-3))}...`
    }
    pdf.text(lines,x,y,textOptions)
    return y+lines.length*(size*.42)+2
  }
  let y=37
  y=draw(data.companyName,y,18,[101,51,166],'bold',230)+4
  pdf.setDrawColor(212,167,44);pdf.setLineWidth(.7);pdf.line(width/2-27,y,width/2+27,y);y+=13
  y=draw(data.certificateTitle,y,22,[101,51,166],'bold',235)+5
  y=draw(`Certificate No. ${data.certificateNumber}`,y,10,[119,113,129],'normal',235)+8
  y=draw(data.studentName,y,Math.max(20,Math.min(32,Number(data.fontSize||12)+14)),[38,35,45],'bold',235)+8
  y=draw(data.body,y,Number(data.fontSize||12),[70,66,77],'normal',220,4)+5
  y=draw(data.courseName,y,Math.max(14,Number(data.fontSize||12)+2),[101,51,166],'bold',225)+7
  y=draw(`Internship dates: ${data.internshipStartDate} to ${data.internshipEndDate}`,y,11,[70,66,77],'normal',230)+4
  draw(`Issue date: ${data.certificateIssueDate}`,y,10,[119,113,129],'normal',220)
  pdf.setDrawColor(157,143,173);pdf.setLineWidth(.35);pdf.line(width/2-28,height-30,width/2+28,height-30)
  draw(data.signatoryName,height-30,11,[38,35,45],'bold',150)
  draw(data.signatoryDesignation,height-24,9,[119,113,129],'normal',150)
  return pdf
}

function CertificatePreview({data}) {
  return <div className="certificate-paper" data-align={data.textAlignment||'center'}>
    <div className="certificate-paper-inner">
      <div className="certificate-company">{data.companyName||'Company name'}</div>
      <div className="certificate-rule"></div>
      <div className="certificate-title">{data.certificateTitle||'Certificate title'}</div>
      <div className="certificate-number">Certificate No. {data.certificateNumber||'—'}</div>
      <div className="certificate-student" style={{fontSize:`${Math.max(22,Math.min(38,Number(data.fontSize||12)+16))}px`}}>{data.studentName||'Student full name'}</div>
      {data.body&&<div className="certificate-body" style={{fontSize:`${data.fontSize||12}px`}}>{data.body}</div>}
      <div className="certificate-course">{data.courseName||'Course / Internship title'}</div>
      <div className="certificate-dates">Internship dates: {data.internshipStartDate||'—'} to {data.internshipEndDate||'—'}</div>
      <div className="certificate-issue">Issue date: {data.certificateIssueDate||'—'}</div>
      <div className="certificate-signature"><strong>{data.signatoryName||'Authorized signatory'}</strong><span>{data.signatoryDesignation||'Designation'}</span></div>
    </div>
  </div>
}

function CertificateEditor() {
  const {enrollmentId}=useParams(),navigate=useNavigate(),location=useLocation()
  const [certificate,setCertificate]=useState(null),[data,setData]=useState(null),[template,setTemplate]=useState(null)
  const [error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const [viewOnly,setViewOnly]=useState(new URLSearchParams(location.search).get('view')==='1')
  const previewRef=useRef(null)
  const load=async()=>{
    try {
      const [cert,defaultTemplate]=await Promise.all([api(`/completed/${enrollmentId}/certificate`),api('/certificate-templates/default')])
      setCertificate(cert);setData(cert.data);setTemplate(defaultTemplate);setError('')
    } catch(e){setError(e.message)}
  }
  useEffect(()=>{load()},[enrollmentId])
  const change=(key,value)=>setData(current=>({...current,[key]:value}))
  const save=async()=>{
    setError('');setMessage('')
    try{
      const saved=await api(`/certificates/${certificate._id}`,{method:'PUT',body:JSON.stringify({data,templateVersion:certificate.templateVersion})})
      setCertificate(saved);setData(saved.data);setMessage('Certificate draft saved.')
      return saved
    }catch(e){setError(e.message);return null}
  }
  const generate=async()=>{
    setError('');setMessage('')
    const required=['companyName','certificateTitle','certificateNumber','studentName','courseName','internshipStartDate','internshipEndDate','certificateIssueDate','signatoryName']
    const missing=required.filter(key=>!String(data[key]||'').trim())
    if(missing.length){setError(`Complete required fields: ${missing.join(', ')}`);return}
    const hasGeneratedHistory=certificate.history?.some(item=>item.pdfUrl)
    if(hasGeneratedHistory&&!window.confirm('A PDF version already exists. Generate a new version? Previous versions will be preserved.'))return
    setBusy(true)
    try{
      const saved=await api(`/certificates/${certificate._id}`,{method:'PUT',body:JSON.stringify({data,templateVersion:certificate.templateVersion})})
      setCertificate(saved);setData(saved.data)
      const pdf=await createCertificatePdf(saved.data)
      const pdfBase64=pdf.output('datauristring').split(',')[1]
      const generated=await api(`/certificates/${saved._id}/generate`,{method:'POST',body:JSON.stringify({data:saved.data,pdfBase64,templateVersion:saved.templateVersion,confirmRegenerate:hasGeneratedHistory})})
      setCertificate(generated);setData(generated.data);setMessage(`PDF generated (version ${generated.currentVersion}).`)
    }catch(e){setError(e.message)}finally{setBusy(false)}
  }
  const issue=async()=>{
    if(!window.confirm('Issue this generated certificate? This records it as officially issued.'))return
    try{const updated=await api(`/certificates/${certificate._id}/issue`,{method:'POST'});setCertificate(updated);setMessage('Certificate issued.')}
    catch(e){setError(e.message)}
  }
  const restore=()=>{
    if(!template)return
    const keep=['certificateNumber','studentName','courseName','internshipStartDate','internshipEndDate','certificateIssueDate']
    const next={...template.fields}
    keep.forEach(key=>{next[key]=data[key]})
    setData(next);setMessage('Default template styling and text restored. Save to apply.')
  }
  if(error&&!certificate)return <div className="alert error">{error}</div>
  if(!certificate||!data)return <div className="loading">Loading certificate…</div>
  const current=certificate.history?.find(item=>item.version===certificate.currentVersion)
  return <>
    <button className="back-button" onClick={()=>navigate(`/admin/students/${certificate.student?._id}`)}>← Student profile</button>
    <PageHeader title={viewOnly?'View Certificate':'Certificate Editor'} description={`${certificate.student?.fullName} · ${certificate.course?.name} · ${certificate.certificateNumber}`} action={viewOnly?<button className="button primary" onClick={()=>setViewOnly(false)}><Pencil size={16}/>Edit Certificate</button>:null}/>
    {error&&<div className="alert error">{error}</div>}{message&&<div className="alert">{message}</div>}
    <div className="certificate-editor-layout">
      <section className="form-section certificate-editor-controls">
        <h2>Certificate details</h2>
        <div className="form-grid">
          {[['companyName','Company name'],['certificateTitle','Certificate title'],['certificateNumber','Certificate number'],['studentName','Student name'],['courseName','Course / internship title'],['internshipStartDate','Internship start date','date'],['internshipEndDate','Internship completion date','date'],['certificateIssueDate','Certificate issue date','date'],['body','Certificate body / approved wording','textarea'],['signatoryName','Authorized signatory'],['signatoryDesignation','Designation']].map(([key,label,type])=><label key={key}>{label}{type==='textarea'?<textarea disabled={viewOnly} value={data[key]||''} onChange={e=>change(key,e.target.value)} placeholder="Enter company-approved wording"/>:<input disabled={viewOnly} type={type||'text'} value={data[key]||''} onChange={e=>change(key,e.target.value)}/>}</label>)}
          <label>Text alignment<select disabled={viewOnly} value={data.textAlignment||'center'} onChange={e=>change('textAlignment',e.target.value)}><option value="center">Center</option><option value="left">Left</option><option value="right">Right</option></select></label>
          <label>Text size<input disabled={viewOnly} type="number" min="9" max="18" value={data.fontSize||12} onChange={e=>change('fontSize',e.target.value)}/></label>
        </div>
        <div className="certificate-status-line">Status: <span className={`status ${(certificate.status==='Generated'||certificate.status==='Issued')?'active':'upcoming'}`}>{certificate.status}</span> · Template v{certificate.templateVersion} · Version {certificate.currentVersion}</div>
        <div className="form-actions wrap-actions">
          {!viewOnly&&<button className="button secondary" onClick={restore}><RotateCcw size={15}/>Restore default</button>}
          {!viewOnly&&<button className="button secondary" disabled={busy} onClick={save}><Save size={15}/>Save Changes</button>}
          <button className="button secondary" onClick={()=>previewRef.current?.scrollIntoView({behavior:'smooth'})}><Eye size={15}/>Preview</button>
          {!viewOnly&&<button className="button primary" disabled={busy} onClick={generate}>{busy?'Generating…':'Generate PDF'}</button>}
          {current?.pdfUrl&&<button className="button secondary" onClick={()=>downloadPdf(current.pdfUrl,`${certificate.certificateNumber}-v${current.version}.pdf`)}><Download size={15}/>Download PDF</button>}
          {certificate.status==='Generated'&&<button className="button primary" onClick={issue}>Issue Certificate</button>}
          <button className="button secondary" onClick={()=>navigate(`/admin/students/${certificate.student?._id}`)}>Cancel</button>
        </div>
        {certificate.history?.length>1&&<div className="certificate-history"><strong>Saved certificate versions</strong>{certificate.history.map(item=><div key={item.version}><span>v{item.version} · {item.status} · template v{item.templateVersion}</span>{item.pdfUrl&&<button className="text-button" onClick={()=>downloadPdf(item.pdfUrl,`${certificate.certificateNumber}-v${item.version}.pdf`)}>Download</button>}</div>)}</div>}
      </section>
      <section className="certificate-preview-panel" ref={previewRef}><div className="panel-header"><h2>Live A4 landscape preview</h2><span>297 × 210 mm</span></div><CertificatePreview data={data}/></section>
    </div>
  </>
}

function CertificateTemplates() {
  const [template,setTemplate]=useState(null),[fields,setFields]=useState(null),[error,setError]=useState(''),[message,setMessage]=useState('')
  const load=()=>api('/certificate-templates/default').then(item=>{setTemplate(item);setFields(item.fields)}).catch(e=>setError(e.message))
  useEffect(()=>{load()},[])
  if(!fields)return <div className="loading">Loading certificate template…</div>
  const save=async event=>{
    event.preventDefault();setError('');setMessage('')
    try{const updated=await api('/certificate-templates/default',{method:'PUT',body:JSON.stringify({name:template.name,fields})});setTemplate(updated);setFields(updated.fields);setMessage(`Template saved as version ${updated.version}. New certificates use this version.`)}
    catch(e){setError(e.message)}
  }
  const restore=async()=>{
    if(!window.confirm('Restore the FU-GLIDE default template? This creates a new version; existing certificates are unchanged.'))return
    try{const updated=await api('/certificate-templates/default/restore',{method:'POST'});setTemplate(updated);setFields(updated.fields);setMessage(`Default template restored as version ${updated.version}.`)}
    catch(e){setError(e.message)}
  }
  return <>
    <PageHeader title="Certificate Templates" description={`Version ${template.version} · changes apply only to new certificate drafts`} action={<button className="button secondary" onClick={restore}><RotateCcw size={16}/>Restore default</button>}/>
    {error&&<div className="alert error">{error}</div>}{message&&<div className="alert">{message}</div>}
    <div className="certificate-editor-layout">
      <form className="form-section certificate-editor-controls" onSubmit={save}><h2>Default template settings</h2><div className="form-grid">
        <label>Company name<input required value={fields.companyName||''} onChange={e=>setFields({...fields,companyName:e.target.value})}/></label>
        <label>Certificate title<input required value={fields.certificateTitle||''} onChange={e=>setFields({...fields,certificateTitle:e.target.value})}/></label>
        <label>Certificate body / approved wording<textarea value={fields.body||''} onChange={e=>setFields({...fields,body:e.target.value})} placeholder="Enter company-approved wording"/></label>
        <label>Signatory name<input value={fields.signatoryName||''} onChange={e=>setFields({...fields,signatoryName:e.target.value})}/></label>
        <label>Signatory designation<input value={fields.signatoryDesignation||''} onChange={e=>setFields({...fields,signatoryDesignation:e.target.value})}/></label>
        <label>Text alignment<select value={fields.textAlignment||'center'} onChange={e=>setFields({...fields,textAlignment:e.target.value})}><option value="center">Center</option><option value="left">Left</option><option value="right">Right</option></select></label>
        <label>Text size<input type="number" min="9" max="18" value={fields.fontSize||12} onChange={e=>setFields({...fields,fontSize:e.target.value})}/></label>
      </div><div className="form-actions"><button className="button primary"><Save size={15}/>Save new version</button></div></form>
      <section className="certificate-preview-panel"><div className="panel-header"><h2>Live template preview</h2><span>A4 landscape</span></div><CertificatePreview data={{...fields,certificateNumber:'FGI-YYYY-0001',studentName:'Student full name',courseName:'Course / Internship title',internshipStartDate:'Start date',internshipEndDate:'Completion date',certificateIssueDate:'Issue date'}}/></section>
    </div>
  </>
}

function Settings() {
  const [form,setForm]=useState({companyName:'FU-GLIDE Innovation Intelligence Network',signatory:'',contactEmail:'',contactPhone:''}),[saved,setSaved]=useState('')
  useEffect(()=>{ api('/settings').then(setForm) },[])
  const save=async e=>{e.preventDefault();try{await api('/settings',{method:'PUT',body:JSON.stringify(form)});setSaved('Settings saved successfully.')}catch(err){setSaved(err.message)}}
  return <><PageHeader title="Settings" description="Configure company branding and certificate details"/><form onSubmit={save} className="form-layout"><section className="form-section"><h2>Company information</h2><div className="form-grid two"><label>Company name<input value={form.companyName} onChange={e=>setForm({...form,companyName:e.target.value})}/></label><label>Contact email<input type="email" value={form.contactEmail||''} onChange={e=>setForm({...form,contactEmail:e.target.value})}/></label><label>Contact phone<input value={form.contactPhone||''} onChange={e=>setForm({...form,contactPhone:e.target.value})}/></label><label>Authorized signatory<input value={form.signatory||''} onChange={e=>setForm({...form,signatory:e.target.value})}/></label></div></section>{saved&&<div className="alert">{saved}</div>}<div className="form-actions"><button className="button primary">Save settings</button></div></form></>
}

function Protected() {
  return localStorage.getItem('fuglide_token') ? <Layout/> : <Navigate to="/login" replace/>
}

function App() {
  return <BrowserRouter><Routes><Route path="/login" element={<Login/>}/><Route path="/admin/*" element={<Protected/>}/><Route path="*" element={<Navigate to="/admin" replace/>}/></Routes></BrowserRouter>
}

export default App
