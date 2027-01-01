'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { act, message, Problem, type State } from '@/lib/action';
import { asUser, audit, requireUser, type CollegeSession } from '@/lib/auth';
import { root, type Tx } from '@/lib/db';
import { hashPassword, temporaryPassword } from '@/lib/password';
import { processLogo } from '@/lib/logo';
import { readSheet } from '@/lib/sheet';
import { readResultFile } from '@/lib/result-file';
import { sameName } from '@/engine/result-sheet';
import { recomputeStudents } from '@/lib/recompute';
import { targetProblem } from '@/engine/eligibility';

const text = (label: string, max = 120) => z.string().trim().min(1, `${label} is needed.`).max(max, `${label} is too long.`);
const uuid = z.uuid('Please choose from the list.');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.');
const refresh = () => revalidatePath('/', 'layout');
async function admin<T>(fn: (tx: Tx, s: CollegeSession) => Promise<T>) { const s = await requireUser('admin'); return asUser(s.userId, (tx) => fn(tx, s)); }

export const saveCollege = act(async (f) => {
  const d = z.object({ name: text('College name', 140), name_kn: z.string().trim().max(140), short_name: text('Short name', 24), code: text('College code', 30), town: text('Town'), district: text('District'), email: z.email('Enter a valid email.'), phone: text('Phone', 20), accent: z.enum(['teal', 'indigo', 'maroon', 'forest', 'slate']) }).parse(Object.fromEntries(f));
  const file = f.get('logo') as File | null;
  const n = (k: string) => Number(f.get(k));
  const logo = file?.size ? await processLogo(Buffer.from(await file.arrayBuffer()), n('crop_width') ? { left: n('crop_left'), top: n('crop_top'), width: n('crop_width'), height: n('crop_height') } : undefined).catch((e) => { throw new Problem(e.message); }) : null;
  await admin(async (tx, s) => {
    await tx`update colleges set ${tx({ ...d, name_kn: d.name_kn || null })} where id = ${s.college.id}`;
    if (logo) {
      await tx`insert into college_logos (college_id, full_webp, icon_png) values (${s.college.id}, ${logo.full}, ${logo.icon}) on conflict (college_id) do update set full_webp = excluded.full_webp, icon_png = excluded.icon_png, updated_at = now()`;
      await tx`update colleges set logo_version = logo_version + 1 where id = ${s.college.id}`;
    }
    if (d.name !== s.college.name || d.short_name !== s.college.short_name) await audit(tx, s, 'college.renamed', { from: s.college.name, to: d.name });
    if (logo) await audit(tx, s, 'college.logo_changed');
  });
  refresh();
  return { ok: 'Saved. The change shows on every page now.' };
});
export const removeLogo = act(async () => {
  await admin(async (tx, s) => { await tx`delete from college_logos where college_id = ${s.college.id}`; await tx`update colleges set logo_version = 0 where id = ${s.college.id}`; await audit(tx, s, 'college.logo_removed'); });
  refresh();
  return { ok: 'Logo removed. The college initials are shown instead.' };
});
export const saveAnalysis = act(async (f) => {
  const num = (label: string, lo: number, hi: number) => z.coerce.number().min(lo, `${label} must be ${lo} to ${hi}.`).max(hi, `${label} must be ${lo} to ${hi}.`);
  const d = z.object({ halfLifeDays: num('Half-life', 7, 365), k: num('Small-sample strength', 0, 50), targetAccuracy: num('Target accuracy', 40, 100), strong: num('Strong', 1, 100), steady: num('Steady', 1, 100), needs: num('Needs work', 1, 100) }).parse(Object.fromEntries(f));
  if (!(d.strong > d.steady && d.steady > d.needs)) throw new Problem('Strong must be above Steady, and Steady above Needs work.');
  const s = await requireUser('admin');
  await asUser(s.userId, async (tx) => {
    await tx`update colleges set settings = ${tx.json({ ...s.college.settings, halfLifeDays: d.halfLifeDays, k: d.k, targetAccuracy: d.targetAccuracy / 100, bands: { strong: d.strong, steady: d.steady, needs: d.needs } })} where id = ${s.college.id}`;
    await audit(tx, s, 'settings.analysis', d);
  });
  await recomputeAll(s.college.id);
  refresh();
  return { ok: 'Saved, and every student has been recalculated.' };
});
export const standardRules = act(async () => {
  const s = await requireUser('admin');
  await asUser(s.userId, async (tx) => { await tx`update colleges set settings = ${tx.json({ showRank: s.college.settings.showRank })} where id = ${s.college.id}`; await audit(tx, s, 'settings.analysis', { standard: true }); });
  await recomputeAll(s.college.id);
  refresh();
  return { ok: 'The standard rules are in use, and every student has been recalculated.' };
});
export const saveShowRank = act(async (f) => {
  const s = await requireUser('admin');
  await asUser(s.userId, (tx) => tx`update colleges set settings = ${tx.json({ ...s.college.settings, showRank: f.get('showRank') === 'on' } as never)} where id = ${s.college.id}`);
  refresh();
  return { ok: 'Saved.' };
});
async function recomputeAll(collegeId: string) {
  const ids = (await root()`select id from students where college_id = ${collegeId} and active`).map((r) => r.id as string);
  for (let i = 0; i < ids.length; i += 200) await recomputeStudents(root(), collegeId, ids.slice(i, i + 200));
}

