import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomUUID } from 'node:crypto'

const app = express()
const corsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean)
let databaseConnectionPromise

function logBackendUnavailable(error, context) {
  if (error.code === 'MISSING_MONGODB_URI') console.error(`${context}: MONGODB_URI is missing`)
  else if (error.code === 'INVALID_MONGODB_URI') console.error(`${context}: configure a valid MongoDB Atlas MONGODB_URI`)
  else if (error.code === 'MISSING_JWT_SECRET') console.error(`${context}: JWT_SECRET is missing`)
  else console.error(`${context}: ${error.name || 'ConnectionError'}`)
}

app.use((req, res, next) => cors({
  origin(origin, callback) {
    let sameOrigin = false
    if (origin) {
      try { sameOrigin = new URL(origin).host === req.get('host') }
      catch { sameOrigin = false }
    }
    if (!origin || sameOrigin || corsOrigins.includes(origin) || (process.env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
      callback(null, true)
      return
    }
    const error = new Error('Origin not allowed')
    error.status = 403
    callback(error)
  },
  credentials: true
})(req, res, next))
app.use(express.json({ limit: '10mb' }))
app.use('/api', async (_req, res, next) => {
  try {
    await initializeBackend()
    next()
  } catch (error) {
    logBackendUnavailable(error, 'API request unavailable')
    res.status(503).json({ error: 'Service temporarily unavailable. Check backend configuration.' })
  }
})

const timestamps = { timestamps: true }
const Admin = mongoose.model('Admin', new mongoose.Schema({
  name: { type: String, required: true }, email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true }, role: { type: String, default: 'Administrator' }, active: { type: Boolean, default: true }
}, timestamps))
const Student = mongoose.model('Student', new mongoose.Schema({
  studentId: { type: String, required: true, unique: true }, fullName: String, dob: String, gender: String,
  email: String, mobile: String, whatsapp: String, address: String, city: String, state: String,
  pinCode: String, country: { type: String, default: 'India' }, college: String, department: String,
  degree: String, academicYear: String, registerNumber: String, photoUrl: String
}, timestamps))
const StudentIdCounter = mongoose.model('StudentIdCounter', new mongoose.Schema({
  _id: String,
  sequence: { type: Number, required: true, min: 0 }
}, { collection: 'counters', versionKey: false }))
const Course = mongoose.model('Course', new mongoose.Schema({
  courseId: { type: String, required: true, unique: true }, name: { type: String, required: true },
  category: String, description: String, duration: String, totalHours: Number, mode: String,
  fee: Number, syllabus: String, status: { type: String, default: 'Active' }
}, timestamps))
const Batch = mongoose.model('Batch', new mongoose.Schema({
  batchId: { type: String, required: true, unique: true }, course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  name: { type: String, required: true }, description: String, startDate: String, endDate: String,
  days: [String], startTime: String, endTime: String, timezone: { type: String, default: 'Asia/Kolkata' },
  instructor: String, capacity: Number, status: { type: String, default: 'Upcoming' }
}, timestamps))
const Enrollment = mongoose.model('Enrollment', new mongoose.Schema({
  enrollmentId: { type: String, required: true, unique: true }, student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true }, batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  enrollmentDate: String, startDate: String, expectedEndDate: String, actualCompletionDate: String,
  status: { type: String, default: 'Upcoming' }, attendancePercentage: { type: Number, default: 0 }, progressPercentage: { type: Number, default: 0 }
}, timestamps))
const Attendance = mongoose.model('Attendance', new mongoose.Schema({
  enrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment', required: true }, student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true }, sessionDate: String,
  status: { type: String, enum: ['Present', 'Absent', 'Late'], required: true }, remarks: String
}, timestamps))
Attendance.schema.index({ enrollment: 1, sessionDate: 1 }, { unique: true })
const Progress = mongoose.model('Progress', new mongoose.Schema({
  enrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment', required: true, unique: true },
  totalTopics: { type: Number, default: 0 }, completedTopics: { type: Number, default: 0 },
  assignmentsGiven: { type: Number, default: 0 }, assignmentsCompleted: { type: Number, default: 0 },
  practicalSessions: { type: Number, default: 0 }, practicalCompletion: { type: Number, default: 0 },
  assessmentStatus: String, finalEvaluation: String, instructorRemarks: String, progressPercentage: { type: Number, default: 0 }
}, timestamps))
const certificateVersionSchema = new mongoose.Schema({
  version: { type: Number, required: true }, status: { type: String, enum: ['Draft', 'Generated', 'Issued', 'Revoked'], default: 'Draft' },
  data: { type: mongoose.Schema.Types.Mixed, required: true }, templateVersion: { type: Number, default: 1 },
  pdfUrl: String, generatedAt: Date, generatedBy: String
}, { _id: false })
const Certificate = mongoose.model('Certificate', new mongoose.Schema({
  certificateId: { type: String, required: true, unique: true },
  certificateNumber: { type: String, required: true, unique: true },
  enrollment: { type: mongoose.Schema.Types.ObjectId, ref: 'Enrollment', required: true, unique: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true },
  batch: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true },
  issueDate: String, status: { type: String, enum: ['Not Generated', 'Draft', 'Generated', 'Issued', 'Revoked'], default: 'Draft' },
  templateVersion: { type: Number, default: 1 }, currentVersion: { type: Number, default: 1 },
  data: { type: mongoose.Schema.Types.Mixed, required: true }, history: { type: [certificateVersionSchema], default: [] }
}, timestamps))
const CertificateFile = mongoose.model('CertificateFile', new mongoose.Schema({
  certificate: { type: mongoose.Schema.Types.ObjectId, ref: 'Certificate', required: true },
  version: { type: Number, required: true }, contentType: { type: String, default: 'application/pdf' },
  data: { type: Buffer, required: true }
}, { timestamps: true }))
CertificateFile.schema.index({ certificate: 1, version: 1 }, { unique: true })
const CertificateTemplate = mongoose.model('CertificateTemplate', new mongoose.Schema({
  version: { type: Number, required: true, unique: true }, name: { type: String, default: 'FU-GLIDE Default Internship Certificate' },
  fields: { type: mongoose.Schema.Types.Mixed, required: true }, isDefault: { type: Boolean, default: true },
  createdBy: String
}, timestamps))
const DEFAULT_CERTIFICATE_TEMPLATE = {
  companyName: 'FU-GLIDE Innovation Intelligence Network',
  certificateTitle: 'INTERNSHIP CERTIFICATE',
  body: `This is to certify that {{studentName}}{{studentDetailsPhrase}} has successfully completed their internship in {{courseName}} at FU-GLIDE – Innovation Intelligence Network from {{internshipStartDate}} to {{internshipEndDate}}.

During the internship, they studied the organization's structure, management practices, departmental functions and work processes as part of their organizational study.

During this period they were sincere and punctual, and showed a keen interest in learning. Their conduct and character were good.

We wish them every success in their future endeavours.`,
  signatoryName: '',
  signatoryDesignation: '',
  textAlignment: 'left',
  fontSize: 12
}
mongoose.model('Settings', new mongoose.Schema({
  companyName: { type: String, default: 'FU-GLIDE Innovation Intelligence Network' },
  signatory: String, contactEmail: String, contactPhone: String, logoUrl: String, signatureUrl: String
}, { timestamps: true }))

