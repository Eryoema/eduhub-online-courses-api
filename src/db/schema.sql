-- Онлайн курс платформасы: деректер қорының схемасы (SQLite)
-- Байланыстар:
--   teachers 1:M courses           (бір оқытушы — көп курс)
--   courses  1:M lessons           (бір курс — көп сабақ)
--   students 1:1 student_profiles  (бір студент — бір профиль)
--   students M:N courses           (enrollments аралық кестесі арқылы)
--   enrollments 1:M progress, lessons 1:M progress

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS teachers (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name       TEXT    NOT NULL CHECK (length(full_name) BETWEEN 3 AND 100),
    email           TEXT    NOT NULL UNIQUE,
    specialization  TEXT    NOT NULL,
    experience_years INTEGER NOT NULL DEFAULT 0 CHECK (experience_years BETWEEN 0 AND 60),
    bio             TEXT,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Негізгі мән (сущность): 12 атрибут
CREATE TABLE IF NOT EXISTS courses (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    title           TEXT    NOT NULL UNIQUE CHECK (length(title) BETWEEN 3 AND 150),
    description     TEXT    NOT NULL,
    category        TEXT    NOT NULL,
    level           TEXT    NOT NULL DEFAULT 'beginner'
                            CHECK (level IN ('beginner', 'intermediate', 'advanced')),
    language        TEXT    NOT NULL DEFAULT 'kk' CHECK (language IN ('kk', 'ru', 'en')),
    price           REAL    NOT NULL DEFAULT 0 CHECK (price >= 0),
    duration_hours  INTEGER NOT NULL CHECK (duration_hours > 0),
    is_published    INTEGER NOT NULL DEFAULT 0 CHECK (is_published IN (0, 1)),
    teacher_id      INTEGER NOT NULL REFERENCES teachers(id) ON DELETE RESTRICT,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lessons (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id       INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title           TEXT    NOT NULL,
    content         TEXT,
    video_url       TEXT,
    position        INTEGER NOT NULL CHECK (position > 0),
    duration_min    INTEGER NOT NULL DEFAULT 10 CHECK (duration_min > 0),
    UNIQUE (course_id, position)
);

CREATE TABLE IF NOT EXISTS students (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name       TEXT    NOT NULL CHECK (length(full_name) BETWEEN 3 AND 100),
    email           TEXT    NOT NULL UNIQUE,
    phone           TEXT,
    birth_date      TEXT,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 1:1 байланыс: student_id әрі PRIMARY KEY, әрі FOREIGN KEY
CREATE TABLE IF NOT EXISTS student_profiles (
    student_id      INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
    city            TEXT,
    bio             TEXT,
    avatar_url      TEXT
);

-- M:N байланыс: студент ↔ курс
CREATE TABLE IF NOT EXISTS enrollments (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id      INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    course_id       INTEGER NOT NULL REFERENCES courses(id)  ON DELETE CASCADE,
    status          TEXT    NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'completed', 'cancelled')),
    enrolled_at     TEXT    NOT NULL DEFAULT (datetime('now')),
    UNIQUE (student_id, course_id)
);

CREATE TABLE IF NOT EXISTS progress (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    enrollment_id   INTEGER NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    lesson_id       INTEGER NOT NULL REFERENCES lessons(id)     ON DELETE CASCADE,
    score           INTEGER CHECK (score BETWEEN 0 AND 100),
    completed_at    TEXT    NOT NULL DEFAULT (datetime('now')),
    UNIQUE (enrollment_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_courses_teacher ON courses(teacher_id);
CREATE INDEX IF NOT EXISTS idx_lessons_course  ON lessons(course_id);

-- СӨЖ №2: жүйе пайдаланушылары (аутентификация және рөлдер)
-- role: admin — барлық ресурстарды басқарады, user — тек өз ресурстарын
-- student_id: user рөліндегі пайдаланушы өз студент жазбасымен байланысады (1:1)
CREATE TABLE IF NOT EXISTS users (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    email           TEXT    NOT NULL UNIQUE,
    password_hash   TEXT    NOT NULL,
    role            TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    student_id      INTEGER UNIQUE REFERENCES students(id) ON DELETE SET NULL,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);