export const saveYear = act(async (f) => {
  const d = z.object({ name: text('Name', 30), starts_on: date, ends_on: date }).parse(Object.fromEntries(f));
  if (d.ends_on <= d.starts_on) throw new Problem('The year must end after it starts.');
  await admin(async (tx, s) => { await tx`update academic_years set is_current = false`; await tx`insert into academic_years ${tx({ ...d, college_id: s.college.id, is_current: true })}`; });
  refresh();
  return { ok: `${d.name} is now the current year.` };
});
export const saveSection = act(async (f) => {
  const d = z.object({ name: text('Section name', 30), class_year: z.coerce.number().int().min(1).max(2), stream: z.enum(['PCMB', 'PCMC']) }).parse(Object.fromEntries(f));
  await admin(async (tx, s) => {
    const [y] = await tx`select id from academic_years where is_current`;
    if (!y) throw new Problem('Add the academic year first.');
    await tx`insert into sections ${tx({ ...d, college_id: s.college.id, year_id: y.id })}`;
  });
  refresh();
  return { ok: `${d.name} added.` };
});
export const updateSection = act(async (f) => {
  const id = uuid.parse(f.get('id')), d = z.object({ name: text('Section name', 30), class_year: z.coerce.number().int().min(1).max(2), stream: z.enum(['PCMB', 'PCMC']) }).parse(Object.fromEntries(f));
  const students = await admin(async (tx, s) => { const r = await tx`update sections set ${tx(d)} where id = ${id} returning id`; if (!r.length) throw new Problem('This section was not found.'); await audit(tx, s, 'section.changed', { id, ...d }); return (await tx`select id from students where section_id = ${id}`).map((x) => x.id as string); });
  if (students.length) await recomputeStudents(root(), (await requireUser()).college.id, students);
  refresh();
  return { ok: 'Saved.' };
});
export const updateYear = act(async (f) => {
  const id = uuid.parse(f.get('id')), d = z.object({ name: text('Name', 30), starts_on: date, ends_on: date }).parse(Object.fromEntries(f));
  if (d.ends_on <= d.starts_on) throw new Problem('The year must end after it starts.');
  await admin(async (tx, s) => { await tx`update academic_years set ${tx(d)} where id = ${id}`; await audit(tx, s, 'year.changed', { id, ...d }); });
  refresh();
  return { ok: 'Saved.' };
});
export const removeSection = act(async (f) => {
  await admin(async (tx) => { if ((await tx`select 1 from students where section_id = ${uuid.parse(f.get('id'))} limit 1`).length) throw new Problem('Move the students out of this section first.'); await tx`delete from sections where id = ${String(f.get('id'))}`; });
  refresh();
});