const auth = (req, res, next) => {
  const token = req.headers.authorization?.replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Authentication required' })
  try { req.admin = jwt.verify(token, process.env.JWT_SECRET); next() }
  catch { res.status(401).json({ error: 'Invalid or expired session' }) }
}
const verifyAdminPassword = async (req, password) => {
  if (typeof password !== 'string' || password.length === 0) {
    return { status: 400, error: 'Admin password is required' }
  }
  const admin = await Admin.findById(req.admin.id)
  if (!admin || !admin.active || admin.role !== 'Administrator' || req.admin.role !== admin.role) {
    return { status: 403, error: 'Administrator access required' }
  }
  if (!await bcrypt.compare(password, admin.passwordHash)) {
    return { status: 403, error: 'Admin password is incorrect' }
  }
  return null
}
const nextId = async (Model, field, prefix) => {
  const count = await Model.countDocuments()
  return `${prefix}-${String(count + 1).padStart(4, '0')}`
}
const STUDENT_ID_COUNTER = 'studentId'
const highestExistingStudentId = async () => {
  const [result] = await Student.aggregate([
    { $match: { studentId: { $regex: /^FGS-\d+$/ } } },
    {
      $project: {
        sequence: {
          $convert: {
            input: { $arrayElemAt: [{ $split: ['$studentId', '-'] }, 1] },
            to: 'long',
            onError: 0,
            onNull: 0
          }
        }
      }
    },
    { $group: { _id: null, maxSequence: { $max: '$sequence' } } }
  ])
  return Number(result?.maxSequence || 0)
}
const isDuplicateStudentId = error => error?.code === 11000 && (
  error.keyPattern?.studentId !== undefined ||
  error.keyValue?.studentId !== undefined ||
  /index:\s*studentId_1\b/.test(error.message || '')
)
const syncStudentIdCounter = async () => {
  const maxSequence = await highestExistingStudentId()
  try {
    await StudentIdCounter.updateOne(
      { _id: STUDENT_ID_COUNTER },
      { $max: { sequence: maxSequence } },
      { upsert: true }
    )
  } catch (error) {
    if (error.code !== 11000 || !await StudentIdCounter.exists({ _id: STUDENT_ID_COUNTER })) throw error
  }
}
const nextStudentId = async () => {
  await syncStudentIdCounter()
  const counter = await StudentIdCounter.findOneAndUpdate(
    { _id: STUDENT_ID_COUNTER },
    { $inc: { sequence: 1 } },
    { new: true }
  )
  if (!counter) throw new Error('Student ID counter could not be updated')
  return `FGS-${String(counter.sequence).padStart(4, '0')}`
}
const createStudentWithUniqueId = async studentData => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const studentId = await nextStudentId()
    try {
      return await Student.create({ ...studentData, studentId })
    } catch (error) {
      if (!isDuplicateStudentId(error) || attempt === 2) throw error
    }
  }
}
const populateEnrollment = (q) => q.populate('student course batch')
const certificateNumber = async () => {
  const count = await Certificate.countDocuments()
  return `FGI-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`
}
const certificateDataFor = (enrollment, templateFields, number) => ({
  ...templateFields,
  body: templateFields.body || DEFAULT_CERTIFICATE_TEMPLATE.body,
  certificateNumber: number,
  studentName: enrollment.student?.fullName || '',
  studentDegree: enrollment.student?.degree || '',
  studentCollege: enrollment.student?.college || '',
  courseName: enrollment.course?.name || '',
  internshipStartDate: enrollment.startDate || '',
  internshipEndDate: enrollment.actualCompletionDate || '',
  certificateIssueDate: new Date().toISOString().slice(0, 10)
})
const getDefaultTemplate = async () => {
  let template = await CertificateTemplate.findOne().sort({ version: -1 })
  if (!template) {
    try { template = await CertificateTemplate.create({ version: 1, fields: DEFAULT_CERTIFICATE_TEMPLATE }) }
    catch (error) {
      if (error.code !== 11000) throw error
      template = await CertificateTemplate.findOne().sort({ version: -1 })
    }
  }
  return template
}
const createNextTemplateVersion = async (fields, name, createdBy) => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const latest = await getDefaultTemplate()
    try {
      return await CertificateTemplate.create({ name: name || latest.name, version: latest.version + 1, fields, createdBy })
    } catch (error) {
      if (error.code !== 11000 || attempt === 2) throw error
    }
  }
}
const ensureCertificateDraft = async (enrollment, adminId) => {
  let certificate = await Certificate.findOne({ enrollment: enrollment._id })
  if (certificate) {
    const template = await getDefaultTemplate()
    certificate.history = Array.isArray(certificate.history) ? certificate.history : []
    certificate.currentVersion = Number(certificate.currentVersion) || 1
    if (!certificate.data) {
      certificate.data = certificateDataFor(enrollment, template.fields, certificate.certificateNumber)
      certificate.batch = certificate.batch || enrollment.batch?._id
      certificate.templateVersion = template.version
    }
    if (!certificate.history.find(item => item.version === certificate.currentVersion)) {
      const hasGeneratedHistory = certificate.history.some(item => item.pdfUrl)
      const status = hasGeneratedHistory && ['Generated', 'Issued', 'Revoked'].includes(certificate.status)
        ? certificate.status
        : 'Draft'
      certificate.history.push({
        version: certificate.currentVersion,
        status,
        data: certificate.data,
        templateVersion: certificate.templateVersion || template.version,
        generatedBy: adminId
      })
    }
    const hasPdfHistory = certificate.history.some(item => item.pdfUrl)
    if (!hasPdfHistory && certificate.status === 'Generated') {
      certificate.status = 'Draft'
      certificate.history.forEach(item => {
        if (item.status === 'Generated') item.status = 'Draft'
      })
    }
    if (certificate.templateVersion == null) certificate.templateVersion = template.version
    if (certificate.isModified()) {
      await certificate.save()
    }
    return certificate
  }
  if (!enrollment.student) {
    const error = new Error('The student record is missing or has been deleted')
    error.status = 409
    throw error
  }
  const template = await getDefaultTemplate()
  const number = await certificateNumber()
  const data = certificateDataFor(enrollment, template.fields, number)
  try {
    return await Certificate.create({
      certificateId: `CERT-${randomUUID()}`, certificateNumber: number, enrollment: enrollment._id,
      student: enrollment.student._id, course: enrollment.course._id, batch: enrollment.batch._id,
      issueDate: data.certificateIssueDate, status: 'Draft', templateVersion: template.version,
      currentVersion: 1, data, history: [{ version: 1, status: 'Draft', data, templateVersion: template.version, generatedBy: adminId }]
    })
  } catch (error) {
    if (error.code !== 11000) throw error
    return Certificate.findOne({ enrollment: enrollment._id })
  }
}

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body
    const admin = await Admin.findOne({ email: email?.toLowerCase() })
    if (!admin || !await bcrypt.compare(password, admin.passwordHash)) return res.status(401).json({ error: 'Invalid email or password' })
    if (!admin.active) return res.status(403).json({ error: 'Account is inactive' })
    const token = jwt.sign({ id: admin._id, role: admin.role, name: admin.name }, process.env.JWT_SECRET, { expiresIn: '8h' })
    res.json({ token, admin: { id: admin._id, name: admin.name, email: admin.email, role: admin.role } })
  } catch (error) {
    console.error(`Login request failed: ${error.name || 'Error'}`)
    res.status(500).json({ error: 'Unable to authenticate at this time' })
  }
})

