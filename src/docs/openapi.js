// OpenAPI 3.0 спецификациясы — /api-docs (Swagger UI) және /api-docs.json
const pkg = require('../../package.json');

// ---- Көмекші құрылымдар ----
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema, example) => ({ 'application/json': { schema, ...(example ? { example } : {}) } });
const jsonXml = (schema) => ({ 'application/json': { schema }, 'application/xml': { schema } });
const body = (schema, example) => ({ required: true, content: json(schema, example) });
const err = (description, status, message, details) => ({
  description,
  content: json(ref('Error'), { error: { status, message, ...(details ? { details } : {}) } }),
});
const idParam = (name = 'id', what = 'ресурс') => ({ name, in: 'path', required: true, description: `${what} id-і`, schema: { type: 'integer', minimum: 1, example: 1 } });
const formatParam = { name: 'format', in: 'query', description: 'Жауап форматы (XML үшін `xml`)', schema: { type: 'string', enum: ['json', 'xml'] } };
const secured = [{ bearerAuth: [] }];

const R = {
  400: err('Валидация қатесі', 400, 'Валидация қатесі', [{ field: 'title', message: 'title өрісі міндетті' }]),
  401: err('Токен жоқ немесе жарамсыз', 401, 'Токен берілмеген. Authorization: Bearer <token> тақырыбын жіберіңіз'),
  403: err('Рұқсат жоқ (рөл сәйкес емес)', 403, 'Бұл әрекет тек мына рөлдерге рұқсат етілген: admin'),
  404: err('Ресурс табылмады', 404, 'id=999 курс табылмады'),
  409: err('Қайталанатын мән / қақтығыс', 409, 'Мұндай мән бұрыннан бар (қайталанатын мән)'),
  500: err('Сервердің ішкі қатесі', 500, 'Сервердің ішкі қатесі'),
  502: err('Сыртқы сервис қате жауап берді', 502, 'Сыртқы сервис қате жауап қайтарды'),
  503: err('Сыртқы сервис қолжетімсіз', 503, 'Сыртқы валюта сервисі қолжетімсіз'),
  504: err('Сыртқы сервис уақытында жауап бермеді', 504, 'Сыртқы валюта сервисі уақытында жауап бермеді'),
};
const ok = (description, schema, example) => ({ description, content: example ? json(schema, example) : jsonXml(schema) });
const deleted = ok('Өшірілді', ref('Deleted'), { message: 'Курс өшірілді', deleted: { id: 5 } });