export const addStaff = act(async (f) => {
  const d = z.object({ name: text('Name'), email: z.email('Enter a valid email.').trim().toLowerCase(), phone: z.string().trim().max(20) }).parse(Object.fromEntries(f));
  const roles = z.array(z.enum(['admin', 'principal', 'lecturer', 'mentor'])).min(1, 'Choose at least one role.').parse(f.getAll('roles'));
  const pw = temporaryPassword();
  const hash = await hashPassword(pw, 2 ** 14);
  await admin(async (tx, s) => { await tx`insert into users ${tx({ college_id: s.college.id, login: d.email, email: d.email, phone: d.phone || null, name: d.name, roles, password_hash: hash, must_change_password: true })}`; await audit(tx, s, 'staff.added', { name: d.name, roles }); });
  refresh();
  return { ok: `${d.name} can sign in now.`, data: { credentials: [{ name: d.name, login: d.email, password: pw }] } };
});
export const updateStaff = act(async (f) => {
  const id = uuid.parse(f.get('id')), d = z.object({ name: text('Name'), email: z.email('Enter a valid email.').trim().toLowerCase(), phone: z.string().trim().max(20) }).parse(Object.fromEntries(f));
  const roles = z.array(z.enum(['admin', 'principal', 'lecturer', 'mentor'])).min(1, 'Choose at least one role.').parse(f.getAll('roles'));
  await admin(async (tx, s) => {
    const active = f.get('active') === 'on';
    if (id === s.userId && (!active || !roles.includes('admin'))) throw new Problem('You cannot remove your own admin access. Ask another admin.');
    await tx`update users set name = ${d.name}, login = ${d.email}, email = ${d.email}, phone = ${d.phone || null}, roles = ${roles}, active = ${active} where id = ${id} and roles && '{admin,principal,lecturer,mentor}'`;
    await audit(tx, s, 'staff.changed', { id, roles, active });
  });
  refresh();
  return { ok: 'Saved.' };
});
export const resetPassword = act(async (f) => {
  const id = uuid.parse(f.get('id'));
  const pw = temporaryPassword(), hash = await hashPassword(pw, 2 ** 14);
  const u = await admin(async (tx, s) => {
    const [u] = await tx`update users set password_hash = ${hash}, must_change_password = true where id = ${id} and id <> ${s.userId} returning id, name, login`;
    if (!u) throw new Problem('To change your own password, use the link on your name at the top.');
    await audit(tx, s, 'password.reset', { login: u.login });
    return u;
  });
  await root()`delete from sessions where user_id = ${u.id}`;
  return { ok: 'New password made.', data: { credentials: [{ name: u.name, login: u.login, password: pw }] } };
});
export const assignTeaching = act(async (f) => {
  const d = z.object({ user_id: uuid, section_id: uuid, subject_code: text('Subject', 3) }).parse(Object.fromEntries(f));
  await admin(async (tx, s) => {
    const [u] = await tx`select roles from users where id = ${d.user_id}`;
    if (!u?.roles.includes('lecturer')) throw new Problem('Give this person the Lecturer role first.');
    await tx`insert into teaching_assignments ${tx({ ...d, college_id: s.college.id })} on conflict do nothing`;
  });
  refresh();
  return { ok: 'Assigned.' };
});
export const unassignTeaching = act(async (f) => {
  await admin((tx) => tx`delete from teaching_assignments where user_id = ${String(f.get('user_id'))} and section_id = ${String(f.get('section_id'))} and subject_code = ${String(f.get('subject_code'))}`);
  refresh();
});
export const assignMentor = act(async (f) => {
  const user = uuid.parse(f.get('user_id')), section = uuid.parse(f.get('section_id'));
  const n = await admin(async (tx, s) => {
    const [u] = await tx`select roles from users where id = ${user}`;
    if (!u?.roles.includes('mentor')) throw new Problem('Give this person the Mentor role first.');
    const rolls = String(f.get('rolls') ?? '').split(/[\s,]+/).filter(Boolean);
    return (await tx`insert into mentor_assignments (college_id, user_id, student_id) select ${s.college.id}, ${user}, id from students where section_id = ${section} and active ${rolls.length ? tx`and roll_no in ${tx(rolls)}` : tx``} on conflict do nothing returning 1`).length;
  });
  refresh();
  return { ok: `${n} student${n === 1 ? '' : 's'} assigned.` };
});

