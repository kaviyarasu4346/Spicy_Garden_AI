import nodemailer from 'nodemailer';
import { config } from './src/config/env.js';

const TEST_EMAIL = process.env.TEST_EMAIL;

if (!TEST_EMAIL) {
  console.error('TEST_EMAIL is not set');
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: config.email.host,
  port: config.email.port,
  secure: config.email.secure,
  requireTLS: true,
  auth: {
    user: config.email.user,
    pass: config.email.pass,
  },
});

await transporter.verify();

const info = await transporter.sendMail({
  from: config.email.from,
  to: TEST_EMAIL,
  subject: 'Spicy Garden \u2014 SMTP Integration Test',
  html: '<h1>Test Email</h1><p>This is a test from the SMTP integration.</p>',
});

console.log(info.messageId);
