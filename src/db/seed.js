// Бастапқы (демо) деректер
const bcrypt = require('bcryptjs');
const config = require('../config');

module.exports = function seed(db) {
  const insTeacher = db.prepare(
    `INSERT INTO teachers (full_name, email, specialization, experience_years, bio)
     VALUES (?, ?, ?, ?, ?)`
  );
  const insCourse = db.prepare(
    `INSERT INTO courses (title, description, category, level, language, price,
                          duration_hours, is_published, teacher_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insLesson = db.prepare(
    `INSERT INTO lessons (course_id, title, content, video_url, position, duration_min)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  const insStudent = db.prepare(
    `INSERT INTO students (full_name, email, phone, birth_date) VALUES (?, ?, ?, ?)`
  );
  const insProfile = db.prepare(
    `INSERT INTO student_profiles (student_id, city, bio) VALUES (?, ?, ?)`
  );
  const insEnroll = db.prepare(
    `INSERT INTO enrollments (student_id, course_id, status) VALUES (?, ?, ?)`
  );
  const insProgress = db.prepare(
    `INSERT INTO progress (enrollment_id, lesson_id, score) VALUES (?, ?, ?)`
  );

  db.exec('BEGIN');
  try {
    const t1 = insTeacher.run('Айгүл Серікова', 'aigul@edu.kz', 'Веб-әзірлеу', 8,
      'Node.js және JavaScript бойынша тәжірибелі оқытушы.').lastInsertRowid;
    const t2 = insTeacher.run('Ерлан Жұмабаев', 'erlan@edu.kz', 'Деректер ғылымы', 5,
      'Python және машиналық оқыту маманы.').lastInsertRowid;
    const t3 = insTeacher.run('Дана Омарова', 'dana@edu.kz', 'Дизайн', 6,
      'UI/UX дизайнер.').lastInsertRowid;

    const c1 = insCourse.run('Node.js негіздері', 'Express арқылы серверлік қосымшалар мен REST API жасау.',
      'Programming', 'beginner', 'kk', 15000, 24, 1, t1).lastInsertRowid;
    const c2 = insCourse.run('Python: деректерді талдау', 'Pandas, NumPy және визуализация.',
      'Data Science', 'intermediate', 'kk', 20000, 30, 1, t2).lastInsertRowid;
    const c3 = insCourse.run('Machine Learning кіріспе', 'Негізгі ML алгоритмдері мен scikit-learn.',
      'Data Science', 'advanced', 'ru', 30000, 40, 1, t2).lastInsertRowid;
    const c4 = insCourse.run('Figma-да UI дизайн', 'Интерфейс жобалаудың негіздері.',
      'Design', 'beginner', 'kk', 0, 12, 0, t3).lastInsertRowid;

    const lessons = {
      [c1]: [['Node.js деген не?', 15], ['HTTP және Express', 25], ['REST API жобалау', 30], ['ДҚ-мен жұмыс', 35]],
      [c2]: [['Pandas кіріспе', 20], ['DataFrame операциялары', 30], ['Визуализация', 25]],
      [c3]: [['ML деген не?', 20], ['Сызықтық регрессия', 40]],
      [c4]: [['Figma интерфейсі', 15]],
    };
    const lessonIds = {};
    for (const [courseId, list] of Object.entries(lessons)) {
      lessonIds[courseId] = list.map(([title, dur], i) =>
        insLesson.run(Number(courseId), title, `${title} — сабақ мазмұны.`,
          `https://video.example.com/${courseId}/${i + 1}`, i + 1, dur).lastInsertRowid);
    }

    const s1 = insStudent.run('Әлия Нұрланқызы', 'aliya@mail.kz', '+77011234567', '2004-03-15').lastInsertRowid;
    const s2 = insStudent.run('Тимур Ахметов', 'timur@mail.kz', '+77029876543', '2003-11-02').lastInsertRowid;
    const s3 = insStudent.run('Мадина Қасымова', 'madina@mail.kz', null, '2005-07-21').lastInsertRowid;
    insProfile.run(s1, 'Алматы', 'Frontend-әзірлеуші болғым келеді.');
    insProfile.run(s2, 'Астана', 'Деректер талдауына қызығамын.');
    insProfile.run(s3, 'Шымкент', null);

    const e1 = insEnroll.run(s1, c1, 'active').lastInsertRowid;
    const e2 = insEnroll.run(s2, c2, 'active').lastInsertRowid;
    insEnroll.run(s2, c3, 'active');
    insEnroll.run(s3, c1, 'active');

    insProgress.run(e1, lessonIds[c1][0], 95);
    insProgress.run(e1, lessonIds[c1][1], 88);
    insProgress.run(e2, lessonIds[c2][0], 100);

    // СӨЖ №2: демо-пайдаланушылар (user рөлі), студент жазбаларымен байланысқан
    const demoHash = bcrypt.hashSync('User123!', config.bcryptRounds);
    const insUser = db.prepare("INSERT INTO users (email, password_hash, role, student_id) VALUES (?, ?, 'user', ?)");
    insUser.run('aliya@mail.kz', demoHash, s1);
    insUser.run('timur@mail.kz', demoHash, s2);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
};