type NewStudent = { roll_no: string; name: string; section: string };
/** Each student gets targets that suit the stream; the admin or mentor can change them. */
async function insertStudents(tx: Tx, s: CollegeSession, rows: NewStudent[]) {
  const sections = new Map((await tx`select s.* from sections s join academic_years y on y.id = s.year_id where y.is_current`).map((x) => [x.name.toLowerCase(), x]));
  const [y] = await tx`select extract(year from ends_on)::int as ends from academic_years where is_current`;
  for (const r of rows) {
    const sec = sections.get(r.section.toLowerCase());
    if (!sec) throw new Problem(`There is no section called "${r.section}".`);
    const [st] = await tx`insert into students ${tx({ college_id: s.college.id, section_id: sec.id, roll_no: r.roll_no, name: r.name })} returning id`;
    const year = y.ends + (sec.class_year === 1 ? 1 : 0), primary = sec.stream === 'PCMB' ? 'NEET' : 'JEE_MAIN';
    await tx`insert into student_targets ${tx([primary, 'KCET', 'BOARD'].map((e) => ({ college_id: s.college.id, student_id: st.id, exam_code: e, exam_year: year, is_primary: e === primary })))}`;
  }
}
const student = z.object({ roll_no: z.string().trim().regex(/^[A-Za-z0-9/._-]{1,20}$/, 'Roll numbers can use letters, digits, / . _ and - only, up to 20.'), name: text('Name'), section: text('Section', 30) });
export const addStudent = act(async (f) => {
  const d = student.parse(Object.fromEntries(f));
  await admin(async (tx, s) => { await insertStudents(tx, s, [d]); await audit(tx, s, 'student.added', { roll: d.roll_no }); });
  refresh();
  return { ok: `${d.name} added.` };
});
/** Step 1 reads the file and lists problems. Step 2 saves all rows or none. */
export async function importStudents(_: State<any>, f: FormData): Promise<State<any>> { // eslint-disable-line
  try {
    const s = await requireUser('admin');
    if (f.get('rows')) {
      const rows = z.array(student).max(1000).parse(JSON.parse(String(f.get('rows'))));
      await asUser(s.userId, async (tx) => { await insertStudents(tx, s, rows); await audit(tx, s, 'student.imported', { count: rows.length }); });
      refresh();
      return { ok: `${rows.length} students added.`, at: Date.now() };
    }
    const sheet = await readResultFile(f.get('file') as File, true).catch((e) => { throw new Problem(e.message); });
    const { roll, name, section } = sheet, lost = [roll == null && 'roll number', name == null && 'name'].filter(Boolean);
    if (roll == null || name == null) throw new Problem(`No column found for: ${lost.join(' and ')}. The list needs a heading row with Roll number and Name.`);
    const { have, secs } = await asUser(s.userId, async (tx) => ({ have: new Map((await tx`select roll_no, name from students`).map((r) => [r.roll_no.toLowerCase() as string, r.name as string])), secs: (await tx`select s.name from sections s join academic_years y on y.id = s.year_id where y.is_current`).map((r) => r.name as string) }));
    const plain = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, ''), chosen = String(f.get('section') ?? '');
    const seen = new Set<string>();
    const rows = sheet.rows.map((r) => {
      // The section comes from the file. The chosen one is used where the file says nothing, or says something that is not one of the college's sections
      const said = section == null ? '' : r.cells[section], like = secs.filter((x) => plain(x) === plain(said)), known = secs.find((x) => x.toLowerCase() === said.toLowerCase()) ?? (said && like.length === 1 ? like[0] : null);
      const row = { roll_no: r.cells[roll].replace(/\s+/g, ''), name: r.cells[name], section: known ?? (chosen || (!said && secs.length === 1 ? secs[0] : '')) }, key = row.roll_no.toLowerCase(), old = have.get(key), p = student.safeParse({ ...row, section: row.section || '-' });
      const twice = seen.has(key); seen.add(key);
      const why = !row.roll_no ? 'The roll number is empty.' : !p.success ? p.error.issues[0].message : twice ? 'This roll number is in the file twice.' : old && !sameName(old, row.name) ? `This roll number already belongs to ${old}.` : null;
      return { line: r.line, ...row, said, exists: !!old && !why, needsSection: !row.section, problem: why ?? (old ? null : !row.section ? (said ? `The file says "${said}", which is not one of your sections.` : 'The file does not say the section.') : null) };
    });
    return { data: { rows }, at: Date.now() };
  } catch (e) { return { error: message(e), at: Date.now() }; }
}
export const updateStudent = act(async (f) => {
  const id = uuid.parse(f.get('id'));
  const d = z.object({ name: text('Name'), roll_no: text('Roll number', 20), section_id: uuid, extra_time_pct: z.coerce.number().int().min(0).max(100) }).parse(Object.fromEntries(f));
  await admin(async (tx, s) => { await tx`update students set ${tx({ ...d, extra_biology: f.get('extra_biology') === 'on', active: f.get('active') === 'on' })} where id = ${id}`; await tx`update users set name = ${d.name} where id = (select user_id from students where id = ${id})`; await audit(tx, s, 'student.changed', { id }); });
  await recomputeStudents(root(), (await requireUser()).college.id, [id]);
  refresh();
  return { ok: 'Saved.' };
});
export const createLogins = act(async (f) => {
  const section = uuid.parse(f.get('section_id')), parents = f.get('who') === 'parents';
  const s = await requireUser('admin');
  const list = await asUser(s.userId, (tx) => parents
    ? tx`select id, name, roll_no from students s where section_id = ${section} and active and not exists (select from guardians g where g.student_id = s.id) order by roll_no`
    : tx`select id, name, roll_no from students where section_id = ${section} and active and user_id is null order by roll_no`);
  if (!list.length) throw new Problem(`Every ${parents ? 'parent' : 'student'} in this section already has a login. To give a new password, open the student.`);
  const made = await Promise.all(list.map(async (x) => { const password = temporaryPassword(); return { ...x, password, hash: await hashPassword(password, 2 ** 14), login: `${s.college.slug}-${parents ? 'p' : ''}${x.roll_no}`.toLowerCase(), who: parents ? `Parent of ${x.name}` : x.name }; })) as unknown as { id: string; password: string; hash: string; login: string; who: string }[];
  await asUser(s.userId, async (tx) => {
    for (const m of made) {
      const [u] = await tx`insert into users ${tx({ college_id: s.college.id, login: m.login, name: m.who, roles: [parents ? 'parent' : 'student'], password_hash: m.hash, must_change_password: true })} returning id`;
      if (parents) await tx`insert into guardians values (${s.college.id}, ${u.id}, ${m.id})`; else await tx`update students set user_id = ${u.id} where id = ${m.id}`;
    }
    await audit(tx, s, 'logins.created', { count: made.length, who: parents ? 'parents' : 'students' });
  });
  refresh();
  return { ok: `${made.length} logins made.`, data: { credentials: made.map((m) => ({ name: m.who, login: m.login, password: m.password })) } };
});