app.post('/api/auth/bootstrap', async (req, res) => {
  if (await Admin.countDocuments()) return res.status(409).json({ error: 'An administrator already exists' })
  const { name, email, password } = req.body
  if (!name || !email || password?.length < 8) return res.status(400).json({ error: 'Name and a password of at least 8 characters are required' })
  const admin = await Admin.create({ name, email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 12) })
  res.status(201).json({ id: admin._id })
})

app.use('/api', auth)

app.get('/api/dashboard', async (_req, res) => {
  const [students, courses, batches, enrollments, certificates] = await Promise.all([
    Student.countDocuments(), Course.countDocuments(), Batch.countDocuments(), Enrollment.find().populate('student course batch'),
    Certificate.countDocuments({ status: { $in: ['Generated', 'Issued'] } })
  ])
  const active = enrollments.filter(e => e.status === 'Ongoing').length
  const completed = enrollments.filter(e => e.status === 'Completed')
  res.json({
    stats: { students, courses, batches, active, completed: completed.length, certificates },
    recentStudents: await Student.find().sort({ createdAt: -1 }).limit(5),
    upcomingBatches: await Batch.find({ status: 'Upcoming' }).populate('course').sort({ startDate: 1 }).limit(5),
    ongoing: enrollments.filter(e => e.status === 'Ongoing').slice(0, 5),
    completed: completed.slice(0, 5)
  })
})

