const { z } = require('zod');

const requiredString = (label) => z.string({ error: `${label} wajib diisi` });

const emailField = requiredString('Email')
  .trim()
  .toLowerCase()
  .min(1, 'Email wajib diisi')
  .max(150, 'Email maksimal 150 karakter')
  .email('Format email tidak valid');

// Kebijakan kata sandi minimal 8 karakter (REQ-AUTH-3); maksimal 72 sesuai batas bcrypt
const passwordField = requiredString('Kata sandi')
  .min(8, 'Kata sandi minimal 8 karakter')
  .max(72, 'Kata sandi maksimal 72 karakter');

const registerSchema = z.object({
  name: requiredString('Nama').trim().min(1, 'Nama wajib diisi').max(100, 'Nama maksimal 100 karakter'),
  email: emailField,
  password: passwordField,
});

const loginSchema = z.object({
  email: requiredString('Email').trim().toLowerCase().min(1, 'Email wajib diisi'),
  password: requiredString('Kata sandi').min(1, 'Kata sandi wajib diisi'),
});

const changePasswordSchema = z
  .object({
    oldPassword: requiredString('Kata sandi lama').min(1, 'Kata sandi lama wajib diisi'),
    newPassword: requiredString('Kata sandi baru')
      .min(8, 'Kata sandi baru minimal 8 karakter')
      .max(72, 'Kata sandi baru maksimal 72 karakter'),
  })
  .refine((data) => data.oldPassword !== data.newPassword, {
    path: ['newPassword'],
    error: 'Kata sandi baru harus berbeda dari kata sandi lama',
  });

module.exports = { registerSchema, loginSchema, changePasswordSchema };