export const saveTargets = act(async (f) => {
  const id = uuid.parse(f.get('student_id'));
  const s = await requireUser('admin', 'mentor');
  await asUser(s.userId, async (tx) => {
    const [st] = await tx`select s.extra_biology, c.stream from students s join sections c on c.id = s.section_id where s.id = ${id}`;
    if (!st) throw new Problem('This student was not found.');
    const exams = await tx`select * from exams order by sort`, primary = String(f.get('primary') ?? '');
    const rows = exams.filter((e) => f.get(`on_${e.code}`) === 'on').map((e) => {
      const note = String(f.get('override_note') ?? '').trim();
      const problem = targetProblem(e as never, st.stream, st.extra_biology && s.roles.includes('admin'), note);
      if (problem) throw new Problem(problem);
      const goal = String(f.get(`goal_${e.code}`) ?? '').trim();
      return { college_id: s.college.id, student_id: id, exam_code: e.code, exam_year: z.coerce.number().int().min(2025).max(2040).parse(f.get('year')), is_primary: e.code === primary, goal_score: goal ? z.coerce.number('Goals must be numbers.').min(0).max(720).parse(goal) : null, override_note: e.requires_subject && st.stream !== 'PCMB' ? note : null };
    });
    if (!rows.some((r) => r.is_primary)) throw new Problem('Choose one main exam from the exams that are ticked.');
    await tx`delete from student_targets where student_id = ${id}`;
    await tx`insert into student_targets ${tx(rows)}`;
    await audit(tx, s, 'targets.changed', { student: id, exams: rows.map((r) => r.exam_code) });
  });
  await recomputeStudents(root(), s.college.id, [id]);
  refresh();
  return { ok: 'Saved. Predictions and priorities have been recalculated.' };
});
export const saveConsent = act(async (f) => {
  const d = z.object({ student_id: uuid, guardian_name: text('Guardian name'), purpose: text('Purpose', 300), given_on: date }).parse(Object.fromEntries(f));
  await admin(async (tx, s) => { await tx`insert into consents ${tx({ ...d, college_id: s.college.id, recorded_by: s.userId })}`; await audit(tx, s, 'consent.recorded', { student: d.student_id }); });
  refresh();
  return { ok: 'Consent recorded.' };
});
export const withdrawConsent = act(async (f) => {
  await admin(async (tx, s) => { const [c] = await tx`update consents set withdrawn_on = current_date where id = ${uuid.parse(f.get('id'))} returning student_id`; await audit(tx, s, 'consent.withdrawn', { student: c?.student_id }); });
  refresh();
});
export const deleteStudent = act(async (f) => {
  const id = uuid.parse(f.get('id'));
  const s = await requireUser('admin');
  const users = await asUser(s.userId, async (tx) => {
    const [st] = await tx`select roll_no, user_id from students where id = ${id}`;
    if (!st || String(f.get('typed')).trim() !== st.roll_no) throw new Problem('Type the roll number exactly to confirm.');
    const parents = await tx`select user_id from guardians g where student_id = ${id} and not exists (select from guardians o where o.user_id = g.user_id and o.student_id <> ${id})`;
    await tx`delete from students where id = ${id}`;
    await audit(tx, s, 'student.deleted', { roll: st.roll_no });
    return [st.user_id, ...parents.map((p) => p.user_id)].filter(Boolean) as string[];
  });
  if (users.length) await root()`delete from users where college_id = ${s.college.id} and id in ${root()(users)}`;
  const tests = await root()`select id from tests where college_id = ${s.college.id} and not is_template`;
  const { recomputeTest } = await import('@/lib/recompute');
  for (const t of tests) await recomputeTest(root(), s.college.id, t.id);
  refresh();
  redirect('/admin/students');
});