app.get('/api/completed', async (req, res) => {
  const enrollments = await populateEnrollment(Enrollment.find({ status: 'Completed' })).sort({ actualCompletionDate: -1 })
  const certificates = await Certificate.find({ enrollment: { $in: enrollments.map(item => item._id) } })
  const byEnrollment = new Map(certificates.map(item => [String(item.enrollment), item]))
  const term = String(req.query.search || '').trim().toLowerCase()
  const filtered = enrollments.map(item => ({ ...item.toObject(), certificate: byEnrollment.get(String(item._id)) || null }))
    .filter(item => {
      const fields = [item.student?.fullName, item.student?.studentId, item.student?.college, item.student?.department, item.course?.name, item.batch?.name]
      return !term || fields.some(value => String(value || '').toLowerCase().includes(term))
    })
    .filter(item => !req.query.course || String(item.course?._id) === String(req.query.course))
    .filter(item => !req.query.batch || String(item.batch?._id) === String(req.query.batch))
    .filter(item => !req.query.certificateStatus ||
      (req.query.certificateStatus === 'Not Generated' ? !item.certificate || item.certificate.status === 'Draft' :
        req.query.certificateStatus === 'Generated' ? ['Generated', 'Issued'].includes(item.certificate?.status) :
          item.certificate?.status === req.query.certificateStatus))
    .filter(item => !req.query.completionDate || item.actualCompletionDate === req.query.completionDate)
  res.json(filtered)
})

