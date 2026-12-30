import { v2 as cloudinary } from 'cloudinary';
import { publishedCases } from '../catalogue.mjs';
import { readAttempts, readSaves } from './case-saves.mjs';
import { pool } from './db.mjs';

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
const cloud = CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET;
export const avatarEnabled = Boolean(cloud);
if (avatarEnabled) cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME, api_key: CLOUDINARY_API_KEY, api_secret: CLOUDINARY_API_SECRET, secure: true
});

function identity(id, row) {
  const publicId = row.avatarPublicId ?? 'rj-mysteries/profiles/' + id;
  return {
    name: row.name,
    email: row.email,
    birthDate: row.birthDate,
    bio: row.bio,
    avatarEnabled,
    photoUrl: avatarEnabled && row.version ? cloudinary.url(publicId, {
      type: 'authenticated', sign_url: true, version: row.version, format: 'jpg'
    }) : null
  };
}

const profileFields = 'COALESCE(google_name, display_name) AS name, email, '
  + 'birth_date::text AS "birthDate", bio, avatar_version AS version, avatar_public_id AS "avatarPublicId"';

export async function readProfile(id, withStats = false) {
  const { rows: [row] } = await pool.query('SELECT ' + profileFields + ' FROM rj_readers WHERE id = $1', [id]);
  const profile = identity(id, row);
  if (!withStats) return profile;

  const cases = publishedCases();
  const { rows } = await pool.query(
    "SELECT DISTINCT case_id FROM rj_case_attempts WHERE reader_id = $1 AND case_id = ANY($2) AND (score->>'total')::int > 95",
    [id, cases.map(entry => entry.id)]
  );
  const solved = new Set(rows.map(attempt => attempt.case_id));
  // The journal also recognizes sealed reports saved before attempts were recorded separately.
  if (cases.some(entry => entry.id === 'case-001') && !solved.has('case-001')) {
    const saves = await readSaves(id, 'case-001');
    if (saves.report?.value) {
      const attempts = await readAttempts(id, 'case-001', saves);
      if (attempts.some(attempt => attempt.score.total > 95)) solved.add('case-001');
    }
  }
  return { ...profile, solved: solved.size, total: cases.length };
}

export function validProfile(birthDate, bio, today = new Date().toISOString().slice(0, 10)) {
  if (typeof bio !== 'string' || bio.length > 280) return false;
  if (birthDate === '') return true;
  if (typeof birthDate !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(birthDate)
      || birthDate < '0001-01-01' || birthDate > today) return false;
  const date = new Date(birthDate);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === birthDate;
}

export async function saveProfile(id, birthDate, bio) {
  const { rows: [row] } = await pool.query(
    'UPDATE rj_readers SET birth_date = $2, bio = $3 WHERE id = $1 RETURNING ' + profileFields,
    [id, birthDate || null, bio.trim()]
  );
  return identity(id, row);
}

export function validAvatar(image) {
  return typeof image === 'string' && image.length <= 400000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image);
}

export async function saveAvatar(id, image) {
  const publicId = 'nerdigasm.club/profiles/' + id;
  const result = await cloudinary.uploader.upload(image, {
    resource_type: 'image', type: 'authenticated', public_id: publicId, overwrite: true, invalidate: true,
    allowed_formats: ['jpg'], transformation: { width: 512, height: 512, crop: 'limit' }, format: 'jpg', timeout: 10000
  });
  const { rows: [row] } = await pool.query(
    `UPDATE rj_readers SET avatar_public_id = $3,
       avatar_version = CASE WHEN avatar_public_id = $3 THEN GREATEST(avatar_version, $2) ELSE $2 END
     WHERE id = $1 RETURNING ` + profileFields,
    [id, result.version, publicId]
  );
  return identity(id, row);
}