/** Weightage or rank file: every row must be valid, and a source is required. */
export const importReference = act(async (f) => {
  const kind = String(f.get('kind')), exam = text('Exam', 10).parse(f.get('exam_code')), source = text('Source', 300).parse(f.get('source'));
  const table = await readSheet(f.get('file') as File).catch((e) => { throw new Problem(e.message); });
  const s = await requireUser('admin');
  const n = await asUser(s.userId, async (tx) => {
    if (kind === 'weightage') {
      const chapters = await tx`select id, name, subject_code, class_year from chapters where ${exam} = any(exams)`;
      const byId = new Map(chapters.map((c) => [c.id.toLowerCase(), c.id]));
      const rows = table.slice(1).map((r, i) => {
        const id = byId.get((r[0] ?? '').toLowerCase()), q = Number(r.at(-1));
        if (!id) throw new Problem(`Row ${i + 2}: chapter code "${r[0]}" is not in ${exam}. Download the blank file to see the codes.`);
        if (r.at(-1) === '' || !(q >= 0)) throw new Problem(`Row ${i + 2}: the last column must be the expected number of questions.`);
        return { college_id: s.college.id, exam_code: exam, chapter_id: id, questions: q, source };
      });
      if (new Set(rows.map((r) => r.chapter_id)).size < rows.length) throw new Problem('A chapter appears more than once.');
      await tx`delete from chapter_weightages where exam_code = ${exam}`;
      await tx`insert into chapter_weightages ${tx(rows)}`;
      return rows.length;
    }
    const year = z.coerce.number('Enter the year.').int().min(2015).max(2040).parse(f.get('year')), kindOf = z.enum(['rank', 'percentile']).parse(f.get('value_kind'));
    const rows = table.slice(1).map((r, i) => {
      const score = Number(r[0]), value = Number(r[1]);
      if (!r[0] || !r[1] || !(score >= 0) || !(value > 0) || (kindOf === 'percentile' && value > 100)) throw new Problem(`Row ${i + 2}: use a score and a positive ${kindOf}.`);
      return { college_id: s.college.id, exam_code: exam, year, score, value, kind: kindOf, source, verified: f.get('verified') === 'on' };
    });
    await tx`delete from score_rank_reference where college_id = ${s.college.id} and exam_code = ${exam} and year = ${year} and kind = ${kindOf}`;
    await tx`insert into score_rank_reference ${tx(rows)}`;
    return rows.length;
  });
  if (kind === 'weightage') await recomputeAll(s.college.id);
  refresh();
  return { ok: `${n} rows loaded.` };
});
export const saveActual = act(async (f) => {
  const d = z.object({ student_id: uuid, exam_code: text('Exam', 10), exam_year: z.coerce.number().int().min(2020).max(2040), score: z.coerce.number('Enter the marks.').min(0) }).parse(Object.fromEntries(f));
  await admin(async (tx, s) => {
    const [p] = await tx`select low, high, max_score from predictions where student_id = ${d.student_id} and exam_code = ${d.exam_code} order by made_on desc limit 1`;
    if (p && d.score > p.max_score) throw new Problem(`The highest possible score is ${p.max_score}.`);
    await tx`insert into actual_results ${tx({ ...d, college_id: s.college.id, predicted_low: p?.low ?? null, predicted_high: p?.high ?? null, recorded_by: s.userId })} on conflict (student_id, exam_code, exam_year) do update set score = excluded.score`;
    await audit(tx, s, 'actual_result.recorded', { student: d.student_id, exam: d.exam_code });
  });
  refresh();
  return { ok: 'Result saved.' };
});
