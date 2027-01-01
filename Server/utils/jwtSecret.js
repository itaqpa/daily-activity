import dotenv from 'dotenv';

dotenv.config();

// Tidak ada kunci cadangan: kunci yang tertulis di kode bisa dipakai siapa pun
// untuk membuat tanda login palsu.
export const JWT_SECRET = String(process.env.JWT_SECRET || '').trim();

if (JWT_SECRET.length < 32) {
  console.error(
    'Server tidak dijalankan: JWT_SECRET di .env belum diisi atau kurang dari 32 karakter.\n'
    + 'Buat kunci baru dengan: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
  );
  process.exit(1);
}
