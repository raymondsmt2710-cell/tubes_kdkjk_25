// Menunjuk database khusus test SEBELUM Prisma Client dimuat,
// supaya `npm test` tidak pernah menghapus data demo di dev.db.
process.env.DATABASE_URL = 'file:./test.db';