const courseExample = {
  title: 'React негіздері', description: 'Компоненттер, state және hooks.', category: 'Programming',
  level: 'intermediate', language: 'kk', price: 18000, duration_hours: 20, is_published: true, teacher_id: 1,
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'EduHub — Онлайн курс платформасы REST API',
    version: pkg.version,
    description:
      'СӨЖ №2. JWT арқылы қорғалған, рөлдермен (admin / user) басқарылатын REST API.\n\n' +
      '**Қалай тексеру керек:** `POST /auth/login` арқылы токен алып, жоғарыдағы **Authorize** батырмасына енгізіңіз.\n\n' +
      'Демо-аккаунттар: `admin@eduhub.kz` / `Admin123!` (жергілікті әзірлеу) · `aliya@mail.kz` / `User123!` (user).\n\n' +
      'Қолжетімділік: 🌐 — ашық, 🔑 — кез келген авторизацияланған пайдаланушы, 👑 — тек admin.',
  },
  servers: [{ url: '/', description: 'Ағымдағы сервер' }],
  tags: [
    { name: 'Auth', description: 'Тіркелу, жүйеге кіру, JWT' },
    { name: 'Courses', description: 'Курстар (негізгі ресурс)' },
    { name: 'Lessons', description: 'Сабақтар' },
    { name: 'Teachers', description: 'Оқытушылар' },
    { name: 'Students', description: 'Студенттер (user — тек өзінің жазбасы)' },
    { name: 'Enrollments', description: 'Курсқа тіркелу және оқу прогресі' },
    { name: 'Users', description: 'Пайдаланушылар мен рөлдер (admin)' },
    { name: 'Integrations', description: 'Сыртқы API: валюта бағамдары (open.er-api.com)' },
    { name: 'System', description: 'Сервис жағдайы' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'POST /auth/login қайтарған токен' },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              status: { type: 'integer', example: 400 },
              message: { type: 'string' },
              details: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, message: { type: 'string' } } } },
            },
          },
        },
      },
      Deleted: { type: 'object', properties: { message: { type: 'string' }, deleted: { type: 'object', properties: { id: { type: 'integer' } } } } },
      RegisterInput: {
        type: 'object', required: ['email', 'password', 'full_name'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 8, description: 'Кемінде 8 таңба, әріп және цифр' },
          full_name: { type: 'string', minLength: 3 },
          phone: { type: 'string' }, birth_date: { type: 'string', format: 'date' }, city: { type: 'string' },
        },
      },
      LoginInput: { type: 'object', required: ['email', 'password'], properties: { email: { type: 'string', format: 'email' }, password: { type: 'string' } } },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, email: { type: 'string' }, role: { type: 'string', enum: ['admin', 'user'] },
          student_id: { type: 'integer', nullable: true }, full_name: { type: 'string', nullable: true }, created_at: { type: 'string' },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: { token: { type: 'string' }, token_type: { type: 'string', example: 'Bearer' }, expires_in: { type: 'string', example: '2h' }, user: ref('User') },
      },
      CourseInput: {
        type: 'object', required: ['title', 'description', 'category', 'duration_hours', 'teacher_id'],
        properties: {
          title: { type: 'string', minLength: 3, maxLength: 150 },
          description: { type: 'string', minLength: 10 },
          category: { type: 'string' },
          level: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
          language: { type: 'string', enum: ['kk', 'ru', 'en'], default: 'kk' },
          price: { type: 'number', minimum: 0, default: 0 },
          duration_hours: { type: 'integer', minimum: 1 },
          is_published: { type: 'boolean', default: false },
          teacher_id: { type: 'integer', minimum: 1 },
        },
      },
      Course: {
        allOf: [ref('CourseInput'), {
          type: 'object',
          properties: {
            id: { type: 'integer' }, teacher_name: { type: 'string' }, lessons_count: { type: 'integer' },
            students_count: { type: 'integer' }, created_at: { type: 'string' }, updated_at: { type: 'string' },
            lessons: { type: 'array', items: ref('Lesson') },
          },
        }],
      },
      LessonInput: {
        type: 'object', required: ['title', 'position'],
        properties: {
          title: { type: 'string' }, content: { type: 'string' }, video_url: { type: 'string', format: 'uri' },
          position: { type: 'integer', minimum: 1 }, duration_min: { type: 'integer', minimum: 1 },
        },
      },
      Lesson: { allOf: [ref('LessonInput'), { type: 'object', properties: { id: { type: 'integer' }, course_id: { type: 'integer' } } }] },
      TeacherInput: {
        type: 'object', required: ['full_name', 'email', 'specialization'],
        properties: {
          full_name: { type: 'string' }, email: { type: 'string', format: 'email' }, specialization: { type: 'string' },
          experience_years: { type: 'integer', minimum: 0, maximum: 60 }, bio: { type: 'string' },
        },
      },
      Teacher: { allOf: [ref('TeacherInput'), { type: 'object', properties: { id: { type: 'integer' }, created_at: { type: 'string' } } }] },
      StudentInput: {
        type: 'object', required: ['full_name', 'email'],
        properties: {
          full_name: { type: 'string' }, email: { type: 'string', format: 'email' }, phone: { type: 'string' },
          birth_date: { type: 'string', format: 'date' }, city: { type: 'string' }, bio: { type: 'string' }, avatar_url: { type: 'string', format: 'uri' },
        },
      },
      Student: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, full_name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' },
          birth_date: { type: 'string' }, profile: { type: 'object', properties: { city: { type: 'string' }, bio: { type: 'string' }, avatar_url: { type: 'string' } } },
          courses: { type: 'array', items: { type: 'object' } },
        },
      },
      Enrollment: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, student_id: { type: 'integer' }, course_id: { type: 'integer' },
          status: { type: 'string', enum: ['active', 'completed', 'cancelled'] }, enrolled_at: { type: 'string' },
          student_name: { type: 'string' }, course_title: { type: 'string' },
        },
      },
      Progress: {
        type: 'object',
        properties: {
          enrollment_id: { type: 'integer' }, total_lessons: { type: 'integer' }, completed_lessons: { type: 'integer' },
          progress_percent: { type: 'integer' }, average_score: { type: 'integer', nullable: true }, completed: { type: 'array', items: { type: 'object' } },
        },
      },
      Rates: {
        type: 'object',
        properties: {
          base: { type: 'string', example: 'KZT' }, updated_at: { type: 'string' }, source: { type: 'string' },
          cached: { type: 'boolean' }, rates: { type: 'object', additionalProperties: { type: 'number' }, example: { USD: 0.0019, EUR: 0.0018, RUB: 0.17 } },
        },
      },
      CoursePrice: {
        type: 'object',
        properties: {
          course_id: { type: 'integer' }, title: { type: 'string' }, price_kzt: { type: 'number' },
          prices: { type: 'object', additionalProperties: { type: 'number' } }, rates: { type: 'object', additionalProperties: { type: 'number' } },
          rates_updated_at: { type: 'string' }, source: { type: 'string' },
        },
      },
    },
  },
  paths: {
    // ---------- Auth ----------
    '/auth/register': {
      post: {
        tags: ['Auth'], summary: '🌐 Тіркелу (рөл: user)',
        description: 'Құпиясөз bcrypt арқылы хэштеледі. Пайдаланушыға студент жазбасы байланыстырылады. Жауапта JWT қайтарылады.',
        requestBody: body(ref('RegisterInput'), { email: 'aibek@mail.kz', password: 'Secret123', full_name: 'Айбек Сәрсенов', city: 'Алматы' }),
        responses: {
          201: ok('Тіркелді', ref('AuthResponse'), { token: 'eyJhbGciOiJIUzI1NiIs...', token_type: 'Bearer', expires_in: '2h', user: { id: 4, email: 'aibek@mail.kz', role: 'user', student_id: 4, full_name: 'Айбек Сәрсенов' } }),
          400: R[400], 409: err('Email бұрыннан тіркелген', 409, 'Бұл email-мен пайдаланушы бұрыннан тіркелген'), 429: err('Сұраныстар тым көп', 429, 'Сұраныстар тым көп'),
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'], summary: '🌐 Жүйеге кіру → JWT',
        requestBody: body(ref('LoginInput'), { email: 'admin@eduhub.kz', password: 'Admin123!' }),
        responses: {
          200: ok('Сәтті кіру', ref('AuthResponse'), { token: 'eyJhbGciOiJIUzI1NiIs...', token_type: 'Bearer', expires_in: '2h', user: { id: 1, email: 'admin@eduhub.kz', role: 'admin', student_id: null } }),
          400: R[400], 401: err('Email немесе құпиясөз қате', 401, 'Email немесе құпиясөз қате'), 429: err('Сұраныстар тым көп', 429, 'Сұраныстар тым көп'),
        },
      },
    },
    '/auth/me': {
      get: { tags: ['Auth'], summary: '🔑 Ағымдағы пайдаланушы', security: secured, responses: { 200: ok('Пайдаланушы', ref('User'), { id: 2, email: 'aliya@mail.kz', role: 'user', student_id: 1, full_name: 'Әлия Нұрланқызы' }), 401: R[401] } },
    },

    // ---------- Courses ----------
    '/api/courses': {
      get: {
        tags: ['Courses'], summary: '🌐 Курстар тізімі (іздеу, сүзгі)',
        parameters: [
          { name: 'q', in: 'query', description: 'Атауы/сипаттамасы бойынша іздеу', schema: { type: 'string' }, example: 'node' },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'level', in: 'query', schema: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] } },
          { name: 'teacher_id', in: 'query', schema: { type: 'integer' } },
          { name: 'published', in: 'query', schema: { type: 'boolean' } },
          formatParam,
        ],
        responses: { 200: ok('Курстар', { type: 'array', items: ref('Course') }), 400: R[400] },
      },
      post: {
        tags: ['Courses'], summary: '👑 Курс құру', security: secured,
        requestBody: body(ref('CourseInput'), courseExample),
        responses: { 201: ok('Құрылды', ref('Course'), { id: 5, ...courseExample, teacher_name: 'Айгүл Серікова', lessons_count: 0, students_count: 0 }), 400: R[400], 401: R[401], 403: R[403], 409: R[409] },
      },
    },
    '/api/courses/{id}': {
      parameters: [idParam('id', 'Курс')],
      get: { tags: ['Courses'], summary: '🌐 Бір курс + сабақтары', parameters: [formatParam], responses: { 200: ok('Курс', ref('Course')), 400: R[400], 404: R[404] } },
      put: {
        tags: ['Courses'], summary: '👑 Курсты жаңарту (жіберілген өрістер ғана)', security: secured,
        requestBody: body(ref('CourseInput'), { price: 15000, is_published: true }),
        responses: { 200: ok('Жаңартылды', ref('Course'), { id: 5, ...courseExample, price: 15000 }), 400: R[400], 401: R[401], 403: R[403], 404: R[404], 409: R[409] },
      },
      delete: { tags: ['Courses'], summary: '👑 Курсты өшіру', security: secured, responses: { 200: deleted, 401: R[401], 403: R[403], 404: R[404] } },
    },
    '/api/courses/{id}/price': {
      get: {
        tags: ['Courses', 'Integrations'], summary: '🌐 Курс бағасы шетел валютасында (сыртқы API)',
        description: 'Бағамдар сыртқы ExchangeRate-API сервисінен алынады және 1 сағат кэштеледі.',
        parameters: [idParam('id', 'Курс'), { name: 'currencies', in: 'query', description: 'ISO 4217 кодтары, үтір арқылы', schema: { type: 'string', default: 'USD,EUR,RUB' } }, formatParam],
        responses: {
          200: ok('Баға', ref('CoursePrice'), { course_id: 1, title: 'Node.js негіздері', price_kzt: 15000, prices: { USD: 28.6, EUR: 27.1, RUB: 2550 }, rates: { USD: 0.001907, EUR: 0.001807, RUB: 0.17 }, rates_updated_at: '2026-12-09T00:02:32.000Z', source: 'ExchangeRate-API (open.er-api.com)' }),
          400: R[400], 404: R[404], 502: R[502], 503: R[503], 504: R[504],
        },
      },
    },
    '/api/courses/{id}/lessons': {
      parameters: [idParam('id', 'Курс')],
      get: { tags: ['Lessons'], summary: '🌐 Курс сабақтары', responses: { 200: ok('Сабақтар', { type: 'array', items: ref('Lesson') }), 404: R[404] } },
      post: {
        tags: ['Lessons'], summary: '👑 Курсқа сабақ қосу', security: secured,
        requestBody: body(ref('LessonInput'), { title: 'JSX синтаксисі', position: 1, duration_min: 25 }),
        responses: { 201: ok('Құрылды', ref('Lesson'), { id: 11, course_id: 5, title: 'JSX синтаксисі', position: 1, duration_min: 25 }), 400: R[400], 401: R[401], 403: R[403], 404: R[404], 409: R[409] },
      },
    },
    '/api/courses/{id}/students': {
      get: { tags: ['Courses'], summary: '👑 Курсқа тіркелген студенттер', security: secured, parameters: [idParam('id', 'Курс')], responses: { 200: ok('Студенттер', { type: 'array', items: { type: 'object' } }), 401: R[401], 403: R[403], 404: R[404] } },
    },

    // ---------- Lessons ----------
    '/api/lessons/{id}': {
      parameters: [idParam('id', 'Сабақ')],
      get: { tags: ['Lessons'], summary: '🌐 Бір сабақ', responses: { 200: ok('Сабақ', ref('Lesson')), 404: R[404] } },
      put: { tags: ['Lessons'], summary: '👑 Сабақты жаңарту', security: secured, requestBody: body(ref('LessonInput'), { duration_min: 30 }), responses: { 200: ok('Жаңартылды', ref('Lesson')), 400: R[400], 401: R[401], 403: R[403], 404: R[404] } },
      delete: { tags: ['Lessons'], summary: '👑 Сабақты өшіру', security: secured, responses: { 200: deleted, 401: R[401], 403: R[403], 404: R[404] } },
    },

    // ---------- Teachers ----------
    '/api/teachers': {
      get: { tags: ['Teachers'], summary: '🌐 Оқытушылар', parameters: [formatParam], responses: { 200: ok('Оқытушылар', { type: 'array', items: ref('Teacher') }) } },
      post: {
        tags: ['Teachers'], summary: '👑 Оқытушы қосу', security: secured,
        requestBody: body(ref('TeacherInput'), { full_name: 'Арман Төлеуов', email: 'arman@edu.kz', specialization: 'DevOps', experience_years: 4 }),
        responses: { 201: ok('Құрылды', ref('Teacher'), { id: 4, full_name: 'Арман Төлеуов', email: 'arman@edu.kz', specialization: 'DevOps', experience_years: 4 }), 400: R[400], 401: R[401], 403: R[403], 409: R[409] },
      },
    },
    '/api/teachers/{id}': {
      parameters: [idParam('id', 'Оқытушы')],
      get: { tags: ['Teachers'], summary: '🌐 Оқытушы + курстары', responses: { 200: ok('Оқытушы', ref('Teacher')), 404: R[404] } },
      put: { tags: ['Teachers'], summary: '👑 Оқытушыны жаңарту', security: secured, requestBody: body(ref('TeacherInput'), { experience_years: 9 }), responses: { 200: ok('Жаңартылды', ref('Teacher')), 400: R[400], 401: R[401], 403: R[403], 404: R[404] } },
      delete: { tags: ['Teachers'], summary: '👑 Оқытушыны өшіру (курстары болмаса)', security: secured, responses: { 200: deleted, 401: R[401], 403: R[403], 404: R[404], 409: err('Оқытушының курстары бар', 409, 'Оқытушының 2 курсы бар') } },
    },

    // ---------- Students ----------
    '/api/students': {
      get: { tags: ['Students'], summary: '👑 Барлық студенттер', security: secured, parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }, formatParam], responses: { 200: ok('Студенттер', { type: 'array', items: ref('Student') }), 401: R[401], 403: R[403] } },
      post: {
        tags: ['Students'], summary: '👑 Студент қосу', security: secured,
        requestBody: body(ref('StudentInput'), { full_name: 'Нұрсұлтан Бекұлы', email: 'nursultan@mail.kz', city: 'Қарағанды' }),
        responses: { 201: ok('Құрылды', ref('Student'), { id: 5, full_name: 'Нұрсұлтан Бекұлы', email: 'nursultan@mail.kz', profile: { city: 'Қарағанды' } }), 400: R[400], 401: R[401], 403: R[403], 409: R[409] },
      },
    },
    '/api/students/{id}': {
      parameters: [idParam('id', 'Студент')],
      get: { tags: ['Students'], summary: '🔑 Студент (admin — кез келгені, user — тек өзі)', security: secured, responses: { 200: ok('Студент', ref('Student')), 401: R[401], 403: err('Басқа студенттің деректері', 403, 'Сіз тек өз ресурстарыңызды қарай және басқара аласыз'), 404: R[404] } },
      put: { tags: ['Students'], summary: '🔑 Студентті жаңарту (user — тек өзін, email-сіз)', security: secured, requestBody: body(ref('StudentInput'), { city: 'Астана', bio: 'Backend үйреніп жүрмін' }), responses: { 200: ok('Жаңартылды', ref('Student')), 400: R[400], 401: R[401], 403: R[403], 404: R[404] } },
      delete: { tags: ['Students'], summary: '👑 Студентті өшіру', security: secured, responses: { 200: deleted, 401: R[401], 403: R[403], 404: R[404] } },
    },

    // ---------- Enrollments ----------
    '/api/enrollments': {
      get: {
        tags: ['Enrollments'], summary: '🔑 Тіркелулер (user — тек өзінікі)', security: secured,
        parameters: [{ name: 'student_id', in: 'query', schema: { type: 'integer' }, description: 'тек admin үшін' }, { name: 'course_id', in: 'query', schema: { type: 'integer' } }, { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'completed', 'cancelled'] } }, formatParam],
        responses: { 200: ok('Тіркелулер', { type: 'array', items: ref('Enrollment') }), 401: R[401] },
      },
      post: {
        tags: ['Enrollments'], summary: '🔑 Курсқа тіркелу (user — өзін, admin — кез келген студентті)', security: secured,
        requestBody: body({ type: 'object', required: ['course_id'], properties: { course_id: { type: 'integer' }, student_id: { type: 'integer', description: 'admin үшін міндетті' } } }, { course_id: 2 }),
        responses: { 201: ok('Тіркелді', ref('Enrollment'), { id: 5, student_id: 1, course_id: 2, status: 'active', student_name: 'Әлия Нұрланқызы', course_title: 'Python: деректерді талдау' }), 400: R[400], 401: R[401], 403: err('Басқа студентті тіркеу', 403, 'Басқа студентті курсқа тіркеуге рұқсат жоқ'), 404: R[404], 409: err('Қайта тіркелу', 409, 'Мұндай мән бұрыннан бар (қайталанатын мән)') },
      },
    },
    '/api/enrollments/{id}': {
      parameters: [idParam('id', 'Тіркелу')],
      get: { tags: ['Enrollments'], summary: '🔑 Бір тіркелу (иесі немесе admin)', security: secured, responses: { 200: ok('Тіркелу', ref('Enrollment')), 401: R[401], 403: R[403], 404: R[404] } },
      patch: { tags: ['Enrollments'], summary: '👑 Тіркелу статусын өзгерту', security: secured, requestBody: body({ type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['active', 'completed', 'cancelled'] } } }, { status: 'cancelled' }), responses: { 200: ok('Жаңартылды', ref('Enrollment')), 400: R[400], 401: R[401], 403: R[403], 404: R[404] } },
      delete: { tags: ['Enrollments'], summary: '🔑 Тіркелуді өшіру (иесі немесе admin)', security: secured, responses: { 200: deleted, 401: R[401], 403: R[403], 404: R[404] } },
    },
    '/api/enrollments/{id}/progress': {
      parameters: [idParam('id', 'Тіркелу')],
      get: { tags: ['Enrollments'], summary: '🔑 Оқу прогресі', security: secured, responses: { 200: ok('Прогресс', ref('Progress')), 401: R[401], 403: R[403], 404: R[404] } },
      post: {
        tags: ['Enrollments'], summary: '🔑 Сабақты аяқталды деп белгілеу', security: secured,
        requestBody: body({ type: 'object', required: ['lesson_id'], properties: { lesson_id: { type: 'integer' }, score: { type: 'integer', minimum: 0, maximum: 100 } } }, { lesson_id: 3, score: 90 }),
        responses: { 201: ok('Сақталды', ref('Progress'), { enrollment_id: 1, total_lessons: 4, completed_lessons: 3, progress_percent: 75, average_score: 91 }), 400: R[400], 401: R[401], 403: R[403], 404: R[404], 409: R[409] },
      },
    },

    // ---------- Users ----------
    '/api/users': {
      get: { tags: ['Users'], summary: '👑 Пайдаланушылар тізімі', security: secured, responses: { 200: ok('Пайдаланушылар', { type: 'array', items: ref('User') }), 401: R[401], 403: R[403] } },
    },
    '/api/users/{id}': {
      parameters: [idParam('id', 'Пайдаланушы')],
      get: { tags: ['Users'], summary: '👑 Бір пайдаланушы', security: secured, responses: { 200: ok('Пайдаланушы', ref('User')), 401: R[401], 403: R[403], 404: R[404] } },
      delete: { tags: ['Users'], summary: '👑 Пайдаланушыны өшіру', security: secured, responses: { 200: deleted, 401: R[401], 403: R[403], 404: R[404], 409: err('Соңғы admin', 409, 'Жүйеде кемінде бір admin қалуы керек') } },
    },
    '/api/users/{id}/role': {
      patch: {
        tags: ['Users'], summary: '👑 Пайдаланушыға рөл тағайындау', security: secured, parameters: [idParam('id', 'Пайдаланушы')],
        requestBody: body({ type: 'object', required: ['role'], properties: { role: { type: 'string', enum: ['admin', 'user'] } } }, { role: 'admin' }),
        responses: { 200: ok('Рөл өзгерді', ref('User'), { id: 3, email: 'timur@mail.kz', role: 'admin', student_id: 2 }), 400: R[400], 401: R[401], 403: R[403], 404: R[404], 409: R[409] },
      },
    },

    // ---------- Integrations ----------
    '/api/integrations/rates': {
      get: {
        tags: ['Integrations'], summary: '🌐 Валюта бағамдары (сыртқы API)',
        parameters: [
          { name: 'base', in: 'query', schema: { type: 'string', default: 'KZT' } },
          { name: 'symbols', in: 'query', description: 'үтір арқылы', schema: { type: 'string', default: 'USD,EUR,RUB' } },
          formatParam,
        ],
        responses: {
          200: ok('Бағамдар', ref('Rates'), { base: 'KZT', updated_at: '2026-12-09T00:02:32.000Z', source: 'ExchangeRate-API (open.er-api.com)', cached: false, rates: { USD: 0.001907, EUR: 0.001807, RUB: 0.17 } }),
          400: R[400], 502: R[502], 503: R[503], 504: R[504],
        },
      },
    },

    // ---------- System ----------
    '/health': {
      get: { tags: ['System'], summary: '🌐 Сервис жағдайы', responses: { 200: ok('OK', { type: 'object', properties: { status: { type: 'string' }, uptime_s: { type: 'integer' } } }, { status: 'ok', uptime_s: 42 }) } },
    },
  },
};
