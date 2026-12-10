// Әр ресурс үшін валидация ережелері
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const LANGUAGES = ['kk', 'ru', 'en'];
const ENROLLMENT_STATUSES = ['active', 'completed', 'cancelled'];

module.exports = {
  ENROLLMENT_STATUSES,

  course: {
    title:          { required: true, type: 'string', min: 3, max: 150 },
    description:    { required: true, type: 'string', min: 10, max: 2000 },
    category:       { required: true, type: 'string', min: 2, max: 50 },
    level:          { type: 'string', enum: LEVELS },
    language:       { type: 'string', enum: LANGUAGES },
    price:          { type: 'number', minValue: 0, maxValue: 10000000 },
    duration_hours: { required: true, type: 'integer', minValue: 1, maxValue: 1000 },
    is_published:   { type: 'boolean' },
    teacher_id:     { required: true, type: 'integer', minValue: 1 },
  },

  lesson: {
    title:        { required: true, type: 'string', min: 3, max: 150 },
    content:      { type: 'string', max: 10000 },
    video_url:    { type: 'url' },
    position:     { required: true, type: 'integer', minValue: 1 },
    duration_min: { type: 'integer', minValue: 1, maxValue: 600 },
  },

  teacher: {
    full_name:        { required: true, type: 'string', min: 3, max: 100 },
    email:            { required: true, type: 'email' },
    specialization:   { required: true, type: 'string', min: 2, max: 100 },
    experience_years: { type: 'integer', minValue: 0, maxValue: 60 },
    bio:              { type: 'string', max: 1000 },
  },

  student: {
    full_name:  { required: true, type: 'string', min: 3, max: 100 },
    email:      { required: true, type: 'email' },
    phone:      { type: 'string', min: 7, max: 20 },
    birth_date: { type: 'date' },
    // 1:1 профиль өрістері
    city:       { type: 'string', max: 100 },
    bio:        { type: 'string', max: 1000 },
    avatar_url: { type: 'url' },
  },

  // СӨЖ №2: аутентификация
  register: {
    email:      { required: true, type: 'email' },
    password:   { required: true, type: 'password' },
    full_name:  { required: true, type: 'string', min: 3, max: 100 },
    phone:      { type: 'string', min: 7, max: 20 },
    birth_date: { type: 'date' },
    city:       { type: 'string', max: 100 },
  },

  login: {
    email:    { required: true, type: 'email' },
    password: { required: true, type: 'string', min: 1, max: 200 },
  },

  userRole: {
    role: { required: true, type: 'string', enum: ['admin', 'user'] },
  },

  enrollment: {
    // user рөлі үшін міндетті емес (өз студент id-і қолданылады), admin үшін міндетті
    student_id: { type: 'integer', minValue: 1 },
    course_id:  { required: true, type: 'integer', minValue: 1 },
  },

  enrollmentStatus: {
    status: { required: true, type: 'string', enum: ENROLLMENT_STATUSES },
  },

  progress: {
    lesson_id: { required: true, type: 'integer', minValue: 1 },
    score:     { type: 'integer', minValue: 0, maxValue: 100 },
  },
};