app.route('/api/courses').get(async (_req, res) => res.json(await Course.find().sort({ createdAt: -1 }))).post(async (req, res) => {
  try {
    const duplicate = await Course.findOne({ name: new RegExp(`^${String(req.body.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })
    if (duplicate) return res.status(409).json({ error: 'A course with this name already exists' })
    res.status(201).json(await Course.create({ ...req.body, courseId: await nextId(Course, 'courseId', 'CRS') }))
  }
  catch (error) { res.status(400).json({ error: error.message }) }
})
app.route('/api/courses/:id')
  .get(async (req, res) => res.json(await Course.findById(req.params.id)))
  .put(async (req, res) => res.json(await Course.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })))
  .delete(async (req, res) => {
    try {
      const passwordError = await verifyAdminPassword(req, req.body?.password)
      if (passwordError) return res.status(passwordError.status).json({ error: passwordError.error })
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid course ID' })

      const course = await Course.findById(req.params.id)
      if (!course) return res.status(404).json({ error: 'Course not found' })

      const [batchCount, enrollmentCount, certificateCount] = await Promise.all([
        Batch.countDocuments({ course: course._id }),
        Enrollment.countDocuments({ course: course._id }),
        Certificate.countDocuments({ course: course._id })
      ])
      const linkedRecords = []
      if (batchCount) linkedRecords.push(`${batchCount} batch${batchCount === 1 ? '' : 'es'}`)
      if (enrollmentCount) linkedRecords.push(`${enrollmentCount} enrollment${enrollmentCount === 1 ? '' : 's'}`)
      if (certificateCount) linkedRecords.push(`${certificateCount} certificate${certificateCount === 1 ? '' : 's'}`)
      if (linkedRecords.length) {
        return res.status(409).json({
          error: `Cannot delete this course because it is linked to ${linkedRecords.join(', ')}. Historical records are preserved.`
        })
      }

      await Course.findByIdAndDelete(course._id)
      res.json({ ok: true })
    } catch (error) {
      console.error(`Course deletion failed: ${error.name || 'Error'}`)
      res.status(500).json({ error: 'Unable to delete course at this time' })
    }
  })

app.route('/api/batches').get(async (req, res) => res.json(await Batch.find(req.query.course ? { course: req.query.course } : {}).populate('course').sort({ startDate: 1 }))).post(async (req, res) => {
  if (!await Course.findById(req.body.course)) return res.status(400).json({ error: 'Valid course required' })
  res.status(201).json(await Batch.create({ ...req.body, batchId: await nextId(Batch, 'batchId', 'BAT') }))
})
app.route('/api/batches/:id').put(async (req, res) => {
  if (req.body.startDate && req.body.endDate && req.body.endDate < req.body.startDate) {
    return res.status(400).json({ error: 'Expected end date cannot be before the start date' })
  }
  if (req.body.startTime && req.body.endTime && req.body.endTime <= req.body.startTime) {
    return res.status(400).json({ error: 'Class end time must be later than class start time' })
  }
  if (req.body.capacity !== undefined && (!Number.isInteger(Number(req.body.capacity)) || Number(req.body.capacity) < 1)) {
    return res.status(400).json({ error: 'Batch capacity must be at least 1' })
  }
  if (req.body.course && !await Course.findById(req.body.course)) {
    return res.status(400).json({ error: 'Valid course required' })
  }
  const batch = await Batch.findByIdAndUpdate(req.params.id, { ...req.body, capacity: Number(req.body.capacity) }, { new: true, runValidators: true }).populate('course')
  if (!batch) return res.status(404).json({ error: 'Batch not found' })
  res.json(batch)
}).delete(async (req, res) => {
  try {
    const passwordError = await verifyAdminPassword(req, req.body?.password)
    if (passwordError) return res.status(passwordError.status).json({ error: passwordError.error })
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid batch ID' })

    const batch = await Batch.findById(req.params.id)
    if (!batch) return res.status(404).json({ error: 'Batch not found' })

    const [enrollmentCount, attendanceCount, certificateCount] = await Promise.all([
      Enrollment.countDocuments({ batch: batch._id }),
      Attendance.countDocuments({ batch: batch._id }),
      Certificate.countDocuments({ batch: batch._id })
    ])
    const linkedRecords = []
    if (enrollmentCount) linkedRecords.push(`${enrollmentCount} enrollment${enrollmentCount === 1 ? '' : 's'}`)
    if (attendanceCount) linkedRecords.push(`${attendanceCount} attendance record${attendanceCount === 1 ? '' : 's'}`)
    if (certificateCount) linkedRecords.push(`${certificateCount} certificate${certificateCount === 1 ? '' : 's'}`)
    if (linkedRecords.length) {
      return res.status(409).json({
        error: `Cannot delete this batch because it is linked to ${linkedRecords.join(', ')}. Historical records are preserved.`
      })
    }

    await Batch.findByIdAndDelete(batch._id)
    res.json({ ok: true })
  } catch (error) {
    console.error(`Batch deletion failed: ${error.name || 'Error'}`)
    res.status(500).json({ error: 'Unable to delete batch at this time' })
  }
})

app.route('/api/students').get(async (req, res) => {
  const query = {}
  if (req.query.search) query.$or = ['fullName', 'studentId', 'email', 'mobile', 'college'].map(k => ({ [k]: { $regex: req.query.search, $options: 'i' } }))
  const students = await Student.find(query).sort({ createdAt: -1 })
  res.json(await Promise.all(students.map(async s => ({ ...s.toObject(), enrollments: await Enrollment.find({ student: s._id }).populate('course batch') }))))
}).post(async (req, res) => {
  try {
    const duplicate = await Student.findOne({ $or: [{ email: req.body.email }, { mobile: req.body.mobile }].filter(x => Object.values(x)[0]) })
    if (duplicate) return res.status(409).json({ error: 'A student with this email or mobile number already exists' })
    res.status(201).json(await createStudentWithUniqueId(req.body))
  } catch (error) {
    if (isDuplicateStudentId(error)) {
      return res.status(503).json({ error: 'Unable to allocate a unique Student ID. Please retry registration.' })
    }
    if (error.code === 11000) {
      return res.status(409).json({ error: 'A student with these details already exists' })
    }
    res.status(400).json({ error: error.message })
  }
})
app.route('/api/students/:id').get(async (req, res) => {
  const student = await Student.findById(req.params.id)
  if (!student) return res.status(404).json({ error: 'Student not found' })
  const enrollments = await populateEnrollment(Enrollment.find({ student: student._id })).sort({ createdAt: -1 })
  res.json({ ...student.toObject(), enrollments })
}).put(async (req, res) => res.json(await Student.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true })))

app.delete('/api/students/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid student ID' })
  }

  try {
    const passwordError = await verifyAdminPassword(req, req.body?.password)
    if (passwordError) return res.status(passwordError.status).json({ error: passwordError.error })

    const deletedStudent = await Student.findByIdAndDelete(req.params.id)
    if (!deletedStudent) return res.status(404).json({ error: 'Student not found' })
    res.json({ ok: true })
  } catch (error) {
    console.error(`Student deletion failed: ${error.name || 'Error'}`)
    res.status(500).json({ error: 'Unable to delete student at this time' })
  }
})

app.route('/api/enrollments').get(async (req, res) => res.json(await populateEnrollment(Enrollment.find(req.query.student ? { student: req.query.student } : {})).sort({ createdAt: -1 }))).post(async (req, res) => {
  const batch = await Batch.findById(req.body.batch)
  if (!batch) return res.status(400).json({ error: 'Batch required' })
  if (batch.status === 'Cancelled' || batch.status === 'Completed') return res.status(400).json({ error: 'Enrollment is not allowed in this batch' })
  const count = await Enrollment.countDocuments({ batch: batch._id, status: { $ne: 'Cancelled' } })
  if (batch.capacity && count >= batch.capacity) return res.status(409).json({ error: 'This batch is full' })
  const enrollment = await Enrollment.create({ ...req.body, enrollmentId: await nextId(Enrollment, 'enrollmentId', 'ENR') })
  await Progress.create({ enrollment: enrollment._id })
  res.status(201).json(await populateEnrollment(Enrollment.findById(enrollment._id)))
})
app.put('/api/enrollments/:id', async (req, res) => res.json(await populateEnrollment(Enrollment.findByIdAndUpdate(req.params.id, req.body, { new: true }))))

app.route('/api/attendance').get(async (req, res) => res.json(await Attendance.find(req.query.batch ? { batch: req.query.batch } : {}).populate('student enrollment').sort({ sessionDate: -1 }))).post(async (req, res) => {
  try {
    await Attendance.findOneAndUpdate(
      { enrollment: req.body.enrollment, sessionDate: req.body.sessionDate },
      req.body, { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    )
    const records = await Attendance.find({ enrollment: req.body.enrollment })
    const present = records.filter(r => r.status === 'Present' || r.status === 'Late').length
    const percentage = records.length ? Math.round(present / records.length * 100) : 0
    await Enrollment.findByIdAndUpdate(req.body.enrollment, { attendancePercentage: percentage })
    res.json({ ok: true, percentage })
  } catch (error) { res.status(400).json({ error: error.message }) }
})

app.route('/api/progress/:enrollmentId').get(async (req, res) => res.json(await Progress.findOne({ enrollment: req.params.enrollmentId }))).put(async (req, res) => {
  const total = Number(req.body.totalTopics || 0), completed = Number(req.body.completedTopics || 0)
  if (completed > total) return res.status(400).json({ error: 'Completed topics cannot exceed total topics' })
  const percentage = total ? Math.round(completed / total * 100) : 0
  const progress = await Progress.findOneAndUpdate({ enrollment: req.params.enrollmentId }, { ...req.body, progressPercentage: percentage }, { new: true, upsert: true })
  await Enrollment.findByIdAndUpdate(req.params.enrollmentId, { progressPercentage: percentage })
  res.json(progress)
})

app.post('/api/enrollments/:id/complete', async (req, res) => {
  const enrollment = await Enrollment.findById(req.params.id)
  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' })
  const progress = await Progress.findOne({ enrollment: enrollment._id })
  if ((progress?.progressPercentage || 0) < 100) return res.status(400).json({ error: 'Course completion requires 100% progress' })
  const completed = await populateEnrollment(Enrollment.findByIdAndUpdate(enrollment._id, { status: 'Completed', actualCompletionDate: req.body.actualCompletionDate || new Date().toISOString().slice(0, 10) }, { new: true }))
  await ensureCertificateDraft(completed, req.admin.id)
  res.json(completed)
})

app.get('/api/certificate-templates/default', async (_req, res) => {
  const template = await getDefaultTemplate()
  res.json(template)
})
app.put('/api/certificate-templates/default', async (req, res) => {
  if (!req.body.fields?.companyName || !req.body.fields?.certificateTitle) return res.status(400).json({ error: 'Company name and certificate title are required' })
  const template = await createNextTemplateVersion(req.body.fields, req.body.name, req.admin.id)
  res.status(201).json(template)
})
app.post('/api/certificate-templates/default/restore', async (req, res) => {
  const template = await createNextTemplateVersion(DEFAULT_CERTIFICATE_TEMPLATE, 'FU-GLIDE Default Internship Certificate', req.admin.id)
  res.status(201).json(template)
})

app.get('/api/completed/:enrollmentId/certificate', async (req, res) => {
  try {
    const enrollment = await populateEnrollment(Enrollment.findById(req.params.enrollmentId))
    if (!enrollment) return res.status(404).json({ error: 'Enrollment not found' })
    if (enrollment.status !== 'Completed') return res.status(403).json({ error: 'Certificates are available only after authorized course completion' })
    const certificate = await ensureCertificateDraft(enrollment, req.admin.id)
    const populated = await Certificate.findById(certificate._id).populate('student course batch enrollment')
    if (!populated) return res.status(404).json({ error: 'Certificate not found' })
    res.json(populated)
  } catch (error) {
    console.error(`Certificate view failed for enrollment ${req.params.enrollmentId}: ${error.name || 'Error'}: ${error.message || 'Unknown error'}`)
    if (error.status === 409) return res.status(409).json({ error: error.message })
    res.status(503).json({ error: 'Unable to load the certificate because the database service is unavailable. Please retry.' })
  }
})

app.route('/api/certificates').get(async (_req, res) => res.json(await Certificate.find().populate('student course batch enrollment').sort({ createdAt: -1 })))
app.get('/api/certificates/:id', async (req, res) => {
  const certificate = await Certificate.findById(req.params.id).populate('student course batch enrollment')
  if (!certificate) return res.status(404).json({ error: 'Certificate not found' })
  res.json(certificate)
})
app.put('/api/certificates/:id', async (req, res) => {
  const certificate = await Certificate.findById(req.params.id)
  if (!certificate) return res.status(404).json({ error: 'Certificate not found' })
  certificate.history = Array.isArray(certificate.history) ? certificate.history : []
  certificate.currentVersion = Number(certificate.currentVersion) || 1
  const latest = certificate.history.find(item => item.version === certificate.currentVersion)
  if (latest?.status === 'Generated' || latest?.status === 'Issued' || latest?.status === 'Revoked') {
    certificate.currentVersion += 1
    certificate.history.push({ version: certificate.currentVersion, status: 'Draft', data: req.body.data, templateVersion: req.body.templateVersion || certificate.templateVersion, generatedBy: req.admin.id })
  } else if (latest) {
    latest.data = req.body.data
    latest.templateVersion = req.body.templateVersion || certificate.templateVersion
  } else {
    certificate.history.push({
      version: certificate.currentVersion,
      status: 'Draft',
      data: req.body.data,
      templateVersion: req.body.templateVersion || certificate.templateVersion,
      generatedBy: req.admin.id
    })
  }
  certificate.data = req.body.data
  certificate.templateVersion = req.body.templateVersion || certificate.templateVersion
  certificate.status = 'Draft'
  certificate.issueDate = req.body.data.certificateIssueDate
  await certificate.save()
  res.json(await Certificate.findById(certificate._id).populate('student course batch enrollment'))
})
app.post('/api/certificates/:id/generate', async (req, res) => {
  const certificate = await Certificate.findById(req.params.id).populate('enrollment')
  if (!certificate) return res.status(404).json({ error: 'Certificate not found' })
  if (certificate.enrollment.status !== 'Completed') return res.status(403).json({ error: 'Only completed enrollments are eligible' })
  const data = req.body.data || certificate.data
  const required = ['companyName', 'certificateTitle', 'certificateNumber', 'studentName', 'courseName', 'internshipStartDate', 'internshipEndDate', 'certificateIssueDate', 'signatoryName']
  const missing = required.filter(key => !String(data[key] || '').trim())
  if (missing.length) return res.status(400).json({ error: `Complete required certificate fields: ${missing.join(', ')}` })
  const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  if (!validDate(data.internshipStartDate) || !validDate(data.internshipEndDate) || !validDate(data.certificateIssueDate)) {
    return res.status(400).json({ error: 'Certificate dates must be valid calendar dates' })
  }
  if (data.internshipEndDate < data.internshipStartDate) {
    return res.status(400).json({ error: 'Internship completion date cannot be before its start date' })
  }
  if (data.certificateIssueDate < data.internshipEndDate) {
    return res.status(400).json({ error: 'Certificate issue date cannot be before internship completion' })
  }
  if (!req.body.pdfBase64) return res.status(400).json({ error: 'Generated PDF data is required' })
  const current = certificate.history.find(item => item.version === certificate.currentVersion)
  const needsNewVersion = current && ['Generated', 'Issued', 'Revoked'].includes(current.status)
  if (needsNewVersion && !req.body.confirmRegenerate) return res.status(409).json({ error: 'This certificate already has a generated version. Confirm regeneration to preserve history and create a new version.' })
  if (needsNewVersion) certificate.currentVersion += 1
  const version = certificate.currentVersion
  const pdfBuffer = Buffer.from(req.body.pdfBase64, 'base64')
  if (!pdfBuffer.length || pdfBuffer.subarray(0, 4).toString() !== '%PDF') return res.status(400).json({ error: 'Invalid PDF file' })
  const pdfUrl = `/api/certificates/${certificate._id}/pdf/${version}`
  const versionData = { version, status: 'Generated', data, templateVersion: req.body.templateVersion || certificate.templateVersion, pdfUrl, generatedAt: new Date(), generatedBy: req.admin.id }
  if (needsNewVersion || !current) certificate.history.push(versionData)
  else Object.assign(current, versionData)
  certificate.data = data
  certificate.templateVersion = versionData.templateVersion
  certificate.status = 'Generated'
  certificate.issueDate = data.certificateIssueDate
  await CertificateFile.findOneAndUpdate(
    { certificate: certificate._id, version },
    { certificate: certificate._id, version, data: pdfBuffer }, { upsert: true, new: true, setDefaultsOnInsert: true }
  )
  await certificate.save()
  res.json(await Certificate.findById(certificate._id).populate('student course batch enrollment'))
})
app.post('/api/certificates/:id/issue', async (req, res) => {
  const certificate = await Certificate.findById(req.params.id)
  if (!certificate) return res.status(404).json({ error: 'Certificate not found' })
  const current = certificate.history.find(item => item.version === certificate.currentVersion)
  if (!current || current.status !== 'Generated' || !current.pdfUrl) return res.status(400).json({ error: 'Generate a certificate PDF before issuing it' })
  current.status = 'Issued'
  certificate.status = 'Issued'
  await certificate.save()
  res.json(await Certificate.findById(certificate._id).populate('student course batch enrollment'))
})
app.get('/api/certificates/:id/pdf/:version', async (req, res) => {
  const certificate = await Certificate.findById(req.params.id)
  if (!certificate) return res.status(404).json({ error: 'Certificate not found' })
  const version = req.params.version === 'latest' ? certificate.currentVersion : Number(req.params.version)
  const file = await CertificateFile.findOne({ certificate: certificate._id, version })
  if (!file) return res.status(404).json({ error: 'Certificate PDF not found' })
  res.set({ 'Content-Type': file.contentType, 'Content-Disposition': `attachment; filename="${certificate.certificateNumber}-v${version}.pdf"` })
  res.send(file.data)
})

app.get('/api/settings', async (_req, res) => res.json(await mongoose.model('Settings').findOne() || {
  companyName: 'FU-GLIDE Innovation Intelligence Network', signatory: '', contactEmail: '', contactPhone: ''
}))
app.put('/api/settings', async (req, res) => {
  const settings = await mongoose.model('Settings').findOne()
  res.json(settings ? await mongoose.model('Settings').findByIdAndUpdate(settings._id, req.body, { new: true, upsert: true }) : await mongoose.model('Settings').create(req.body))
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found' }))
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error)
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500
  const message = status === 403 ? 'Origin not allowed' :
    status === 400 ? 'Invalid JSON request body' :
      status === 413 ? 'Request body is too large' : 'Internal server error'
  if (status >= 500) console.error(`API request failed: ${error.name || 'Error'}: ${error.message || 'Unknown error'}`)
  res.status(status).json({ error: message })
})

export { app }

export async function connectDatabase() {
  const mongoUri = process.env.MONGODB_URI?.trim()
  if (!mongoUri) {
    const error = new Error('MONGODB_URI is missing')
    error.code = 'MISSING_MONGODB_URI'
    throw error
  }
  if (!mongoUri.startsWith('mongodb+srv://') || mongoUri.includes('DATABASE_USERNAME') || mongoUri.includes('DATABASE_PASSWORD')) {
    const error = new Error('A valid MongoDB Atlas URI is required')
    error.code = 'INVALID_MONGODB_URI'
    throw error
  }
  if (mongoose.connection.readyState === 1) return mongoose.connection
  if (!databaseConnectionPromise) {
    const parsedMongoUri = new URL(mongoUri)
    const uriDatabaseName = decodeURIComponent(parsedMongoUri.pathname.slice(1).split('/')[0] || '')
    const databaseName = 'fuglide'
    console.log(`MongoDB Atlas target: host=${parsedMongoUri.hostname} database=${databaseName} URI database=${uriDatabaseName || '(not set)'}`)
    databaseConnectionPromise = mongoose.connect(mongoUri, {
      dbName: databaseName,
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
      minPoolSize: 1,
      retryWrites: true,
      w: 'majority'
    }).then(() => {
      console.log('MongoDB Atlas connected successfully')
      return mongoose.connection
    }).catch(error => {
      databaseConnectionPromise = undefined
      const redactUri = value => String(value || '').replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[MongoDB URI redacted]')
      const servers = [...(error.reason?.servers?.values?.() || [])]
        .filter(server => server.error)
        .map(server => ({
          address: server.address,
          name: server.error.name,
          code: server.error.code,
          message: redactUri(server.error.message)
        }))
      console.error('MongoDB Atlas connection failure:', JSON.stringify({
        name: error.name || 'MongoDBError',
        code: error.code || null,
        message: redactUri(error.message),
        servers
      }))
      const connectionError = new Error('MongoDB Atlas connection failed')
      connectionError.name = error.name || 'MongoDBError'
      connectionError.code = 'DATABASE_CONNECTION_FAILED'
      throw connectionError
    })
  }
  return databaseConnectionPromise
}

export async function initializeBackend() {
  if (!process.env.JWT_SECRET?.trim()) {
    const error = new Error('JWT_SECRET is missing')
    error.code = 'MISSING_JWT_SECRET'
    throw error
  }
  return connectDatabase()
}

function startServer() {
  const port = process.env.PORT || 5000
  const server = app.listen(port, '0.0.0.0', () => {
    console.log('FU-GLIDE backend started successfully')
    console.log(`FU-GLIDE API listening on 0.0.0.0:${port}`)
  })
  server.on('error', error => {
    console.error(`FU-GLIDE backend listener failed: ${error.code || error.name || 'Error'}`)
    process.exitCode = 1
  })
  initializeBackend().catch(error => logBackendUnavailable(error, 'Backend startup database check deferred'))
}

mongoose.connection.on('disconnected', () => {
  databaseConnectionPromise = undefined
  if (process.env.NODE_ENV === 'production') console.error('MongoDB Atlas connection disconnected')
})

startServer()
